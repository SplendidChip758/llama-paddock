// SQLite in the data directory (paddock.db): metric history, job state, saved benchmarks and the audit log, so they survive a restart.
// Uses node:sqlite (built into Node >= 22.13), so there is no native module to build per platform.
import "server-only";
import fs from "node:fs";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { dataDir, dataFile } from "./store";
import type {
  AgentRequest, AlertKind, FitMeasurement, AlertSilence, AuditEntry, AlertTransition, BenchConditions, BenchRun, BenchSpec, FeedbackOutcome, GatewayAttempt, GatewayRequest, GatewayUsage, HistoryPoint, HostEvent, JobInfo, JobState,
  RequestCount,
} from "./types";

const DB_FILE = "paddock.db";

// ============================================================================ schema
// Each entry upgrades the schema by one version (PRAGMA user_version). Never edit a shipped
// entry: append a new one, so existing databases migrate automatically on start.
const MIGRATIONS: string[] = [
  `
  -- res: bucket size in seconds, 0 = raw polls. t: unix seconds (bucket start for rollups).
  CREATE TABLE samples (
    instance TEXT NOT NULL, res INTEGER NOT NULL, t INTEGER NOT NULL,
    cpu REAL, mem REAL, vram REAL NOT NULL, loaded REAL NOT NULL,
    PRIMARY KEY (instance, res, t)
  ) WITHOUT ROWID;
  CREATE INDEX samples_res_t ON samples (res, t);

  CREATE TABLE gpu_samples (
    instance TEXT NOT NULL, res INTEGER NOT NULL, t INTEGER NOT NULL, gpu INTEGER NOT NULL,
    util REAL, mem REAL, mem_total REAL, temp REAL, power REAL,
    PRIMARY KEY (instance, res, t, gpu)
  ) WITHOUT ROWID;
  CREATE INDEX gpu_samples_res_t ON gpu_samples (res, t);

  -- rollups: every bucket of size res that starts before done has been written.
  CREATE TABLE rollups (res INTEGER PRIMARY KEY, done INTEGER NOT NULL);

  -- jobs: info is the JobInfo JSON; path + body are the Ollama request, so a pull can be resumed.
  CREATE TABLE jobs (id TEXT PRIMARY KEY, info TEXT NOT NULL, path TEXT NOT NULL, body TEXT NOT NULL);
  `,
  `
  -- network throughput in bytes/s, for the long-range charts; null before this version and without an agent
  ALTER TABLE samples ADD COLUMN rx REAL;
  ALTER TABLE samples ADD COLUMN tx REAL;
  `,
  `
  -- observed: spans of time in which the dashboard was polling a host. Time outside them is unknown.
  CREATE TABLE observed (id INTEGER PRIMARY KEY, instance TEXT NOT NULL, start REAL NOT NULL, end REAL NOT NULL);
  CREATE INDEX observed_instance_end ON observed (instance, end);

  -- events: what the poller saw change. kind: ollama | agent (up = reachable) | load | unload (model, digest).
  -- first = 1: the state at the start of an observed span, so the change happened at or before t.
  CREATE TABLE events (
    id INTEGER PRIMARY KEY, instance TEXT NOT NULL, t REAL NOT NULL, kind TEXT NOT NULL, first INTEGER NOT NULL,
    up INTEGER, error TEXT, model TEXT, digest TEXT, context_length INTEGER, size_vram INTEGER
  );
  CREATE INDEX events_instance_t ON events (instance, t);
  `,
  `
  -- alert_transitions: alerts firing and resolving. The latest row per (rule, instance, subject) with
  -- state = 'firing' is an alert that is still firing, so it carries on after a restart.
  CREATE TABLE alert_transitions (
    id INTEGER PRIMARY KEY, t REAL NOT NULL, rule TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL,
    instance TEXT NOT NULL, subject TEXT NOT NULL, state TEXT NOT NULL, value REAL, detail TEXT NOT NULL,
    flapping INTEGER NOT NULL
  );
  CREATE INDEX alert_transitions_key ON alert_transitions (rule, instance, subject, id);
  CREATE INDEX alert_transitions_t ON alert_transitions (t);
  `,
  `
  -- alert_silences: alerts muted for a while. rule, instance, subject: what it matches, null = anything.
  -- until_resolved = 1: an acknowledgement, removed when its alert resolves; until is then null.
  CREATE TABLE alert_silences (
    id INTEGER PRIMARY KEY, created REAL NOT NULL, rule TEXT, instance TEXT, subject TEXT,
    until REAL, until_resolved INTEGER NOT NULL, note TEXT NOT NULL
  );
  `,
  `
  -- requests: Ollama's request log as the agents read it. t: when it finished. model: the one model
  -- loaded then, or null when that isn't clear. The unique key drops lines read twice.
  CREATE TABLE requests (
    id INTEGER PRIMARY KEY, instance TEXT NOT NULL, t REAL NOT NULL, status INTEGER NOT NULL,
    duration_ms REAL NOT NULL, client TEXT NOT NULL, method TEXT NOT NULL, path TEXT NOT NULL, model TEXT,
    UNIQUE (instance, t, client, method, path, status, duration_ms)
  );
  CREATE INDEX requests_instance_t ON requests (instance, t);
  `,
  `
  -- benchmarks: results people chose to keep, so they outlast history retention and removed hosts.
  -- spec, conditions, runs and warnings are JSON (BenchSpec, BenchConditions, BenchRun[], string[]).
  CREATE TABLE benchmarks (
    id TEXT PRIMARY KEY, batch TEXT NOT NULL, instance TEXT NOT NULL, instance_name TEXT NOT NULL, model TEXT NOT NULL,
    state TEXT NOT NULL, error TEXT, started REAL NOT NULL, finished REAL,
    spec TEXT NOT NULL, conditions TEXT, runs TEXT NOT NULL, warnings TEXT NOT NULL
  );
  CREATE INDEX benchmarks_started ON benchmarks (started);
  `,
  `
  -- audit: who changed what. user: null with the login off. credential, credential_id: the API token used, null for a browser.
  -- detail never holds prompts, passwords, tokens or env values. Kept for audit_retention_days.
  CREATE TABLE audit (
    id INTEGER PRIMARY KEY, t REAL NOT NULL, user TEXT, credential TEXT, credential_id TEXT, ip TEXT, action TEXT NOT NULL,
    instance TEXT, instance_name TEXT, target TEXT, detail TEXT NOT NULL
  );
  CREATE INDEX audit_t ON audit (t);
  `,
  `
  -- model_sizes: what /api/ps reported for a model loaded at a context, under the Ollama settings that change its size
  -- (settings: see settingsKey() in lib/fit.ts). Fit estimates calibrate against these. One row per combination, the latest.
  CREATE TABLE model_sizes (
    instance TEXT NOT NULL, digest TEXT NOT NULL, context INTEGER NOT NULL, settings TEXT NOT NULL,
    size INTEGER NOT NULL, size_vram INTEGER NOT NULL, t REAL NOT NULL,
    PRIMARY KEY (instance, digest, context, settings)
  ) WITHOUT ROWID;
  CREATE INDEX model_sizes_digest ON model_sizes (digest);
  `,
  `
  -- gateway_requests: what came in on /v1 and where it went. attempts: the hosts tried, in order, as JSON (GatewayAttempt[]).
  -- Never holds prompts, answers or keys.
  CREATE TABLE gateway_requests (
    id INTEGER PRIMARY KEY, t REAL NOT NULL, path TEXT NOT NULL, asked TEXT NOT NULL, model TEXT NOT NULL,
    status INTEGER NOT NULL, outcome TEXT NOT NULL, candidates INTEGER NOT NULL, attempts TEXT NOT NULL,
    first_ms REAL, duration_ms REAL NOT NULL
  );
  CREATE INDEX gateway_requests_t ON gateway_requests (t);
  `,
  `
  -- key_id, key_name: the gateway key a request came with, null with the login off. Tokens are Ollama's counts, null when unknown.
  ALTER TABLE gateway_requests ADD COLUMN key_id TEXT;
  ALTER TABLE gateway_requests ADD COLUMN key_name TEXT;
  ALTER TABLE gateway_requests ADD COLUMN prompt_tokens INTEGER;
  ALTER TABLE gateway_requests ADD COLUMN completion_tokens INTEGER;
  `,
  `
  -- request_id: the X-Request-Id the app got, null before this version. feedback: what the app said became of the answer
  -- (FeedbackOutcome), the latest one; feedback_t: when it said so.
  ALTER TABLE gateway_requests ADD COLUMN request_id TEXT;
  ALTER TABLE gateway_requests ADD COLUMN feedback TEXT;
  ALTER TABLE gateway_requests ADD COLUMN feedback_t REAL;
  CREATE INDEX gateway_requests_request_id ON gateway_requests (request_id);
  `,
];

