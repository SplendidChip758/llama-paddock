import "server-only";
import { authEnabled, bearerToken } from "./auth";
import { findByToken, listCredentials, type Credential } from "./credentials";
import { insertGatewayRequest, setGatewayFeedback } from "./db";
import { HttpError } from "./http-error";
import { REQUEST_ID_HEADER, newRequestId } from "./request-id";
import { getState, ollama, ollamaHeaders, paddock } from "./server";
import { saveFailed, saved } from "./storage";
import { readJson, writeJson } from "./store";
import { FEEDBACK_OUTCOMES } from "./types";
import type {
  Alias, FeedbackOutcome, FleetModel, GatewayAttempt, GatewayOutcome, GatewayReason, GatewayRequest, GatewayRouting, HostGroup, KeyLimits, RoutingRule, TagModel,
} from "./types";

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
  /** retryAfter: seconds, for the Retry-After header, which client libraries wait for */
  constructor(public status: number, message: string, public code: string | null = null, public retryAfter: number | null = null) {
    super(message);
  }
}

/** Each request's ID (#163), given out by gatewayHandle() before its route runs. */
const requestIds = new WeakMap<Request, string>();

/**
 * Route bodies for /v1: errors come back in OpenAI's shape rather than the dashboard's `{ detail }`, and
 * every answer, errors included, carries its request's ID.
 */
export function gatewayHandle<A extends unknown[]>(fn: (req: Request, ...args: A) => Promise<Response>) {
  return async (req: Request, ...args: A): Promise<Response> => {
    const id = newRequestId();
    requestIds.set(req, id);
    const r = await fn(req, ...args).catch(errorAnswer);
    r.headers.set(REQUEST_ID_HEADER, id);
    return r;
  };
}

