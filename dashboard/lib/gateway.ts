import "server-only";
import { HttpError } from "./http-error";
import { getState, ollama, ollamaHeaders, paddock } from "./server";
import type { TagModel } from "./types";

// The OpenAI-compatible gateway (#22): /v1 on the dashboard, forwarded to Ollama's own /v1 endpoints
// on a host that has the model. Requests and answers pass through unchanged, streams included, so
// whatever Ollama's /v1 supports (tools, JSON schemas, images) works without the dashboard knowing it.
// Keys are gateway credentials (lib/credentials.ts), checked in proxy.ts before a route runs.
// Choosing between hosts is kept simple here; scoring, failover and the routing log are #24.

type HostState = ReturnType<typeof getState>;

// ============================================================================ errors
/** OpenAI's error shape, which client libraries read `error.message` from. */
export function gatewayError(status: number, message: string, code: string | null = null, type?: string): Response {
  const kind = type ?? (status === 401 ? "authentication_error" : status === 403 ? "permission_error"
    : status === 404 ? "not_found_error" : status === 429 ? "rate_limit_error" : status < 500 ? "invalid_request_error" : "api_error");
  return Response.json({ error: { message, type: kind, param: null, code } }, { status });
}

class GatewayError extends Error {
  constructor(public status: number, message: string, public code: string | null = null) {
    super(message);
  }
}

/** Route bodies for /v1: errors come back in OpenAI's shape rather than the dashboard's `{ detail }`. */
export function gatewayHandle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof GatewayError) return gatewayError(e.status, e.message, e.code);
      if (e instanceof HttpError) return gatewayError(e.status, e.message);
      if ((e as Error)?.name === "AbortError") return gatewayError(499, "the client went away");
      console.error("[llama-paddock] gateway:", e);
      return gatewayError(500, "internal error");
    }
  };
}

// ============================================================================ installed models
/** Each host's /api/tags, read when the gateway needs it rather than on every poll. */
const TAGS_FRESH_MS = 30_000;
/** A model nobody has is looked up again, in case it was pulled since, but not more often than this. */
const TAGS_RECHECK_MS = 5_000;
const TAGS_TIMEOUT_MS = 5_000;

interface Tags {
  at: number;
  models: TagModel[];
  reading: Promise<void> | null;
}

const g = globalThis as unknown as { __paddockGateway?: { tags: Map<string, Tags>; inflight: Map<string, number> } };

function gw() {
  g.__paddockGateway ??= { tags: new Map(), inflight: new Map() };
  return g.__paddockGateway;
}

/** Ollama's name for a model: `llama3` means `llama3:latest`. */
export const fullName = (name: string) => (/:[^/]+$/.test(name) ? name : `${name}:latest`);

/** Hosts the gateway can send work to: Ollama answered the last poll. */
const reachable = (): HostState[] => [...paddock().instances.values()].filter((st) => st.ollama_ok);

async function readTags(st: HostState, maxAgeMs: number): Promise<TagModel[]> {
  const cache = gw().tags;
  let t = cache.get(st.inst.id);
  if (!t) cache.set(st.inst.id, (t = { at: 0, models: [], reading: null }));
  if (Date.now() - t.at > maxAgeMs) {
    const entry = t;
    entry.reading ??= ollama<{ models?: TagModel[] }>(st.inst, "GET", "/api/tags", undefined, TAGS_TIMEOUT_MS)
      .then((r) => {
        entry.models = r.models ?? [];
      })
      .catch(() => {
        // an unreadable host offers nothing until it answers again
        entry.models = [];
      })
      .finally(() => {
        entry.at = Date.now();
        entry.reading = null;
      });
    await entry.reading;
  }
  return t.models;
}

/** What /v1/models lists: every model installed on a reachable host, once, with the newest date seen. */
export async function catalog(): Promise<{ id: string; created: number }[]> {
  const hosts = reachable();
  const lists = await Promise.all(hosts.map((st) => readTags(st, TAGS_FRESH_MS)));
  const models = new Map<string, number>();
  for (const list of lists) {
    for (const m of list) {
      const created = Math.floor(Date.parse(m.modified_at) / 1000) || 0;
      models.set(m.name, Math.max(models.get(m.name) ?? 0, created));
    }
  }
  return [...models].map(([id, created]) => ({ id, created })).sort((a, b) => a.id.localeCompare(b.id));
}

export const modelObject = (m: { id: string; created: number }) => ({ id: m.id, object: "model", created: m.created, owned_by: "llama-paddock" });

// ============================================================================ choosing a host
const inflight = (id: string) => gw().inflight.get(id) ?? 0;

/**
 * A reachable host that has the model: one that has it loaded first, then the one with the fewest
 * gateway requests running, then the order of the hosts list.
 */
