// Gateway load balancing and failover (#24): a request goes to the host best placed to answer it, moves to
// another host when that one fails before its answer begins, and is never replayed after. Every request and
// its routing decision is in the log the Gateway page shows (/api/gateway/requests).
import { after, before, beforeEach, test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { scenarioTest, startStack, waitFor } from "./harness.mjs";

const HOSTS = ["sim-1", "sim-2", "sim-3"];
const MODEL = "llama3.2:3b";
/** at least one per test */
const COPIES = 20;
const holder = {};
const test = scenarioTest(nodeTest, holder);
let c, sim, stack, key;

before(async () => {
  stack = holder.stack = await startStack({ sim: { hosts: 3 } });
  ({ client: c, sim } = stack);
  for (const id of HOSTS) await c.waitInstance(id, (x) => x.ollama_ok && x.agent_ok, "online");
  // before the gateway first reads the hosts' model lists, which it keeps for 30 seconds
  for (const id of HOSTS) for (let i = 1; i <= COPIES; i++) await onHost(id, "/api/copy", { source: MODEL, destination: `copy-${i}:latest` });
  key = (await c.post("/api/tokens", { name: "app", kind: "gateway", scopes: ["gateway:invoke"] })).data.token;
});
after(() => holder.stack?.stop());

let n = 0;
let model;
/** Each test gets its own copy of the model, on every host and loaded nowhere, so a failure in one test doesn't rank hosts in the next. */
beforeEach(async () => {
  model = `copy-${++n}:latest`;
  for (const id of HOSTS) await sim.scenario(id, { ollama: "up", v1: "normal", vram_pct: 10 });
  for (const id of HOSTS) await c.waitInstance(id, (x) => x.ollama_ok && vramPct(x) < 15, "back to normal");
});

const vramPct = (x) => {
  const gpu = x.stats?.nvidia.gpus[0];
  return gpu ? (gpu.mem_used_mib / gpu.mem_total_mib) * 100 : NaN;
};

async function onHost(id, p, body) {
  const r = await fetch(sim.host(id).ollama_url + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const text = await r.text();
  assert.ok(r.ok, `${id} ${p}: ${r.status} ${text}`);
}

async function loadOn(id) {
  await onHost(id, "/api/generate", { model, keep_alive: "10m", stream: false });
  await c.waitInstance(id, (x) => x.ps.some((m) => m.name === model), `${model} loaded`);
}

const send = (extra = {}, opts = {}) => fetch(`${stack.dashboard.url}/v1/chat/completions`, {
  method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify({ model, messages: [{ role: "user", content: "a private question" }], ...extra }), ...opts,
});
const hostOf = (r) => r.headers.get("x-paddock-host");

/** This test's requests in the log, newest first, once there are `count`. */
const logged = (count) => waitFor(async () => {
  const r = await c.get("/api/gateway/requests");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const mine = r.data.requests.filter((x) => x.model === model);
  return mine.length >= count && mine;
}, { what: `${count} requests in the log` });

test("a model loaded nowhere goes to the host with the most room on its GPU", async () => {
  await sim.scenario("sim-1", { vram_pct: 99 });
  await sim.scenario("sim-3", { vram_pct: 99 });
  for (const id of ["sim-1", "sim-3"]) await c.waitInstance(id, (x) => vramPct(x) > 90, "GPU full");
  const r = await send();
  assert.equal(r.status, 200, await r.text());
  assert.equal(hostOf(r), "sim-2");
  const [entry] = await logged(1);
  assert.equal(entry.outcome, "ok");
  assert.equal(entry.candidates, 3);
  assert.deepEqual(entry.attempts.map((a) => [a.host, a.reason, a.error]), [["sim-2", "fits", null]]);
  assert.ok(entry.first_ms <= entry.duration_ms);
});

test("a busy host with the model loaded gives way to an idle one it fits on, but not to a full one", async () => {
  await loadOn("sim-2");
  for (const id of ["sim-1", "sim-3"]) await sim.scenario(id, { vram_pct: 99 });
  for (const id of ["sim-1", "sim-3"]) await c.waitInstance(id, (x) => vramPct(x) > 90, "GPU full");
  const a = await send({ stream: true });
  const b = await send({ stream: true });
  assert.deepEqual([hostOf(a), hostOf(b)], ["sim-2", "sim-2"], "the others would have to unload something");
  await Promise.all([a.text(), b.text()]);

  await sim.scenario("sim-3", { vram_pct: 10 });
  await c.waitInstance("sim-3", (x) => vramPct(x) < 15, "GPU free again");
  const d = await send({ stream: true });
  const e = await send({ stream: true });
  assert.deepEqual([hostOf(d), hostOf(e)], ["sim-2", "sim-3"]);
  await Promise.all([d.text(), e.text()]);
  assert.deepEqual((await logged(4)).map((x) => x.attempts[0].reason).sort(), ["fits", "loaded", "loaded", "loaded-busy"]);
});

test("requests that arrive together spread over the hosts", async () => {
  const all = await Promise.all(HOSTS.map(() => send()));
  assert.deepEqual(all.map(hostOf).sort(), HOSTS);
  await Promise.all(all.map((r) => r.text()));
});

for (const [v1, error] of [["error", "answered 500"], ["drop", "unreachable"]]) {
  for (const stream of [false, true]) {
    test(`a host that fails before answering (${v1}${stream ? ", streamed" : ""}) is replaced by another`, async () => {
      await loadOn("sim-2");
      await sim.scenario("sim-2", { v1 });
      const r = await send({ stream });
      const text = await r.text();
      assert.equal(r.status, 200, text);
      assert.notEqual(hostOf(r), "sim-2");
      assert.match(text, stream ? /data: \[DONE\]/ : /simulated response/);
      const [entry] = await logged(1);
      assert.equal(entry.outcome, "ok");
      assert.deepEqual(entry.attempts.map((a) => a.error), [error, null]);
      assert.equal(entry.attempts[0].host, "sim-2");

      // and the next request doesn't start with it, though it has the model loaded
      await sim.scenario("sim-2", { v1: "normal" });
      const again = await send();
      assert.notEqual(hostOf(again), "sim-2");
      await again.text();
    });
  }
}

test("when every host fails, the app gets the last one's error", async () => {
  for (const id of HOSTS) await sim.scenario(id, { v1: "error" });
  const r = await send();
  assert.equal(r.status, 500);
  assert.match((await r.json()).error.message, /simulated runner failure/);
  const [entry] = await logged(1);
  assert.equal(entry.outcome, "failed");
  assert.deepEqual(entry.attempts.map((a) => a.host).sort(), HOSTS, "each host once");
  assert.ok(!JSON.stringify(entry).includes("simulated runner failure"), "an error's text could quote the prompt");
});

test("an answer cut off midway isn't replayed on another host", async () => {
  await loadOn("sim-2");
  await sim.scenario("sim-2", { v1: "cut" });
  const r = await send({ stream: true });
  assert.equal(r.status, 200);
  let text = "";
  await assert.rejects(async () => {
    for await (const chunk of r.body.pipeThrough(new TextDecoderStream())) text += chunk;
  });
  assert.match(text, /This/);
  assert.ok(!text.includes("[DONE]"));
  const [entry] = await logged(1);
  assert.equal(entry.outcome, "interrupted");
  assert.deepEqual(entry.attempts.map((a) => [a.host, a.error]), [["sim-2", "cut off mid-answer"]]);

  // its slot is free again: the host gets the next request
  await sim.scenario("sim-2", { v1: "normal" });
  const next = await send();
  assert.equal(hostOf(next), "sim-2");
  await next.text();
});

test("a request waiting on a host that hangs moves on once the polls notice", async () => {
  await loadOn("sim-2");
  await sim.scenario("sim-2", { ollama: "hang" });
  const r = await send();
  assert.equal(r.status, 200, await r.text());
  assert.notEqual(hostOf(r), "sim-2");
  const [entry] = await logged(1);
  assert.deepEqual(entry.attempts.map((a) => a.error), ["stopped responding", null]);
});

test("an app that hangs up is logged as cancelled, and isn't sent to another host", async () => {
  const ctl = new AbortController();
  const r = await send({ stream: true }, { signal: ctl.signal });
  await r.body.getReader().read();
  ctl.abort();
  const [entry] = await logged(1);
  assert.equal(entry.outcome, "cancelled");
  assert.equal(entry.attempts.length, 1);
});

test("the log pages back, keeps no prompts, and is closed to gateway keys", async () => {
  await (await send()).text();
  await (await send()).text();
  await logged(2);
  const first = await c.get("/api/gateway/requests?limit=1");
  assert.equal(first.data.requests.length, 1);
  const second = await c.get(`/api/gateway/requests?limit=1&before=${first.data.next}`);
  assert.ok(second.data.requests[0].id < first.data.requests[0].id);
  assert.equal((await c.get("/api/gateway/requests?limit=0")).status, 400);
  assert.equal((await c.get("/api/gateway/requests?before=x")).status, 400);
  assert.ok(!JSON.stringify((await c.get("/api/gateway/requests?limit=500")).data).includes("private question"));
  const r = await fetch(`${stack.dashboard.url}/api/gateway/requests`, { headers: { Authorization: `Bearer ${key}` } });
  assert.equal(r.status, 403);
});