function errorAnswer(e: unknown): Response {
  if (e instanceof GatewayError) {
    const r = gatewayError(e.status, e.message, e.code);
    if (e.retryAfter !== null) r.headers.set("Retry-After", String(e.retryAfter));
    return r;
  }
  if (e instanceof HttpError) return gatewayError(e.status, e.message);
  if ((e as Error)?.name === "AbortError") return gatewayError(499, "the client went away");
  console.error("[llama-paddock] gateway:", e);
  return gatewayError(500, "internal error");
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

/** A key's requests: how many are running, and when the last minute's started (ms). */
interface KeyUse {
  running: number;
  started: number[];
}

interface GatewayState {
  tags: Map<string, Tags>;
  inflight: Map<string, number>;
  failed: Map<string, number>;
  keys: Map<string, KeyUse>;
  /** requests that aren't in the log yet, by request ID, with their key's ID */
  open: Map<string, string | null>;
}

const g = globalThis as unknown as { __paddockGateway?: GatewayState };

function gw() {
  g.__paddockGateway ??= { tags: new Map(), inflight: new Map(), failed: new Map(), keys: new Map(), open: new Map() };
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
 * What /v1/models lists: every model in the fleet once, then each alias whose model is in it, leaving out
 * what this key would be refused, or what no host may serve.
 */
export async function catalog(req: Request): Promise<{ id: string; created: number }[]> {
  const key = keyOf(req);
  const route = routing();
  const models = await fleetModels();
  const byId = new Map(models.map((m) => [m.id, m]));
  const usable = (alias: string | null, m: FleetModel) => {
    const tier = tiers(route, key, alias, m.id);
    return mayUse(key, alias, m.id) && m.hosts.some((h) => tier(h.id) !== null);
  };
  return [
    ...models.filter((m) => usable(null, m)).map(({ id, created }) => ({ id, created })),
    ...aliases().flatMap((a) => {
      const m = byId.get(a.model);
      return m && usable(a.name, m) ? [{ id: a.name, created: m.created }] : [];
    }),
  ];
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

// ============================================================================ host groups and routing rules (#25)
// A group names some hosts; a rule sends a model or an alias to groups, in order. Both are in one file,
// since a rule means nothing without its groups.
const ROUTING_FILE = "gateway-routing.json";
const MAX_GROUPS = 50;
const MAX_RULES = 200;

/** Unlike unreadable aliases, unreadable rules stop the gateway: they may be what keeps a model off a host. */
export function routing(): GatewayRouting {
  let file: Partial<GatewayRouting> | null;
  try {
    file = readJson<Partial<GatewayRouting>>(ROUTING_FILE);
  } catch (e) {
    console.error(`[llama-paddock] can't read ${ROUTING_FILE}:`, e);
    throw new HttpError(500, `the dashboard can't read its routing rules (${ROUTING_FILE})`);
  }
  return {
    groups: (file?.groups ?? []).map((x) => ({ name: x.name, hosts: x.hosts ?? [] })),
    rules: (file?.rules ?? []).map((x) => ({ match: x.match, groups: x.groups ?? [], others: x.others === true })),
  };
}

/** A name a rule or a key refers to: an alias as it is, a model with its tag. `known`: names already stored, such as a removed alias's, stay as they are. */
function targetName(input: unknown, field: string, known: string[] = []): string {
  const name = typeof input === "string" ? input.trim() : "";
  if (!MODEL_NAME.test(name)) throw new HttpError(400, `${field}: a model name such as qwen3:8b, or an alias`);
  return findAlias(name)?.name ?? (known.includes(name) ? name : fullName(name));
}

/** Names of existing groups, each once and in the order given. */
function groupNames(input: unknown, field: string, groups: HostGroup[]): string[] {
  if (!Array.isArray(input) || !input.length) throw new HttpError(400, `${field}: a list of host groups`);
  return [...new Set(input.map((x) => {
    const found = groups.find((group) => group.name.toLowerCase() === String(x).toLowerCase());
    if (!found) throw new HttpError(400, `${field}: there is no host group "${String(x).slice(0, 64)}"`);
    return found.name;
  }))];
}

/** Replace all groups and rules. */
export function saveRouting(input: { groups?: unknown; rules?: unknown }): GatewayRouting {
  if (!Array.isArray(input.groups) || input.groups.length > MAX_GROUPS) throw new HttpError(400, `groups: a list of up to ${MAX_GROUPS} {name, hosts}`);
  if (!Array.isArray(input.rules) || input.rules.length > MAX_RULES) throw new HttpError(400, `rules: a list of up to ${MAX_RULES} {match, groups, others}`);
  const before = routing();
  const taken = new Set<string>();
  const unique = (name: string, what: string) => {
    if (taken.has(`${what} ${name.toLowerCase()}`)) throw new HttpError(400, `the ${what} "${name}" is listed twice`);
    taken.add(`${what} ${name.toLowerCase()}`);
    return name;
  };

  const groups = input.groups.map((x, i): HostGroup => {
    const v = (x ?? {}) as Record<string, unknown>;
    const name = typeof v.name === "string" ? v.name.trim() : "";
    if (!ALIAS_NAME.test(name)) throw new HttpError(400, `groups[${i}].name: 1 to 64 letters, digits, dots, dashes or underscores, starting with a letter or digit`);
    if (!Array.isArray(v.hosts)) throw new HttpError(400, `groups[${i}].hosts: a list of host ids`);
    // a host removed since stays in the groups that had it: it may come back
    const known = before.groups.flatMap((group) => group.hosts);
    const hosts = [...new Set(v.hosts.map(String))];
    const missing = hosts.find((id) => !paddock().instances.has(id) && !known.includes(id));
    if (missing !== undefined) throw new HttpError(400, `groups[${i}].hosts: there is no host "${missing.slice(0, 64)}"`);
    return { name: unique(name, "group"), hosts };
  });
  const rules = input.rules.map((x, i): RoutingRule => {
    const v = (x ?? {}) as Record<string, unknown>;
    const match = targetName(v.match, `rules[${i}].match`, before.rules.map((r) => r.match));
    return { match: unique(match, "rule for"), groups: groupNames(v.groups, `rules[${i}].groups`, groups), others: v.others === true };
  });
  // a key's group can't disappear: the key would reach no host, without a word about why
  for (const c of listCredentials((x) => !!x.groups)) {
    const gone = c.groups!.find((name) => !groups.some((group) => group.name === name));
    if (gone) throw new HttpError(409, `the key "${c.name}" is limited to the group "${gone}": change the key first`);
  }
  const next = { groups, rules };
  writeJson(ROUTING_FILE, next);
  return next;
}

interface Tier {
  order: number;
  group?: string;
}

/**
 * Where each host stands for a request: the rule's first group before its second, then, if the rule
 * allows, every other host; null for a host it must not go to. The alias's rule counts before its
 * model's. A key limited to groups never leaves them, whatever the rule says.
 */
function tiers(route: GatewayRouting, key: Credential | null, alias: string | null, model: string): (host: string) => Tier | null {
  const ruleFor = (name: string) => route.rules.find((r) => r.match.toLowerCase() === name.toLowerCase());
  const rule = (alias !== null ? ruleFor(alias) : undefined) ?? ruleFor(fullName(model));
  const hostsOf = (name: string) => route.groups.find((group) => group.name === name)?.hosts ?? [];
  const allowed = key?.groups ? new Set(key.groups.flatMap(hostsOf)) : null;
  const ordered = (rule?.groups ?? []).map((name) => ({ name, hosts: hostsOf(name) }));
  return (host) => {
    if (allowed && !allowed.has(host)) return null;
    if (!rule) return { order: 0 };
    const order = ordered.findIndex((group) => group.hosts.includes(host));
    if (order >= 0) return { order, group: ordered[order].name };
    return rule.others ? { order: ordered.length } : null;
  };
}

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

/** A gateway key's limits from a request body. A field that is left out keeps its value in `now`; null lifts the limit. */
export function checkLimits(body: Record<string, unknown>, now: KeyLimits = { models: null, groups: null, requests_per_minute: null, max_concurrent: null }): KeyLimits {
  const field = <T>(name: keyof KeyLimits, check: (v: unknown) => T): T | null =>
    body[name] === undefined ? now[name] as T | null : body[name] === null ? null : check(body[name]);
  const whole = (name: string, max: number) => (v: unknown) => {
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > max) throw new HttpError(400, `${name}: a whole number from 1 to ${max}, or null for no limit`);
    return v;
  };
  return {
    models: field("models", (v) => {
      if (!Array.isArray(v) || !v.length || v.length > MAX_KEY_MODELS) throw new HttpError(400, `models: a list of 1 to ${MAX_KEY_MODELS} models or aliases, or null for all`);
      return [...new Set(v.map((x) => targetName(x, "models", now.models ?? [])))];
    }),
    groups: field("groups", (v) => groupNames(v, "groups", routing().groups)),
    requests_per_minute: field("requests_per_minute", whole("requests_per_minute", 10_000)),
    max_concurrent: field("max_concurrent", whole("max_concurrent", 1000)),
  };
}

/** For the audit log. */
export const limitsText = (l: KeyLimits): string => [
  l.models ? `models ${l.models.join(", ")}` : "every model",
  l.groups ? `groups ${l.groups.join(", ")}` : "every host",
  ...(l.requests_per_minute ? [`${l.requests_per_minute} requests a minute`] : []),
  ...(l.max_concurrent ? [`${l.max_concurrent} at once`] : []),
].join("; ");

const MINUTE_MS = 60_000;

/** Count a request against its key's limits, or refuse it. Returns the function to call when the request ends. Counts are in memory. */
function admit(key: Credential | null): () => void {
  if (!key) return () => {};
  const now = Date.now();
  let use = gw().keys.get(key.id);
  if (!use) gw().keys.set(key.id, (use = { running: 0, started: [] }));
  const counted = use;
  // counted for every key, so a limit set later applies to what is already running
  counted.started = counted.started.filter((t) => now - t < MINUTE_MS);
  const { max_concurrent: atOnce, requests_per_minute: perMinute } = key;
  if (atOnce && counted.running >= atOnce) {
    throw new GatewayError(429, `this key can have ${atOnce} request${atOnce === 1 ? "" : "s"} running at once; wait for one to finish`, "concurrency_limit_exceeded", 1);
  }
  if (perMinute && counted.started.length >= perMinute) {
    // room comes when enough of the last minute's requests are a minute old
    const next = counted.started[counted.started.length - perMinute] + MINUTE_MS - now;
    throw new GatewayError(429, `this key can make ${perMinute} request${perMinute === 1 ? "" : "s"} a minute`, "rate_limit_exceeded", Math.max(1, Math.ceil(next / 1000)));
  }
  counted.running++;
  counted.started.push(now);
  let left = false;
  return () => {
    if (left) return;
    left = true;
    counted.running--;
  };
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
  group?: string;
}

/** Best first. A full host with the model loaded comes after an idle one that can load it without unloading another. */
const RANK: Record<GatewayReason, number> = { loaded: 0, fits: 1, "loaded-busy": 2, "not-loaded": 3 };

/**
 * The reachable hosts that have the model, may serve it and weren't tried yet, best first. Hosts that failed
 * this model moments ago come last, then the routing rule's order counts, then RANK decides, then the fewest gateway requests running, then the most free
 * GPU memory (which a loaded model no longer needs), then the order of the hosts list.
 */
async function rank(model: string, maxAgeMs: number, tried: Set<string>, tier: (host: string) => Tier | null): Promise<Choice[]> {
  const name = fullName(model);
  const hosts = reachable().filter((st) => !tried.has(st.inst.id));
  const tags = await Promise.all(hosts.map((st) => readTags(st, maxAgeMs)));
  // nothing is awaited from here on, so the counts are those of this moment
  const now = Date.now();
  return hosts
    .flatMap((st, order) => {
      const loaded = st.ps.some((m) => m.name === name);
      const tag = tags[order].find((m) => m.name === name);
      const place = tier(st.inst.id);
      if (!place || (!loaded && !tag)) return [];
      const running = inflight(st.inst.id);
      const free = freeVram(st);
      const reason: GatewayReason = loaded ? (running < slots(st) ? "loaded" : "loaded-busy")
        : running === 0 && free !== null && tag!.size * LOAD_FACTOR <= free ? "fits" : "not-loaded";
      const failed = now - (gw().failed.get(failKey(st.inst.id, name)) ?? 0) < FAILED_MS;
      return [{ st, reason, group: place.group, tier: place.order, failed, running, free: loaded ? 0 : free ?? -1, order }];
    })
    .sort((a, b) => Number(a.failed) - Number(b.failed) || a.tier - b.tier || RANK[a.reason] - RANK[b.reason] || a.running - b.running || b.free - a.free || a.order - b.order);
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
function logRequest(r: Omit<GatewayRequest, "id" | "feedback" | "feedback_t">) {
  try {
    insertGatewayRequest(r);
    saved("gateway");
  } catch (e) {
    saveFailed("gateway", e);
  }
}

// ============================================================================ feedback (#163)
/**
 * Keep what became of an answer with its request. Only the key that made the request may say, and any other
 * is told the same as for an ID that doesn't exist. An outcome is one of a fixed list, and other fields are
 * refused rather than dropped, so nobody sends prompts or comments believing they're kept.
 */
export async function feedback(req: Request): Promise<{ request_id: string; outcome: FeedbackOutcome }> {
  const { body } = await readJsonBody(req);
  const { request_id: id, outcome, ...rest } = body;
  if (typeof id !== "string" || !id) throw new GatewayError(400, `"request_id" is required: the X-Request-Id of the answer`);
  const known = FEEDBACK_OUTCOMES.find((o) => o === outcome);
  if (!known) throw new GatewayError(400, `"outcome" must be one of ${FEEDBACK_OUTCOMES.join(", ")}`);
  if (Object.keys(rest).length) throw new GatewayError(400, `only "request_id" and "outcome" are accepted`);
  const key = keyOf(req)?.id ?? null;
  if (!setGatewayFeedback(id, key, known, Date.now() / 1000)) {
    // logged when it ends; client libraries try again after a 409
    if (gw().open.has(id) && gw().open.get(id) === key) throw new GatewayError(409, "this request is still running: send feedback when it ends", "request_running");
    throw new GatewayError(404, "this key has no request with that ID in the log", "request_not_found");
  }
  return { request_id: id, outcome: known };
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
  const tier = tiers(routing(), key, alias?.name ?? null, model);
  // ask for the token counts of a streamed answer; UsageReader takes them out again
  const options = body.stream_options && typeof body.stream_options === "object" ? body.stream_options as Record<string, unknown> : {};
  const addUsage = body.stream === true && options.include_usage !== true;
  const text = alias || addUsage
    ? JSON.stringify({ ...body, model: alias ? model : body.model, ...(addUsage ? { stream_options: { ...options, include_usage: true } } : {}) })
    : sent;

  const started = Date.now();
  const requestId = requestIds.get(req)!;
  gw().open.set(requestId, key?.id ?? null);
  const tried = new Set<string>();
  const attempts: GatewayAttempt[] = [];
  let candidates = 0;
  let firstMs: number | null = null;
  let logged = false;
  let usage: UsageReader | null = null;
  let leave = () => {};
  /** Every way a request can end comes through here once. */
  const log = (status: number, outcome: GatewayOutcome) => {
    if (logged) return;
    logged = true;
    leave();
    const tokens = usage?.counts();
    logRequest({
      request_id: requestId,
      // names come from the app: cut, so a bad one can't fill the database
      t: started / 1000, path: `/v1/${path}`, asked: asked.slice(0, 200), model: fullName(model).slice(0, 200), status, outcome, candidates, attempts,
      first_ms: firstMs, duration_ms: Date.now() - started,
      key_id: key?.id ?? null, key_name: key?.name ?? null, prompt_tokens: tokens?.prompt ?? null, completion_tokens: tokens?.completion ?? null,
    });
    gw().open.delete(requestId);
  };

  if (!mayUse(key, alias?.name ?? null, model)) {
    log(403, "failed");
    throw refuseModel(asked);
  }
  try {
    leave = admit(key);
  } catch (e) {
    log(429, "failed");
    throw e;
  }

  let last: GatewayError | null = null;
  for (;;) {
    let choices = await rank(model, TAGS_FRESH_MS, tried, tier);
    // a model nobody seems to have may have been pulled since
    if (!choices.length && !tried.size) choices = await rank(model, TAGS_RECHECK_MS, tried, tier);
    if (!tried.size) candidates = choices.length;
    const choice = choices[0];
    if (!choice) {
      const what = alias ? `The model '${model}' (alias '${asked}')` : `The model '${model}'`;
      // say so when a rule or the key's groups are the reason, or nobody would think to look there
      const elsewhere = !last && (await rank(model, TAGS_FRESH_MS, tried, () => ({ order: 0 }))).length > 0;
      const why = elsewhere ? "is only on hosts that the routing rules or this key's host groups don't allow" : "does not exist on any reachable host";
      const e = last ?? new GatewayError(404, `${what} ${why}`, "model_not_found");
      log(e.status, "failed");
      throw e;
    }
    const { st, reason, group } = choice;
    const { id, name } = st.inst;
    // counted before anything is awaited, so requests arriving together spread out
    const release = occupy(id);
    tried.add(id);
    const others = choices.length > 1 && tried.size < MAX_ATTEMPTS;
    const entry: GatewayAttempt = { host: id, name, reason, ...(group ? { group } : {}), error: null };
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
  const id = alias?.name ?? name;
  const found = (await catalog(req)).find((m) => m.id === id);
  if (!found) throw new GatewayError(404, `The model '${model}' does not exist on any reachable host this key can use`, "model_not_found");
  return modelObject(found);
}