function migrate(db: DatabaseSync) {
  const version = Number((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version);
  if (version > MIGRATIONS.length) {
    throw new Error(`${DB_FILE} is from a newer llama-paddock (schema ${version}, this version knows ${MIGRATIONS.length}); upgrade the dashboard`);
  }
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
}

/** Load node:sqlite without its one-off ExperimentalWarning, and with a clear error on an old Node. */
function sqlite(): typeof import("node:sqlite") {
  const emit = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    if (String(warning).includes("SQLite is an experimental feature")) return;
    return (emit as (...a: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    const mod = process.getBuiltinModule?.("node:sqlite");
    if (!mod) throw new Error(`llama-paddock needs Node.js 22.13 or newer (this is ${process.versions.node})`);
    return mod;
  } finally {
    process.emitWarning = emit;
  }
}

function open(): DatabaseSync {
  const { DatabaseSync } = sqlite();
  let db: DatabaseSync;
  try {
    fs.mkdirSync(/*turbopackIgnore: true*/ dataDir(), { recursive: true, mode: 0o700 });
    db = new DatabaseSync(dataFile(DB_FILE));
    fs.chmodSync(/*turbopackIgnore: true*/ dataFile(DB_FILE), 0o600);
    db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;");
  } catch (e) {
    // Keep monitoring working when the data directory isn't writable; history just won't survive a restart.
    console.warn(`[llama-paddock] can't open ${dataFile(DB_FILE)} (${e instanceof Error ? e.message : e}); history is kept in memory only`);
    db = new DatabaseSync(":memory:");
  }
  migrate(db);
  return db;
}

// One connection per server process, shared by every route bundle.
const g = globalThis as unknown as { __paddockDb?: DatabaseSync };

function db(): DatabaseSync {
  return (g.__paddockDb ??= open());
}

function tx<T>(fn: (db: DatabaseSync) => T): T {
  const d = db();
  d.exec("BEGIN");
  try {
    const r = fn(d);
    d.exec("COMMIT");
    return r;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

// ============================================================================ metric history
const HOUR = 3600;
const DAY = 24 * HOUR;

/** Raw polls are rolled up into 1-minute and then 15-minute averages. `keep` is capped by the retention setting. */
const TIERS = [
  { res: 0, keep: DAY },
  { res: 60, keep: 7 * DAY },
  { res: 900, keep: Infinity },
] as const;

/** Chart ranges for /history?range=…, each read from the finest tier that keeps the whole range. */
export const RANGES = {
  "1h": { seconds: HOUR, res: 0 },
  "6h": { seconds: 6 * HOUR, res: 60 },
  "24h": { seconds: DAY, res: 60 },
  "7d": { seconds: 7 * DAY, res: 900 },
  "30d": { seconds: 30 * DAY, res: 900 },
} as const;
export type HistoryRange = keyof typeof RANGES;

/** Store one raw poll per instance, in a single transaction. */
export function recordSamples(rows: [instance: string, point: HistoryPoint][]) {
  if (!rows.length) return;
  tx((d) => {
    const host = d.prepare("INSERT OR REPLACE INTO samples (instance, res, t, cpu, mem, vram, loaded, rx, tx) VALUES (?, 0, ?, ?, ?, ?, ?, ?, ?)");
    const gpu = d.prepare("INSERT OR REPLACE INTO gpu_samples (instance, res, t, gpu, util, mem, mem_total, temp, power) VALUES (?, 0, ?, ?, ?, ?, ?, ?, ?)");
    for (const [instance, p] of rows) {
      const t = Math.round(p.t);
      host.run(instance, t, p.cpu ?? null, p.mem ?? null, p.vram, p.loaded, p.rx ?? null, p.tx ?? null);
      p.gpus?.forEach((x, i) => gpu.run(instance, t, i, x.u, x.m, x.mt, x.t, x.p));
    }
  });
}

interface SampleRow { t: number; cpu: number | null; mem: number | null; vram: number; loaded: number; rx: number | null; tx: number | null }
interface GpuRow { t: number; gpu: number; util: number | null; mem: number | null; mem_total: number | null; temp: number | null; power: number | null }

/** Join host rows with their GPU rows into the HistoryPoint shape the UI already uses. */
function toPoints(rows: SampleRow[], gpuRows: GpuRow[]): HistoryPoint[] {
  const gpus = new Map<number, NonNullable<HistoryPoint["gpus"]>>();
  for (const r of gpuRows) {
    let list = gpus.get(r.t);
    if (!list) gpus.set(r.t, (list = []));
    list[r.gpu] = { u: r.util, m: r.mem, mt: r.mem_total, t: r.temp, p: r.power };
  }
  return rows.map((r) => {
    const p: HistoryPoint = { t: r.t, vram: Math.round(r.vram), loaded: r.loaded };
    if (r.cpu !== null) p.cpu = r.cpu;
    if (r.mem !== null) p.mem = r.mem;
    if (r.rx !== null) p.rx = r.rx;
    if (r.tx !== null) p.tx = r.tx;
    const g = gpus.get(r.t);
    if (g) p.gpus = Array.from(g, (x) => x ?? { u: null, m: null, mt: null, t: null, p: null });
    return p;
  });
}

function readSince(instance: string, res: number, since: number): HistoryPoint[] {
  const d = db();
  const rows = d.prepare("SELECT t, cpu, mem, vram, loaded, rx, tx FROM samples WHERE instance = ? AND res = ? AND t >= ? ORDER BY t")
    .all(instance, res, since) as unknown as SampleRow[];
  if (!rows.length) return [];
  const gpuRows = d.prepare("SELECT t, gpu, util, mem, mem_total, temp, power FROM gpu_samples WHERE instance = ? AND res = ? AND t >= ?")
    .all(instance, res, rows[0].t) as unknown as GpuRow[];
  return toPoints(rows, gpuRows);
}

/** The latest `limit` raw polls (the sparklines). */
export function recentHistory(instance: string, limit: number): HistoryPoint[] {
  const first = db().prepare("SELECT t FROM samples WHERE instance = ? AND res = 0 ORDER BY t DESC LIMIT 1 OFFSET ?")
    .get(instance, Math.max(0, limit - 1)) as { t: number } | undefined;
  return readSince(instance, 0, first?.t ?? 0);
}

export function rangeHistory(instance: string, range: HistoryRange, now = Date.now() / 1000) {
  const { seconds, res } = RANGES[range];
  return { range, resolution: res, points: readSince(instance, res, Math.floor(now - seconds)) };
}

export function deleteHistory(instance: string) {
  tx((d) => {
    d.prepare("DELETE FROM samples WHERE instance = ?").run(instance);
    d.prepare("DELETE FROM gpu_samples WHERE instance = ?").run(instance);
    d.prepare("DELETE FROM observed WHERE instance = ?").run(instance);
    d.prepare("DELETE FROM events WHERE instance = ?").run(instance);
    d.prepare("DELETE FROM alert_transitions WHERE instance = ?").run(instance);
    d.prepare("DELETE FROM alert_silences WHERE instance = ?").run(instance);
    d.prepare("DELETE FROM requests WHERE instance = ?").run(instance);
    d.prepare("DELETE FROM model_sizes WHERE instance = ?").run(instance);
  });
}

/** Average every complete `dst` bucket of the `src` tier that hasn't been rolled up yet. */
function rollup(d: DatabaseSync, src: number, dst: number, now: number) {
  const done = (d.prepare("SELECT done FROM rollups WHERE res = ?").get(dst) as { done: number } | undefined)?.done;
  let to = Math.floor(now / dst) * dst;
  // A coarser tier may only use source buckets that are themselves complete.
  if (src > 0) to = Math.min(to, (d.prepare("SELECT done FROM rollups WHERE res = ?").get(src) as { done: number } | undefined)?.done ?? 0);
  const oldest = (d.prepare("SELECT min(t) AS t FROM samples WHERE res = ?").get(src) as { t: number | null }).t;
  if (oldest === null) return;
  const from = done ?? Math.floor(oldest / dst) * dst;
  if (from >= to) return;
  // dst is inlined: node:sqlite binds JS numbers as REAL, and t / 60.0 wouldn't truncate to a bucket.
  const args: SQLInputValue[] = [src, from, to];
  d.prepare(`
    INSERT OR REPLACE INTO samples (instance, res, t, cpu, mem, vram, loaded, rx, tx)
    SELECT instance, ${dst}, (t / ${dst}) * ${dst} AS b, avg(cpu), avg(mem), avg(vram), avg(loaded), avg(rx), avg(tx)
    FROM samples WHERE res = ? AND t >= ? AND t < ? GROUP BY instance, b
  `).run(...args);
  d.prepare(`
    INSERT OR REPLACE INTO gpu_samples (instance, res, t, gpu, util, mem, mem_total, temp, power)
    SELECT instance, ${dst}, (t / ${dst}) * ${dst} AS b, gpu, avg(util), avg(mem), max(mem_total), avg(temp), avg(power)
    FROM gpu_samples WHERE res = ? AND t >= ? AND t < ? GROUP BY instance, b, gpu
  `).run(...args);
  d.prepare("INSERT OR REPLACE INTO rollups VALUES (?, ?)").run(dst, to);
}

/** Roll raw polls up into the coarser tiers, then drop what is past each tier's retention. Run about once a minute. */
export function maintainHistory(retentionDays: number, now = Date.now() / 1000) {
  tx((d) => {
    for (let i = 1; i < TIERS.length; i++) rollup(d, TIERS[i - 1].res, TIERS[i].res, now);
    for (const { res, keep } of TIERS) {
      const cutoff = Math.floor(now - Math.min(keep, retentionDays * DAY));
      d.prepare("DELETE FROM samples WHERE res = ? AND t < ?").run(res, cutoff);
      d.prepare("DELETE FROM gpu_samples WHERE res = ? AND t < ?").run(res, cutoff);
    }
    trimEvents(d, Math.floor(now - retentionDays * DAY));
    trimAlertTransitions(d, Math.floor(now - retentionDays * DAY));
    d.prepare("DELETE FROM requests WHERE t < ?").run(Math.floor(now - retentionDays * DAY));
    d.prepare("DELETE FROM gateway_requests WHERE t < ?").run(Math.floor(now - retentionDays * DAY));
  });
}

// ============================================================================ availability and model events
export interface ObservedSpan {
  id: number;
  instance: string;
  start: number;
  end: number;
}

/** One poll's observations: open or extend each host's observed span, and append what changed. */
export function recordObservations(spans: ObservedSpan[], events: HostEvent[]) {
  if (!spans.length && !events.length) return;
  tx((d) => {
    const extend = d.prepare("UPDATE observed SET end = ? WHERE id = ?");
    const open = d.prepare("INSERT INTO observed (instance, start, end) VALUES (?, ?, ?)");
    for (const s of spans) {
      // id 0: a new span, which gets its id here
      if (s.id) extend.run(s.end, s.id);
      else s.id = Number(open.run(s.instance, s.start, s.end).lastInsertRowid);
    }
    insertEvents(d, events);
  });
}

function insertEvents(d: DatabaseSync, events: HostEvent[]) {
  const add = d.prepare(`INSERT INTO events (instance, t, kind, first, up, error, model, digest, context_length, size_vram)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const e of events) {
    add.run(e.instance, e.t, e.kind, e.first ? 1 : 0, e.up === undefined ? null : e.up ? 1 : 0, e.error ?? null,
      e.model ?? null, e.digest ?? null, e.context_length ?? null, e.size_vram ?? null);
  }
}

interface EventRow {
  instance: string; t: number; kind: string; first: number; up: number | null; error: string | null;
  model: string | null; digest: string | null; context_length: number | null; size_vram: number | null;
}

function toEvent(r: EventRow): HostEvent {
  const e: HostEvent = { instance: r.instance, t: r.t, kind: r.kind as HostEvent["kind"], first: !!r.first };
  if (r.up !== null) e.up = !!r.up;
  if (r.error !== null) e.error = r.error;
  if (r.model !== null) e.model = r.model;
  if (r.digest !== null) e.digest = r.digest;
  if (r.context_length !== null) e.context_length = r.context_length;
  if (r.size_vram !== null) e.size_vram = r.size_vram;
  return e;
}

/** A host's model load and unload events since `since`, in time order: what the reload warnings count. */
export function modelEvents(instance: string, since: number): HostEvent[] {
  return (db().prepare("SELECT * FROM events WHERE instance = ? AND t >= ? AND kind IN ('load', 'unload') ORDER BY t, id")
    .all(instance, since) as unknown as EventRow[]).map(toEvent);
}

/** What a host looked like at some point in an observed span: null = not known yet in that span. */
export interface HostState {
  ollama: boolean | null;
  agent: boolean | null;
  /** loaded models by name; empty while Ollama is unreachable, since then nothing is known about them */
  models: Map<string, HostEvent>;
}

export const emptyState = (): HostState => ({ ollama: null, agent: null, models: new Map() });

/** Apply one event to a state, in time order. */
export function applyEvent(s: HostState, e: HostEvent) {
  if (e.kind === "ollama") {
    s.ollama = !!e.up;
    if (!e.up) s.models.clear();
  } else if (e.kind === "agent") s.agent = !!e.up;
  else if (e.kind === "load") s.models.set(e.model!, e);
  else s.models.delete(e.model!);
}

/** The state as events at `t`, marked first: what a span that starts at `t` begins with. */
function stateEvents(instance: string, s: HostState, t: number): HostEvent[] {
  const out: HostEvent[] = [];
  if (s.ollama !== null) out.push({ instance, t, kind: "ollama", first: true, up: s.ollama });
  if (s.agent !== null) out.push({ instance, t, kind: "agent", first: true, up: s.agent });
  for (const m of s.models.values()) out.push({ ...m, t, first: true });
  return out;
}

/**
 * Drop events and spans that ended before the retention cutoff. A span that is still going keeps
 * its start state: the events before the cutoff are folded into first-events at the cutoff.
 */
function trimEvents(d: DatabaseSync, cutoff: number) {
  const straddling = d.prepare("SELECT id, instance, start, end FROM observed WHERE start < ? AND end >= ?")
    .all(cutoff, cutoff) as unknown as ObservedSpan[];
  const read = d.prepare("SELECT * FROM events WHERE instance = ? AND t >= ? AND t < ? ORDER BY t, id");
  const carried: HostEvent[] = [];
  for (const s of straddling) {
    const state = emptyState();
    for (const r of read.all(s.instance, s.start, cutoff) as unknown as EventRow[]) applyEvent(state, toEvent(r));
    carried.push(...stateEvents(s.instance, state, cutoff));
    d.prepare("UPDATE observed SET start = ? WHERE id = ?").run(cutoff, s.id);
  }
  d.prepare("DELETE FROM observed WHERE end < ?").run(cutoff);
  d.prepare("DELETE FROM events WHERE t < ?").run(cutoff);
  insertEvents(d, carried);
}

export interface EventHistory {
  range: HistoryRange;
  from: number;
  to: number;
  /** share of [from, to] in which the dashboard was polling the host */
  coverage: number;
  observed: { start: number; end: number }[];
  /** seconds of observed time in each state; unknown = observed, but the state hadn't been seen yet */
  ollama: { up: number; down: number; unknown: number };
  agent: { up: number; down: number; unknown: number } | null;
  /** the state at `from`, or null when `from` wasn't observed */
  initial: { ollama: boolean | null; agent: boolean | null; models: HostEvent[] } | null;
  events: HostEvent[];
}

/** Observed spans, uptime and events of one host over a chart range. */
export function eventHistory(instance: string, range: HistoryRange, hasAgent: boolean, now = Date.now() / 1000): EventHistory {
  const d = db();
  const to = now;
  const from = now - RANGES[range].seconds;
  const spans = d.prepare("SELECT id, instance, start, end FROM observed WHERE instance = ? AND end >= ? AND start <= ? ORDER BY start")
    .all(instance, from, to) as unknown as ObservedSpan[];
  // read from the start of the first overlapping span, so the state at `from` is known
  const readFrom = Math.min(from, spans[0]?.start ?? from);
  const rows = d.prepare("SELECT * FROM events WHERE instance = ? AND t >= ? AND t <= ? ORDER BY t, id")
    .all(instance, readFrom, to) as unknown as EventRow[];
  const all = rows.map(toEvent);

  const ollama = { up: 0, down: 0, unknown: 0 };
  const agent = { up: 0, down: 0, unknown: 0 };
  const tally = (acc: typeof ollama, v: boolean | null, secs: number) => {
    if (secs > 0) acc[v === null ? "unknown" : v ? "up" : "down"] += secs;
  };
  let initial: EventHistory["initial"] = null;
  let observedSecs = 0;
  let i = 0;
  for (const s of spans) {
    const state = emptyState();
    while (i < all.length && all[i].t < s.start) i++;
    // fold everything in the span before `from` into its state at `from`
    while (i < all.length && all[i].t <= s.end && all[i].t < from) applyEvent(state, all[i++]);
    let at = Math.max(s.start, from);
    const end = Math.min(s.end, to);
    if (s.start <= from && from <= s.end) {
      initial = { ollama: state.ollama, agent: hasAgent ? state.agent : null, models: [...state.models.values()] };
    }
    observedSecs += Math.max(0, end - at);
    for (; i < all.length && all[i].t <= s.end; i++) {
      const e = all[i];
      tally(ollama, state.ollama, e.t - at);
      tally(agent, state.agent, e.t - at);
      at = Math.max(at, e.t);
      applyEvent(state, e);
    }
    tally(ollama, state.ollama, end - at);
    tally(agent, state.agent, end - at);
  }
  const round = (x: { up: number; down: number; unknown: number }) =>
    ({ up: Math.round(x.up), down: Math.round(x.down), unknown: Math.round(x.unknown) });
  return {
    range, from, to,
    coverage: Math.min(1, observedSecs / (to - from)),
    observed: spans.map((s) => ({ start: Math.max(s.start, from), end: Math.min(s.end, to) })),
    ollama: round(ollama),
    agent: hasAgent ? round(agent) : null,
    initial,
    events: all.filter((e) => e.t >= from),
  };
}

// ============================================================================ alert transitions
interface TransitionRow {
  id: number; t: number; rule: string; name: string; kind: string; instance: string; subject: string;
  state: string; value: number | null; detail: string; flapping: number;
}

const toTransition = (r: TransitionRow): AlertTransition => ({
  id: r.id, t: r.t, rule: r.rule, name: r.name, kind: r.kind as AlertKind, instance: r.instance, subject: r.subject,
  state: r.state as AlertTransition["state"], value: r.value, detail: r.detail, flapping: !!r.flapping,
});

/** Append transitions in one transaction; each gets its id here. */
export function recordAlertTransitions(list: AlertTransition[]) {
  if (!list.length) return;
  tx((d) => {
    const add = d.prepare(`INSERT INTO alert_transitions (t, rule, name, kind, instance, subject, state, value, detail, flapping)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const x of list) {
      x.id = Number(add.run(x.t, x.rule, x.name, x.kind, x.instance, x.subject, x.state, x.value, x.detail, x.flapping ? 1 : 0).lastInsertRowid);
    }
  });
}

/** The latest transition of every alert whose latest transition is "firing": what was firing when the dashboard stopped. */
export function firingAlerts(): AlertTransition[] {
  const rows = db().prepare(`SELECT a.* FROM alert_transitions a
    JOIN (SELECT max(id) AS id FROM alert_transitions GROUP BY rule, instance, subject) l ON l.id = a.id
    WHERE a.state = 'firing'`).all() as unknown as TransitionRow[];
  return rows.map(toTransition);
}

/** Firing transitions since `since`, for telling flapping alerts apart after a restart. */
export function recentFirings(since: number): AlertTransition[] {
  return (db().prepare("SELECT * FROM alert_transitions WHERE state = 'firing' AND t >= ? ORDER BY id").all(since) as unknown as TransitionRow[])
    .map(toTransition);
}

/** Transitions in id order: after `after`, or else the latest `limit`. */
export function alertTransitions(after: number | null, limit: number): AlertTransition[] {
  const d = db();
  const rows = after === null
    ? (d.prepare("SELECT * FROM (SELECT * FROM alert_transitions ORDER BY id DESC LIMIT ?) ORDER BY id").all(limit) as unknown as TransitionRow[])
    : (d.prepare("SELECT * FROM alert_transitions WHERE id > ? ORDER BY id LIMIT ?").all(after, limit) as unknown as TransitionRow[]);
  return rows.map(toTransition);
}

/** Drop transitions past the retention, except the one that says an alert is still firing. */
function trimAlertTransitions(d: DatabaseSync, cutoff: number) {
  d.prepare(`DELETE FROM alert_transitions WHERE t < ? AND id NOT IN (
    SELECT a.id FROM alert_transitions a
    JOIN (SELECT max(id) AS id FROM alert_transitions GROUP BY rule, instance, subject) l ON l.id = a.id
    WHERE a.state = 'firing'
  )`).run(cutoff);
}

// ============================================================================ alert silences
interface SilenceRow {
  id: number; created: number; rule: string | null; instance: string | null; subject: string | null;
  until: number | null; until_resolved: number; note: string;
}

const toSilence = (r: SilenceRow): AlertSilence => ({
  id: r.id, created: r.created, rule: r.rule, instance: r.instance, subject: r.subject,
  until: r.until, until_resolved: !!r.until_resolved, note: r.note,
});

export const loadSilences = (): AlertSilence[] =>
  (db().prepare("SELECT * FROM alert_silences ORDER BY id").all() as unknown as SilenceRow[]).map(toSilence);

/** Store a silence; it gets its id here. */
export function insertSilence(x: AlertSilence) {
  x.id = Number(db().prepare("INSERT INTO alert_silences (created, rule, instance, subject, until, until_resolved, note) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(x.created, x.rule, x.instance, x.subject, x.until, x.until_resolved ? 1 : 0, x.note).lastInsertRowid);
}

export function deleteSilences(ids: number[]) {
  if (!ids.length) return;
  tx((d) => {
    const del = d.prepare("DELETE FROM alert_silences WHERE id = ?");
    for (const id of ids) del.run(id);
  });
}

// ============================================================================ requests
/**
 * The models loaded on a host at time `t`, as the poller saw them, or null when that isn't known
 * (the dashboard wasn't watching, or Ollama was unreachable). The poller only sees a load on the
 * poll after it, so events up to `t + lag` count: a request ends while its model is loaded.
 */
export function modelsAt(instance: string, t: number, lag: number): Set<string> | null {
  const d = db();
  const span = d.prepare("SELECT start, end FROM observed WHERE instance = ? AND start <= ? AND end >= ? ORDER BY start DESC LIMIT 1")
    .get(instance, t, t) as { start: number; end: number } | undefined;
  if (!span) return null;
  const rows = d.prepare("SELECT * FROM events WHERE instance = ? AND t >= ? AND t <= ? ORDER BY t, id")
    .all(instance, span.start, Math.min(span.end, t + lag)) as unknown as EventRow[];
  const state = emptyState();
  for (const r of rows) applyEvent(state, toEvent(r));
  return state.ollama ? new Set(state.models.keys()) : null;
}

/** Store requests; ones already stored (read twice) are dropped. */
export function insertRequests(instance: string, rows: (AgentRequest & { model: string | null })[]) {
  if (!rows.length) return;
  tx((d) => {
    const add = d.prepare(`INSERT OR IGNORE INTO requests (instance, t, status, duration_ms, client, method, path, model)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const r of rows) add.run(instance, r.t, r.status, r.duration_ms, r.client, r.method, r.path, r.model);
  });
}

/** The newest stored request's time, where reading a host's log carries on after a restart. */
export function lastRequestT(instance: string): number | null {
  return (db().prepare("SELECT max(t) AS t FROM requests WHERE instance = ?").get(instance) as { t: number | null }).t;
}

interface RequestRow extends AgentRequest {
  model: string | null;
}

const COUNTS = "count(*) AS count, sum(status >= 400) AS errors, avg(duration_ms) AS avg_ms, max(duration_ms) AS max_ms";
const counts = (r: Record<string, unknown>): RequestCount => ({
  count: Number(r.count), errors: Number(r.errors ?? 0), avg_ms: Math.round(Number(r.avg_ms ?? 0) * 10) / 10, max_ms: Number(r.max_ms ?? 0),
});

/** Totals, buckets of `bucket` seconds, the busiest clients, endpoints and models, and the slowest and latest requests. */
export function requestStats(instance: string, from: number, to: number, bucket: number) {
  const d = db();
  const where = "FROM requests WHERE instance = ? AND t >= ? AND t <= ?";
  const args = [instance, from, to];
  const total = counts(d.prepare(`SELECT ${COUNTS} ${where}`).get(...args) as Record<string, unknown>);
  // bucket is inlined: node:sqlite binds numbers as REAL, and a bound divisor wouldn't truncate
  const buckets = (d.prepare(`SELECT CAST(t / ${bucket} AS INTEGER) * ${bucket} AS b, count(*) AS count, sum(status >= 400) AS errors ${where} GROUP BY b ORDER BY b`)
    .all(...args) as { b: number; count: number; errors: number }[]).map((r) => ({ t: r.b, count: r.count, errors: r.errors }));
  const clients = (d.prepare(`SELECT client, ${COUNTS}, max(t) AS last ${where} GROUP BY client ORDER BY count DESC LIMIT 50`).all(...args) as Record<string, unknown>[])
    .map((r) => ({ client: String(r.client), last: Number(r.last), ...counts(r) }));
  const endpoints = (d.prepare(`SELECT method, path, ${COUNTS} ${where} GROUP BY method, path ORDER BY count DESC LIMIT 50`).all(...args) as Record<string, unknown>[])
    .map((r) => ({ method: String(r.method), path: String(r.path), ...counts(r) }));
  const models = (d.prepare(`SELECT model, ${COUNTS} ${where} AND model IS NOT NULL GROUP BY model ORDER BY count DESC LIMIT 50`).all(...args) as Record<string, unknown>[])
    .map((r) => ({ model: String(r.model), ...counts(r) }));
  const pick = "SELECT t, status, duration_ms, client, method, path, model";
  const slowest = d.prepare(`${pick} ${where} ORDER BY duration_ms DESC LIMIT 10`).all(...args) as unknown as RequestRow[];
  const recent = d.prepare(`${pick} ${where} ORDER BY t DESC, id DESC LIMIT 50`).all(...args) as unknown as RequestRow[];
  return { total, buckets, clients, endpoints, models, slowest, recent };
}

/** One page of a host's requests from `from` to `to`, latest or slowest first, and how many there are in all. */
export function requestLog(instance: string, from: number, to: number, sort: "latest" | "slowest", offset: number, limit: number) {
  const d = db();
  const where = "FROM requests WHERE instance = ? AND t >= ? AND t <= ?";
  const order = sort === "slowest" ? "duration_ms DESC, id DESC" : "t DESC, id DESC";
  const total = Number((d.prepare(`SELECT count(*) AS n ${where}`).get(instance, from, to) as { n: number }).n);
  const requests = d.prepare(`SELECT t, status, duration_ms, client, method, path, model ${where} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(instance, from, to, limit, offset) as unknown as RequestRow[];
  return { total, requests };
}

// ============================================================================ benchmarks
/** A benchmark as stored: the summary is worked out from the runs when it is read. */
export interface StoredBenchmark {
  id: string; batch: string; instance: string; instance_name: string; model: string;
  state: JobState; error: string | null; started: number; finished: number | null;
  spec: BenchSpec; conditions: BenchConditions | null; runs: BenchRun[]; warnings: string[];
}

interface BenchmarkRow {
  id: string; batch: string; instance: string; instance_name: string; model: string; state: string; error: string | null;
  started: number; finished: number | null; spec: string; conditions: string | null; runs: string; warnings: string;
}

const toBenchmark = (r: BenchmarkRow): StoredBenchmark => ({
  id: r.id, batch: r.batch, instance: r.instance, instance_name: r.instance_name, model: r.model,
  state: r.state as JobState, error: r.error, started: r.started, finished: r.finished,
  spec: JSON.parse(r.spec) as BenchSpec, conditions: r.conditions ? (JSON.parse(r.conditions) as BenchConditions) : null,
  runs: JSON.parse(r.runs) as BenchRun[], warnings: JSON.parse(r.warnings) as string[],
});

/** Saved after every run, so a cancelled or interrupted benchmark keeps the runs it finished. */
export function saveBenchmark(b: StoredBenchmark) {
  db().prepare(`INSERT OR REPLACE INTO benchmarks (id, batch, instance, instance_name, model, state, error, started, finished, spec, conditions, runs, warnings)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(b.id, b.batch, b.instance, b.instance_name, b.model, b.state, b.error, b.started, b.finished,
      JSON.stringify(b.spec), b.conditions ? JSON.stringify(b.conditions) : null, JSON.stringify(b.runs), JSON.stringify(b.warnings));
}

export function getBenchmark(id: string): StoredBenchmark | null {
  const r = db().prepare("SELECT * FROM benchmarks WHERE id = ?").get(id) as BenchmarkRow | undefined;
  return r ? toBenchmark(r) : null;
}

/** Newest first, optionally only one host's or one model's. */
export function listBenchmarks(filter: { instance?: string; model?: string }, limit: number): StoredBenchmark[] {
  const where: string[] = [];
  const args: SQLInputValue[] = [];
  if (filter.instance) where.push("instance = ?"), args.push(filter.instance);
  if (filter.model) where.push("model = ?"), args.push(filter.model);
  const sql = `SELECT * FROM benchmarks ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY started DESC, id LIMIT ?`;
  return (db().prepare(sql).all(...args, limit) as unknown as BenchmarkRow[]).map(toBenchmark);
}

export function deleteBenchmark(id: string) {
  db().prepare("DELETE FROM benchmarks WHERE id = ?").run(id);
}

/** Benchmarks still marked running when the dashboard starts were cut off by the restart. */
export function interruptBenchmarks(now = Date.now() / 1000) {
  db().prepare("UPDATE benchmarks SET state = 'error', error = 'interrupted: the dashboard restarted', finished = ? WHERE state = 'running'").run(now);
}

// ============================================================================ model sizes
export function recordModelSizes(rows: (FitMeasurement & { digest: string })[]) {
  if (!rows.length) return;
  tx((d) => {
    const st = d.prepare("INSERT OR REPLACE INTO model_sizes (instance, digest, context, settings, size, size_vram, t) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const r of rows) st.run(r.instance, r.digest, r.context, r.settings, r.size, r.size_vram, r.t);
  });
}

export function modelSizes(digest: string): FitMeasurement[] {
  return db().prepare("SELECT instance, context, settings, size, size_vram, t FROM model_sizes WHERE digest = ? ORDER BY t")
    .all(digest) as unknown as FitMeasurement[];
}

// ============================================================================ gateway request log
export function insertGatewayRequest(r: Omit<GatewayRequest, "id" | "feedback" | "feedback_t">) {
  db().prepare(`INSERT INTO gateway_requests
    (t, path, asked, model, status, outcome, candidates, attempts, first_ms, duration_ms, key_id, key_name, prompt_tokens, completion_tokens, request_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(r.t, r.path, r.asked, r.model, r.status, r.outcome, r.candidates, JSON.stringify(r.attempts), r.first_ms, r.duration_ms,
      r.key_id, r.key_name, r.prompt_tokens, r.completion_tokens, r.request_id);
}

/** Keep an app's feedback on a request of this key (null: one made without a key), in place of any earlier; false when it has no such request. */
export function setGatewayFeedback(requestId: string, key: string | null, outcome: FeedbackOutcome, t: number): boolean {
  return Number(db().prepare("UPDATE gateway_requests SET feedback = ?, feedback_t = ? WHERE request_id = ? AND key_id IS ?")
    .run(outcome, t, requestId, key).changes) > 0;
}

/** Newest first; `before` is the id to continue from, `key` a gateway key's id. */
export function listGatewayRequests(limit: number, before?: number, key?: string): GatewayRequest[] {
  const rows = db().prepare(`SELECT * FROM gateway_requests WHERE id < ? ${key ? "AND key_id = ?" : ""} ORDER BY id DESC LIMIT ?`)
    .all(before ?? Number.MAX_SAFE_INTEGER, ...(key ? [key] : []), limit) as unknown as (Omit<GatewayRequest, "attempts"> & { attempts: string })[];
  return rows.map((r) => ({ ...r, attempts: JSON.parse(r.attempts) as GatewayAttempt[] }));
}

/** Requests and tokens per gateway key since a time, the busiest first. The name is the latest one logged. */
export function gatewayUsage(since: number): Omit<GatewayUsage, "revoked">[] {
  // with max(), SQLite takes the other plain columns from the row that has it
  return db().prepare(`SELECT key_id, key_name, count(*) AS requests, sum(outcome IN ('failed', 'interrupted')) AS errors,
      coalesce(sum(prompt_tokens), 0) AS prompt_tokens, coalesce(sum(completion_tokens), 0) AS completion_tokens, max(t) AS last
    FROM gateway_requests WHERE t >= ? GROUP BY key_id ORDER BY requests DESC, last DESC`).all(since) as unknown as Omit<GatewayUsage, "revoked">[];
}

// ============================================================================ audit log
export function insertAudit(e: Omit<AuditEntry, "id">): number {
  return Number(db().prepare(`INSERT INTO audit (t, user, credential, credential_id, ip, action, instance, instance_name, target, detail)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(e.t, e.user, e.credential, e.credential_id, e.ip, e.action, e.instance, e.instance_name, e.target, e.detail).lastInsertRowid);
}

export interface AuditFilter {
  user?: string;
  instance?: string;
  /** an action ("model.delete"), or a group of them ("model") */
  action?: string;
  /** only entries older than this id: the next page */
  before?: number;
}

/** Newest first. Every filter matches exactly, except a group action that matches all of its actions. */
export function listAudit(f: AuditFilter, limit: number): AuditEntry[] {
  const where: string[] = [];
  const args: SQLInputValue[] = [];
  if (f.user) where.push("user = ? COLLATE NOCASE"), args.push(f.user);
  if (f.instance) where.push("instance = ?"), args.push(f.instance);
  if (f.action) {
    if (f.action.includes(".")) where.push("action = ?"), args.push(f.action);
    else where.push("action LIKE ? ESCAPE '\\'"), args.push(`${f.action.replace(/[\\%_]/g, "\\$&")}.%`);
  }
  if (f.before) where.push("id < ?"), args.push(f.before);
  const sql = `SELECT * FROM audit ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY id DESC LIMIT ?`;
  return db().prepare(sql).all(...args, limit) as unknown as AuditEntry[];
}

/** The users and hosts that appear in the log, for the page's filters. */
export function auditFacets() {
  const d = db();
  const users = (d.prepare("SELECT DISTINCT user FROM audit WHERE user IS NOT NULL ORDER BY user COLLATE NOCASE").all() as { user: string }[]).map((r) => r.user);
  // the latest name each host had
  const instances = d.prepare(`SELECT a.instance AS id, a.instance_name AS name FROM audit a
    JOIN (SELECT max(id) AS id FROM audit WHERE instance IS NOT NULL GROUP BY instance) l ON l.id = a.id
    ORDER BY a.instance_name COLLATE NOCASE`).all() as { id: string; name: string | null }[];
  return { users, instances };
}

/** Drop records past the audit retention. Run with the history maintenance. */
export function trimAudit(retentionDays: number, now = Date.now() / 1000) {
  db().prepare("DELETE FROM audit WHERE t < ?").run(now - retentionDays * DAY);
}

// ============================================================================ jobs
export interface StoredJob {
  info: JobInfo;
  path: string;
  body: unknown;
}

export function saveJob(job: StoredJob) {
  db().prepare("INSERT OR REPLACE INTO jobs VALUES (?, ?, ?, ?)")
    .run(job.info.id, JSON.stringify(job.info), job.path, JSON.stringify(job.body));
}

export function deleteJobs(ids: string[]) {
  if (!ids.length) return;
  tx((d) => {
    const del = d.prepare("DELETE FROM jobs WHERE id = ?");
    for (const id of ids) del.run(id);
  });
}

export function loadJobs(): StoredJob[] {
  const rows = db().prepare("SELECT info, path, body FROM jobs").all() as { info: string; path: string; body: string }[];
  return rows.map((r) => ({ info: JSON.parse(r.info) as JobInfo, path: r.path, body: JSON.parse(r.body) as unknown }));
}
