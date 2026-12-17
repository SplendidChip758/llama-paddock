import "server-only";
import { authEnabled, bearerToken } from "./auth";
import { findByToken, type Credential } from "./credentials";
import { insertGatewayRequest } from "./db";
import { HttpError } from "./http-error";
import { getState, ollama, ollamaHeaders, paddock } from "./server";
import { saveFailed, saved } from "./storage";
import { readJson, writeJson } from "./store";
import type { Alias, FleetModel, GatewayAttempt, GatewayOutcome, GatewayReason, GatewayRequest, TagModel } from "./types";

// The OpenAI-compatible gateway (#22): /v1 on the dashboard, forwarded to Ollama's own /v1 endpoints
// on a host that has the model. Requests and answers pass through unchanged, streams included, so
// whatever Ollama's /v1 supports (tools, JSON schemas, images) works without the dashboard knowing it.
// Keys are gateway credentials (lib/credentials.ts), checked in proxy.ts before a route runs.
// A host that fails before its answer begins is replaced by another (#24), and each request is logged.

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

const g = globalThis as unknown as { __paddockGateway?: { tags: Map<string, Tags>; inflight: Map<string, number>; failed: Map<string, number> } };

function gw() {
  g.__paddockGateway ??= { tags: new Map(), inflight: new Map(), failed: new Map() };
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

/** Every model installed on a reachable host, with the newest date seen and the hosts that have it. */
export async function fleetModels(): Promise<FleetModel[]> {
  const hosts = reachable();
  const lists = await Promise.all(hosts.map((st) => readTags(st, TAGS_FRESH_MS)));
  const models = new Map<string, FleetModel>();
  hosts.forEach((st, i) => {
    for (const m of lists[i]) {
      const created = Math.floor(Date.parse(m.modified_at) / 1000) || 0;
      let f = models.get(m.name);
      if (!f) models.set(m.name, (f = { id: m.name, created, hosts: [] }));
      f.created = Math.max(f.created, created);
      f.hosts.push({ id: st.inst.id, name: st.inst.name, loaded: st.ps.some((p) => p.name === m.name) });
    }
  });
  return [...models.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * What /v1/models lists: every model in the fleet once, then each alias whose model is in it. An alias
 * whose model is on no reachable host is left out, as the model would be, and so is what the key can't use.
 */
export async function catalog(req: Request): Promise<{ id: string; created: number }[]> {
  const key = keyOf(req);
  const models = (await fleetModels()).map(({ id, created }) => ({ id, created }));
  const byId = new Map(models.map((m) => [m.id, m]));
  const all = aliases();
  const byAlias = new Map(all.map((a) => [a.name, a.model]));
  const named = all.flatMap((a) => {
    const target = byId.get(a.model);
    return target ? [{ id: a.name, created: target.created }] : [];
  });
  return [...models.filter((m) => mayUse(key, null, m.id)), ...named.filter((n) => mayUse(key, n.id, byAlias.get(n.id)!))];
}

export const modelObject = (m: { id: string; created: number }) => ({ id: m.id, object: "model", created: m.created, owned_by: "llama-paddock" });

// ============================================================================ aliases (#23)
// Names apps can ask for instead of a model, such as `fast` for `qwen3:8b`, so the model behind them can
// change without touching the apps. An alias name has no colon, so it is never a model name with a tag,
// and an alias can't point at another alias. An alias wins over a model with the same untagged name.
const ALIASES_FILE = "gateway-aliases.json";
export const MAX_ALIASES = 200;
const ALIAS_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._/:-]{0,199}$/;

export function aliases(): Alias[] {
  try {
    const list = readJson<{ aliases?: unknown }>(ALIASES_FILE)?.aliases;
    if (!Array.isArray(list)) return [];
    return list.filter((a): a is Alias => !!a && typeof a.name === "string" && typeof a.model === "string" && ALIAS_NAME.test(a.name));
  } catch (e) {
    console.error(`[llama-paddock] can't read ${ALIASES_FILE}; the gateway runs without aliases:`, e);
    return [];
  }
}

/** Replace every alias. Each is `{name, model}`; the model is stored with its tag (`llama3` → `llama3:latest`). */
export function saveAliases(input: unknown): Alias[] {
  if (!Array.isArray(input)) throw new HttpError(400, "aliases: a list of {name, model}");
  if (input.length > MAX_ALIASES) throw new HttpError(400, `at most ${MAX_ALIASES} aliases`);
  const seen = new Set<string>();
  const list = input.map((x, i): Alias => {
    const a = (x ?? {}) as Record<string, unknown>;
    const name = typeof a.name === "string" ? a.name.trim() : "";
    const model = typeof a.model === "string" ? a.model.trim() : "";
    if (!ALIAS_NAME.test(name)) {
      throw new HttpError(400, `aliases[${i}].name: 1 to 64 letters, digits, dots, dashes or underscores, starting with a letter or digit (no colon, so it can't be a model's name)`);
    }
    if (!MODEL_NAME.test(model)) throw new HttpError(400, `aliases[${i}].model: a model name such as qwen3:8b`);
    const key = name.toLowerCase();
    if (seen.has(key)) throw new HttpError(400, `the alias "${name}" is listed twice`);
    seen.add(key);
    return { name, model: fullName(model) };
  });
  writeJson(ALIASES_FILE, { aliases: list });
  return list;
}

/** The alias a request names, if any. Names compare without regard to case, as they're checked for duplicates. */
const findAlias = (name: string) => aliases().find((a) => a.name.toLowerCase() === name.toLowerCase());

// ============================================================================ keys (#26)
const MAX_KEY_MODELS = 100;

/**
 * The gateway key a request came with; null with the login off, when there are none. proxy.ts checked it
 * already, but it may have been revoked since, and its limits must not fall away with it.
 */
function keyOf(req: Request): Credential | null {
  if (!authEnabled()) return null;
  const key = findByToken(bearerToken(req) ?? "");
  if (!key) throw new GatewayError(401, "invalid token", "bad_token");
  return key;
}

/**
 * Whether a key may use a model, asked for by its name or by an alias. A key limited to an alias can use
 * whatever the alias stands for, but only through it; one limited to a model can use any alias of it.
 */
function mayUse(key: Credential | null, alias: string | null, model: string): boolean {
  if (!key?.models) return true;
  return key.models.includes(fullName(model)) || (alias !== null && key.models.some((m) => m.toLowerCase() === alias.toLowerCase()));
}

const refuseModel = (asked: string) => new GatewayError(403, `this key can't use the model '${asked}'`, "model_not_allowed");

/** The models a new key is limited to: aliases as they are, models with their tag, so the two can't be mixed up. null for all. */
export function checkModels(input: unknown): string[] | null {
  if (input === undefined || input === null) return null;
  if (!Array.isArray(input) || !input.length || input.length > MAX_KEY_MODELS) {
    throw new HttpError(400, `models: a list of 1 to ${MAX_KEY_MODELS} models or aliases, or null for all`);
  }
  return [...new Set(input.map((x) => {
    const name = typeof x === "string" ? x.trim() : "";
    if (!MODEL_NAME.test(name)) throw new HttpError(400, "models: each a model name such as qwen3:8b, or an alias");
    return findAlias(name)?.name ?? fullName(name);
  }))];
}

// ============================================================================ choosing a host (#24)
/** A request goes to at most this many hosts, so one that fails everywhere doesn't work through the fleet. */
const MAX_ATTEMPTS = 3;
/** A host that failed a model goes to the back of the line for that model this long, or until it answers for it. */
const FAILED_MS = 30_000;
/** A model takes more memory than its file: the context and buffers come on top. */
const LOAD_FACTOR = 1.2;
const MIB = 1024 * 1024;

const inflight = (id: string) => gw().inflight.get(id) ?? 0;
const failKey = (id: string, model: string) => `${id} ${model}`;

/** Requests one loaded model answers at once: OLLAMA_NUM_PARALLEL where the agent reports it, else Ollama's default of 1. */
const slots = (st: HostState) => Math.max(1, Math.floor(Number(st.env()?.OLLAMA_NUM_PARALLEL)) || 1);

/** Free GPU memory in bytes over all GPUs, or null without a working agent or a GPU it can read. */
function freeVram(st: HostState): number | null {
  const gpus = st.agent_ok && st.stats?.nvidia?.available ? st.stats.nvidia.gpus : [];
  let free: number | null = null;
  for (const x of gpus) {
    if (x.mem_total_mib !== null && x.mem_used_mib !== null) free = (free ?? 0) + Math.max(0, x.mem_total_mib - x.mem_used_mib) * MIB;
  }
  return free;
}

interface Choice {
  st: HostState;
  reason: GatewayReason;
}

/** Best first. A full host with the model loaded comes after an idle one that can load it without unloading another. */
const RANK: Record<GatewayReason, number> = { loaded: 0, fits: 1, "loaded-busy": 2, "not-loaded": 3 };

/**
 * The reachable hosts that have the model and weren't tried yet, best first. Hosts that failed this model
 * moments ago come last, then RANK decides, then the fewest gateway requests running, then the most free
 * GPU memory (which a loaded model no longer needs), then the order of the hosts list.
 */
async function rank(model: string, maxAgeMs: number, tried: Set<string>): Promise<Choice[]> {
  const name = fullName(model);
  const hosts = reachable().filter((st) => !tried.has(st.inst.id));
  const tags = await Promise.all(hosts.map((st) => readTags(st, maxAgeMs)));
  // nothing is awaited from here on, so the counts are those of this moment
  const now = Date.now();
  return hosts
    .flatMap((st, order) => {
      const loaded = st.ps.some((m) => m.name === name);
      const tag = tags[order].find((m) => m.name === name);
      if (!loaded && !tag) return [];
      const running = inflight(st.inst.id);
      const free = freeVram(st);
      const reason: GatewayReason = loaded ? (running < slots(st) ? "loaded" : "loaded-busy")
        : running === 0 && free !== null && tag!.size * LOAD_FACTOR <= free ? "fits" : "not-loaded";
      const failed = now - (gw().failed.get(failKey(st.inst.id, name)) ?? 0) < FAILED_MS;
      return [{ st, reason, failed, running, free: loaded ? 0 : free ?? -1, order }];
    })
    .sort((a, b) => Number(a.failed) - Number(b.failed) || RANK[a.reason] - RANK[b.reason] || a.running - b.running || b.free - a.free || a.order - b.order);
}

/** Count a request on a host until the returned function is called (more than once is fine). */
function occupy(id: string): () => void {
  const counts = gw().inflight;
  counts.set(id, inflight(id) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    counts.set(id, Math.max(0, inflight(id) - 1));
  };
}

// ============================================================================ counting tokens (#26)
/** Enough of an answer's end to hold its usage, which Ollama writes last. */
const TAIL = 4096;
/** What Ollama puts in every chunk of a streamed /v1/completions answer when asked for usage; the count comes at the end. */
const NO_USAGE = ',"usage":{"prompt_tokens":0,"completion_tokens":0,"total_tokens":0}';

/**
 * Reads Ollama's token counts from an answer as it passes. A streamed answer has them only when the
 * request asks, so the gateway asks for every one (`hide`) and takes them out again when the app didn't.
 * Text is handled as latin1, which maps every byte to a character and back. Quotes inside a model's
 * answer are escaped in JSON, so the keys looked for here can't come from one.
 */
class UsageReader {
  private tail = "";
  private held = "";

  constructor(private hide: boolean) {}

  /** The part of the answer to pass on; empty when there is nothing to pass on yet. */
  pass(chunk: Uint8Array): Uint8Array {
    const text = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength).toString("latin1");
    this.tail = (this.tail + text.slice(-TAIL)).slice(-TAIL);
    if (!this.hide) return chunk;
    const events = (this.held + text).split("\n\n");
    this.held = events.pop()!;
    const out = events.filter((e) => !(e.includes('"choices":[]') && e.includes('"usage":{'))).map((e) => `${e.replace(NO_USAGE, "")}\n\n`);
    return Buffer.from(out.join(""), "latin1");
  }

  /** What is left when the answer ends without a blank line. */
  rest(): Uint8Array {
    const rest = Buffer.from(this.held, "latin1");
    this.held = "";
    return rest;
  }

  counts(): { prompt: number | null; completion: number | null } {
    const at = this.tail.lastIndexOf('"usage":');
    const usage = at < 0 ? "" : this.tail.slice(at);
    const read = (name: string) => {
      const m = new RegExp(`"${name}":\\s*(\\d+)`).exec(usage);
      return m ? Number(m[1]) : null;
    };
    const prompt = read("prompt_tokens");
    const completion = read("completion_tokens");
    // all zeros: cut off before the count came
    return prompt || completion ? { prompt, completion } : { prompt: null, completion: null };
  }
}

// ============================================================================ request log (#24)
/** Keep one request in paddock.db: names, times and the routing decision, never the prompt, the answer or an error's text. */
function logRequest(r: Omit<GatewayRequest, "id">) {
  try {
    insertGatewayRequest(r);
    saved("gateway");
  } catch (e) {
    saveFailed("gateway", e);
  }
}

// ============================================================================ forwarding
/** Loading a large model from a slow disk can take minutes before the first byte comes back. Node's fetch() allows no more than this. */
const FIRST_BYTE_TIMEOUT_MS = 300_000;
/** How long a host must fail its polls before a request waiting on it goes to another: one missed poll is not enough. */
const OFFLINE_MS = 5_000;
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

/** Answers that may go better on another host: it's overloaded or broken, its model was deleted, or a proxy refused the dashboard. */
const retryable = (status: number) => status >= 500 || [401, 403, 404, 429].includes(status);

/** Why a host didn't answer, and what the app hears if no other host does. */
class HostFailure extends Error {
  constructor(public why: string, public answer: GatewayError, public retry = true) {
    super(why);
  }
}

/** fetch()'s own limit of 5 minutes can run out first; that is a slow host, not an unreachable one. */
const isFetchTimeout = (e: unknown) => (e as { cause?: { code?: string } })?.cause?.code === "UND_ERR_HEADERS_TIMEOUT";

interface Answer {
  up: Response;
  reader: ReadableStreamDefaultReader<Uint8Array> | null;
  /** the first part of the body: once it's here the answer has begun, and no other host is tried */
  first: Uint8Array | null;
}

/** Send the request to one host and wait for its answer to begin. `others`: there is another host to turn to. */
async function attempt(req: Request, st: HostState, path: string, text: string, others: boolean): Promise<Answer> {
  const { name } = st.inst;
  const timeout = new AbortController();
  const offline = new AbortController();
  const timer = setTimeout(() => timeout.abort(), FIRST_BYTE_TIMEOUT_MS);
  // a host can hang with the connection open: the polls notice long before the timeout does
  let since: number | null = null;
  const watch = others ? setInterval(() => {
    since = st.ollama_ok ? null : since ?? Date.now();
    if (since !== null && Date.now() - since >= OFFLINE_MS) offline.abort();
  }, 1000) : undefined;
  try {
    const up = await fetch(`${st.inst.ollama_url}/v1/${path}`, {
      method: "POST",
      headers: ollamaHeaders(st.inst, true),
      body: text,
      signal: AbortSignal.any([req.signal, timeout.signal, offline.signal]),
      cache: "no-store",
    });
    const reader = up.body?.getReader() ?? null;
    const first = reader ? (await reader.read()).value ?? null : null;
    return { up, reader, first };
  } catch (e) {
    if (req.signal.aborted) throw e;
    // it may still be working on it, so it isn't given to a second host as well
    if (timeout.signal.aborted || isFetchTimeout(e)) throw new HostFailure("timed out", new GatewayError(504, `${name} didn't start answering in time`), false);
    throw new HostFailure(offline.signal.aborted ? "stopped responding" : "unreachable", new GatewayError(502, `${name} is unreachable`));
  } finally {
    clearTimeout(timer);
    clearInterval(watch);
  }
}

/**
 * Send a POST to /v1/<path> on a host that has the requested model, and hand back Ollama's answer as
 * it arrives. The body goes through as the client sent it, except that an alias is replaced by its
 * model, since Ollama doesn't know it, and a streamed request asks for its token counts. A host that fails before its answer begins is replaced by the
 * next best one; after that a failure ends the answer, since the app already has part of it.
 * Closing the client's connection stops the request on the host.
 */
export async function forward(req: Request, path: string): Promise<Response> {
  const { text: sent, body } = await readJsonBody(req);
  const asked = typeof body.model === "string" ? body.model.trim() : "";
  if (!asked) throw new GatewayError(400, `"model" is required`);
  const alias = findAlias(asked);
  const model = alias?.model ?? asked;
  const key = keyOf(req);
  // ask for the token counts of a streamed answer; UsageReader takes them out again
  const options = body.stream_options && typeof body.stream_options === "object" ? body.stream_options as Record<string, unknown> : {};
  const addUsage = body.stream === true && options.include_usage !== true;
  const text = alias || addUsage
    ? JSON.stringify({ ...body, model: alias ? model : body.model, ...(addUsage ? { stream_options: { ...options, include_usage: true } } : {}) })
    : sent;

  const started = Date.now();
  const tried = new Set<string>();
  const attempts: GatewayAttempt[] = [];
  let candidates = 0;
  let firstMs: number | null = null;
  let logged = false;
  let usage: UsageReader | null = null;
  const log = (status: number, outcome: GatewayOutcome) => {
    if (logged) return;
    logged = true;
    const tokens = usage?.counts();
    logRequest({
      // names come from the app: cut, so a bad one can't fill the database
      t: started / 1000, path: `/v1/${path}`, asked: asked.slice(0, 200), model: fullName(model).slice(0, 200), status, outcome, candidates, attempts,
      first_ms: firstMs, duration_ms: Date.now() - started,
      key_id: key?.id ?? null, key_name: key?.name ?? null, prompt_tokens: tokens?.prompt ?? null, completion_tokens: tokens?.completion ?? null,
    });
  };

  if (!mayUse(key, alias?.name ?? null, model)) {
    log(403, "failed");
    throw refuseModel(asked);
  }

  let last: GatewayError | null = null;
  for (;;) {
    let choices = await rank(model, TAGS_FRESH_MS, tried);
    // a model nobody seems to have may have been pulled since
    if (!choices.length && !tried.size) choices = await rank(model, TAGS_RECHECK_MS, tried);
    if (!tried.size) candidates = choices.length;
    const choice = choices[0];
    if (!choice) {
      const what = alias ? `The model '${model}' (alias '${asked}')` : `The model '${model}'`;
      const e = last ?? new GatewayError(404, `${what} does not exist on any reachable host`, "model_not_found");
      log(e.status, "failed");
      throw e;
    }
    const { st, reason } = choice;
    const { id, name } = st.inst;
    // counted before anything is awaited, so requests arriving together spread out
    const release = occupy(id);
    tried.add(id);
    const others = choices.length > 1 && tried.size < MAX_ATTEMPTS;
    const entry: GatewayAttempt = { host: id, name, reason, error: null };
    attempts.push(entry);
    const failed = gw().failed;
    const failedKey = failKey(id, fullName(model));

    let answer: Answer;
    try {
      answer = await attempt(req, st, path, text, others);
    } catch (e) {
      release();
      if (!(e instanceof HostFailure)) {
        log(499, "cancelled");
        throw e;
      }
      entry.error = e.why;
      failed.set(failedKey, Date.now());
      if (others && e.retry) {
        last = e.answer;
        continue;
      }
      log(e.answer.status, "failed");
      throw e.answer;
    }

    const { up, reader, first } = answer;
    if (retryable(up.status)) {
      entry.error = `answered ${up.status}`;
      failed.set(failedKey, Date.now());
      // 401/403 come from a proxy in front of Ollama: the client's key was fine, the host's wasn't
      const denied = up.status === 401 || up.status === 403;
      if (others || denied) {
        release();
        await reader?.cancel().catch(() => {});
        last = new GatewayError(502, denied ? `the proxy in front of Ollama on ${name} refused the dashboard's key` : `${name} answered with status ${up.status}`);
        if (others) continue;
        log(502, "failed");
        throw last;
      }
    } else failed.delete(failedKey);
    firstMs = Date.now() - started;

    // which host answered, and with which model when the app named an alias
    const headers = new Headers({ "x-paddock-host": id, "x-paddock-model": model });
    for (const h of ["content-type", "cache-control"]) {
      const v = up.headers.get(h);
      if (v) headers.set(h, v);
    }
    const finish = (outcome: GatewayOutcome) => {
      release();
      log(up.status, outcome);
    };
    const complete: GatewayOutcome = up.ok ? "ok" : "failed";
    if (!reader || !first) {
      finish(complete);
      return new Response(null, { status: up.status, headers });
    }
    const counter = usage = new UsageReader(addUsage && /^text\/event-stream/i.test(up.headers.get("content-type") ?? ""));
    let pending: Uint8Array | null = first;
    const stream = new ReadableStream<Uint8Array>({
      async pull(c) {
        try {
          // until there is something to pass on: a chunk can be all usage, or half an event
          for (;;) {
            const { value, done } = pending ? { value: pending, done: false } : await reader.read();
            pending = null;
            const out = done ? counter.rest() : counter.pass(value!);
            if (out.length) c.enqueue(out);
            if (done) {
              finish(complete);
              c.close();
            }
            if (done || out.length) return;
          }
        } catch (e) {
          const gone = req.signal.aborted;
          if (!gone) entry.error = "cut off mid-answer";
          finish(gone ? "cancelled" : "interrupted");
          c.error(e);
        }
      },
      cancel(r) {
        finish("cancelled");
        return reader.cancel(r);
      },
    });
    return new Response(stream, { status: up.status, headers });
  }
}

/** GET /v1/models/<model>: the model, or an alias, if a reachable host has the model. */
export async function oneModel(req: Request, model: string) {
  const alias = findAlias(model);
  const name = alias?.model ?? fullName(model);
  if (!mayUse(keyOf(req), alias?.name ?? null, name)) throw refuseModel(model);
  const found = (await fleetModels()).find((m) => m.id === name);
  if (!found) throw new GatewayError(404, `The model '${model}' does not exist on any reachable host`, "model_not_found");
  return modelObject({ id: alias?.name ?? found.id, created: found.created });
}