async function pick(model: string, recheck: boolean): Promise<HostState | null> {
  const name = fullName(model);
  const hosts = reachable();
  const have = await Promise.all(hosts.map(async (st) => {
    const loaded = st.ps.some((m) => m.name === name);
    const installed = loaded || (await readTags(st, recheck ? TAGS_RECHECK_MS : TAGS_FRESH_MS)).some((m) => m.name === name);
    return { st, loaded, installed };
  }));
  const order = new Map(hosts.map((st, i) => [st.inst.id, i]));
  const best = have
    .filter((h) => h.installed)
    .sort((a, b) => Number(b.loaded) - Number(a.loaded) || inflight(a.st.inst.id) - inflight(b.st.inst.id) || order.get(a.st.inst.id)! - order.get(b.st.inst.id)!);
  return best[0]?.st ?? null;
}

export async function hostFor(model: string): Promise<HostState> {
  const st = (await pick(model, false)) ?? (await pick(model, true));
  if (!st) {
    throw new GatewayError(404, `The model '${model}' does not exist on any reachable host`, "model_not_found");
  }
  return st;
}

// ============================================================================ forwarding
/** Loading a large model from a slow disk can take minutes before the first byte comes back. */
const FIRST_BYTE_TIMEOUT_MS = 600_000;
/** A request body larger than this is refused before anything is sent to a host. */
const MAX_BODY_BYTES = 32 * 1024 * 1024;

async function readJsonBody(req: Request): Promise<{ text: string; body: Record<string, unknown> }> {
  // as on /api: a browser can only send JSON cross-origin after a CORS preflight, which isn't answered
  if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? "")) {
    throw new GatewayError(415, "send the request body as JSON, with Content-Type: application/json");
  }
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) throw new GatewayError(413, "the request body is too large");
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) throw new GatewayError(413, "the request body is too large");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new GatewayError(400, "the request body isn't valid JSON");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new GatewayError(400, "the request body must be a JSON object");
  return { text, body: body as Record<string, unknown> };
}

/**
 * Send a POST to /v1/<path> on a host that has the requested model, and hand back Ollama's answer as
 * it arrives. The body goes through as the client sent it. Closing the client's connection stops the
 * request on the host.
 */
export async function forward(req: Request, path: string): Promise<Response> {
  const { text, body } = await readJsonBody(req);
  const model = typeof body.model === "string" ? body.model.trim() : "";
  if (!model) throw new GatewayError(400, `"model" is required`);
  const st = await hostFor(model);
  const id = st.inst.id;

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), FIRST_BYTE_TIMEOUT_MS);
  const counts = gw().inflight;
  counts.set(id, inflight(id) + 1);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    clearTimeout(timer);
    counts.set(id, Math.max(0, inflight(id) - 1));
  };

  let up: Response;
  try {
    up = await fetch(`${st.inst.ollama_url}/v1/${path}`, {
      method: "POST",
      headers: ollamaHeaders(st.inst, true),
      body: text,
      signal: AbortSignal.any([req.signal, timeout.signal]),
      cache: "no-store",
    });
  } catch (e) {
    release();
    if (req.signal.aborted) throw e;
    if (timeout.signal.aborted) throw new GatewayError(504, `${st.inst.name} didn't start answering in time`);
    throw new GatewayError(502, `${st.inst.name} is unreachable`);
  }
  clearTimeout(timer);
  // 401/403 come from a proxy in front of Ollama: the client's key was fine, the host's wasn't
  if (up.status === 401 || up.status === 403) {
    release();
    await up.body?.cancel();
    throw new GatewayError(502, `the proxy in front of Ollama on ${st.inst.name} refused the dashboard's key`);
  }

  const headers = new Headers({ "x-paddock-host": id });
  for (const h of ["content-type", "cache-control"]) {
    const v = up.headers.get(h);
    if (v) headers.set(h, v);
  }
  if (!up.body) {
    release();
    return new Response(null, { status: up.status, headers });
  }
  const reader = up.body.getReader();
  const stream = new ReadableStream<Uint8Array>({
    async pull(c) {
      try {
        const { value, done } = await reader.read();
        if (done) {
          release();
          c.close();
        } else c.enqueue(value);
      } catch (e) {
        release();
        c.error(e);
      }
    },
    cancel(reason) {
      release();
      return reader.cancel(reason);
    },
  });
  return new Response(stream, { status: up.status, headers });
}

/** GET /v1/models/<model>: the model if any reachable host has it. */
export async function oneModel(model: string) {
  const name = fullName(model);
  const found = (await catalog()).find((m) => m.id === name);
  if (!found) throw new GatewayError(404, `The model '${model}' does not exist on any reachable host`, "model_not_found");
  return modelObject(found);
}
