// Gateway routing (#25): host groups, rules that send a model or an alias to groups in order, and per-key
// limits on hosts, requests a minute and requests at once (/api/gateway/routing, PATCH /api/tokens/<id>).
import { after, before, beforeEach, test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Client, PASSWORD, scenarioTest, startStack, waitFor } from "./harness.mjs";

const HOSTS = ["sim-1", "sim-2", "sim-3"];
const MODEL = "llama3.2:3b";
const holder = {};
const test = scenarioTest(nodeTest, holder);
let c, sim, stack, key;

before(async () => {
  stack = holder.stack = await startStack({ sim: { hosts: 3 } });
  ({ client: c, sim } = stack);
  for (const id of HOSTS) await c.waitInstance(id, (x) => x.ollama_ok && x.agent_ok, "online");
  // a model only sim-1 has
  const r = await fetch(sim.host("sim-1").ollama_url + "/api/copy", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: MODEL, destination: "only-on-one:1b" }),
  });
  assert.ok(r.ok);
  assert.equal((await c.put("/api/gateway/aliases", { aliases: [{ name: "fast", model: MODEL }] })).status, 200);
  key = await newKey("app");
});
after(() => holder.stack?.stop());

const GROUPS = [{ name: "big", hosts: ["sim-3"] }, { name: "office", hosts: ["sim-2"] }];
const route = (rules, groups = GROUPS) => c.put("/api/gateway/routing", { groups, rules });
beforeEach(async () => {
  for (const id of HOSTS) await sim.scenario(id, { ollama: "up", v1: "normal" });
  for (const id of HOSTS) await c.waitInstance(id, (x) => x.ollama_ok, "back");
  const r = await route([]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
});

async function newKey(name, extra = {}) {
  const r = await c.post("/api/tokens", { name, kind: "gateway", ...extra });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data;
}
const send = (k, model, extra = {}) => fetch(`${stack.dashboard.url}/v1/chat/completions`, {
  method: "POST", headers: { Authorization: `Bearer ${k.token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ model, messages: [{ role: "user", content: "hello" }], ...extra }),
});
async function ask(k, model) {
  const r = await send(k, model);
  const text = await r.text();
  return { status: r.status, host: r.headers.get("x-paddock-host"), retryAfter: r.headers.get("retry-after"), data: JSON.parse(text) };
}
const listed = async (k) => (await (await fetch(`${stack.dashboard.url}/v1/models`, { headers: { Authorization: `Bearer ${k.token}` } })).json()).data.map((m) => m.id);
const logged = (k, count) => waitFor(async () => {
  const { data } = await c.get(`/api/gateway/requests?key=${k.id}`);
  return data.requests.length >= count && data.requests;
}, { what: `${count} requests of ${k.name}` });

test("bad groups and rules are refused, and nothing is saved", async () => {
  const bad = [
    [[{ name: "has space", hosts: [] }], []],
    [[{ name: "a", hosts: [] }, { name: "A", hosts: [] }], []],
    [[{ name: "a", hosts: ["no-such-host"] }], []],
    [GROUPS, [{ match: MODEL, groups: ["nope"] }]],
    [GROUPS, [{ match: MODEL, groups: [] }]],
    [GROUPS, [{ match: "two words", groups: ["big"] }]],
    [GROUPS, [{ match: MODEL, groups: ["big"] }, { match: MODEL, groups: ["office"] }]],
  ];
  for (const [groups, rules] of bad) assert.equal((await c.put("/api/gateway/routing", { groups, rules })).status, 400, JSON.stringify([groups, rules]));
  assert.equal((await c.put("/api/gateway/routing", { groups: GROUPS })).status, 400, "rules left out");
  assert.deepEqual((await c.get("/api/gateway/routing")).data, { groups: GROUPS, rules: [] });
  assert.equal(fs.statSync(path.join(stack.data.data, "gateway-routing.json")).mode & 0o777, 0o600);
});

test("a rule sends a model to its first group, then the next, then any other host if it may", async () => {
  // sim-1 starts with the model loaded, so without a rule it would get this
  assert.equal((await route([{ match: MODEL, groups: ["big", "office"], others: true }])).status, 200);
  assert.equal((await ask(key, MODEL)).host, "sim-3");

  // a host that fails hands over to the next group in the same request
  await sim.scenario("sim-3", { v1: "error" });
  assert.equal((await ask(key, MODEL)).host, "sim-2");
  const [entry] = await logged(key, 2);
  assert.deepEqual(entry.attempts.map((a) => [a.host, a.group]), [["sim-3", "big"], ["sim-2", "office"]]);

  for (const id of ["sim-2", "sim-3"]) await sim.scenario(id, { ollama: "down" });
  for (const id of ["sim-2", "sim-3"]) await c.waitInstance(id, (x) => !x.ollama_ok, "offline");
  assert.equal((await ask(key, MODEL)).host, "sim-1");

  // without "others" it stays in its groups, and the error says why
  await route([{ match: MODEL, groups: ["big", "office"], others: false }]);
  const refused = await ask(key, MODEL);
  assert.equal(refused.status, 404);
  assert.match(refused.data.error.message, /routing rules/);
  assert.ok(!(await listed(key)).includes(MODEL));
});

test("an alias's own rule counts before its model's", async () => {
  await route([{ match: MODEL, groups: ["office"] }]);
  assert.equal((await ask(key, "fast")).host, "sim-2", "the model's rule applies to its aliases");
  const r = await route([{ match: MODEL, groups: ["office"] }, { match: "FAST", groups: ["big"] }]);
  assert.equal(r.data.rules[1].match, "fast");
  assert.equal((await ask(key, "fast")).host, "sim-3");
  assert.equal((await ask(key, MODEL)).host, "sim-2");
});

test("a key limited to groups never leaves them, whatever a rule says", async () => {
  const office = await newKey("office-app", { groups: ["office"] });
  assert.deepEqual(office.groups, ["office"]);
  assert.equal((await ask(office, MODEL)).host, "sim-2");
  await route([{ match: MODEL, groups: ["big"], others: true }]);
  assert.equal((await ask(office, MODEL)).host, "sim-2");
  const one = await ask(office, "only-on-one:1b");
  assert.equal(one.status, 404);
  assert.match(one.data.error.message, /key's host groups/);
  assert.ok(!(await listed(office)).includes("only-on-one:1b"));
  assert.ok((await listed(key)).includes("only-on-one:1b"));

  // the group can't be removed under it
  const gone = await route([], [GROUPS[0]]);
  assert.equal(gone.status, 409);
  assert.match(gone.data.detail, /office-app/);
  assert.equal((await c.del(`/api/tokens/${office.id}`)).status, 200);
  assert.equal((await route([], [GROUPS[0]])).status, 200);
});

test("a key over its requests a minute gets 429 with Retry-After", async () => {
  const k = await newKey("slow", { requests_per_minute: 2 });
  assert.equal((await ask(k, MODEL)).status, 200);
  assert.equal((await ask(k, MODEL)).status, 200);
  const r = await ask(k, MODEL);
  assert.equal(r.status, 429);
  assert.equal(r.data.error.code, "rate_limit_exceeded");
  assert.equal(r.data.error.type, "rate_limit_error");
  assert.ok(Number(r.retryAfter) >= 1 && Number(r.retryAfter) <= 60, r.retryAfter);
  assert.equal((await ask(key, MODEL)).status, 200, "other keys aren't affected");
  const [entry] = await logged(k, 3);
  assert.deepEqual([entry.status, entry.attempts], [429, []]);

  // raised without a new key
  const up = await c.request("PATCH", `/api/tokens/${k.id}`, { requests_per_minute: 10 });
  assert.equal(up.status, 200, JSON.stringify(up.data));
  assert.equal((await ask(k, MODEL)).status, 200);
});

test("requests at once are limited, and a finished, refused or stopped one makes room", async () => {
  const k = await newKey("single", { max_concurrent: 1 });
  const first = await send(k, MODEL, { stream: true });
  assert.equal(first.status, 200);
  const r = await ask(k, MODEL);
  assert.equal(r.status, 429);
  assert.equal(r.data.error.code, "concurrency_limit_exceeded");
  assert.equal(r.retryAfter, "1");
  await first.text();
  assert.equal((await ask(k, MODEL)).status, 200);
  assert.equal((await ask(k, "no-such-model")).status, 404);

  const ctl = new AbortController();
  const stopped = await fetch(`${stack.dashboard.url}/v1/chat/completions`, {
    method: "POST", headers: { Authorization: `Bearer ${k.token}`, "Content-Type": "application/json" }, signal: ctl.signal,
    body: JSON.stringify({ model: MODEL, stream: true, messages: [{ role: "user", content: "hello" }] }),
  });
  await stopped.body.getReader().read();
  ctl.abort();
  await waitFor(async () => (await ask(k, MODEL)).status === 200, { what: "room after the app hung up", timeout: 5000 });
});

test("an admin changes a key's limits; what is left out stays, and null lifts a limit", async () => {
  const k = await newKey("tuned", { models: [MODEL], max_concurrent: 5 });
  const patch = (body) => c.request("PATCH", `/api/tokens/${k.id}`, body);
  const r = await patch({ requests_per_minute: 30 });
  assert.deepEqual([r.data.models, r.data.groups, r.data.requests_per_minute, r.data.max_concurrent], [[MODEL], null, 30, 5]);
  assert.equal(r.data.token, undefined);
  assert.equal((await ask(k, "nomic-embed-text")).status, 403);
  assert.equal((await patch({ models: null })).data.models, null);
  assert.ok((await listed(k)).includes("nomic-embed-text:latest"));
  for (const bad of [{ requests_per_minute: 0 }, { max_concurrent: 1.5 }, { max_concurrent: "5" }, { groups: ["nope"] }, { models: [] }]) {
    assert.equal((await patch(bad)).status, 400, JSON.stringify(bad));
  }
  const audit = await c.get("/api/audit?action=token.update");
  assert.match(audit.data.entries[0].detail, /models llama3\.2:3b.* → every model/);

  const script = (await c.post("/api/tokens", { name: "script", scopes: ["api:read"] })).data;
  assert.equal((await c.request("PATCH", `/api/tokens/${script.id}`, { max_concurrent: 1 })).status, 400, "not for API tokens");
  assert.equal((await c.post("/api/tokens", { name: "x", scopes: ["api:read"], max_concurrent: 1 })).status, 400);
});

test("viewers read the routing but can't change it or a key", async () => {
  const add = await c.post("/api/users", { username: "viewer1", role: "viewer" });
  const viewer = new Client(stack.dashboard.url);
  await viewer.post("/api/auth/login", { username: "viewer1", password: add.data.password });
  await viewer.post("/api/auth/password", { password: "viewer-password-1" });
  assert.equal((await viewer.get("/api/gateway/routing")).status, 200);
  assert.equal((await viewer.put("/api/gateway/routing", { groups: [], rules: [] })).status, 403);
  assert.equal((await viewer.request("PATCH", `/api/tokens/${key.id}`, { models: null })).status, 404, "as if it didn't exist");
});

test("groups and rules travel with the configuration export", async () => {
  await route([{ match: "fast", groups: ["big"], others: false }]);
  const exp = (await c.post("/api/config/export", { password: PASSWORD, unencrypted: true })).data;
  assert.equal(exp.config.gateway_routing.groups.length, 2);
  assert.equal((await route([], [])).status, 200);
  const run = (dry_run) => c.post("/api/config/import", { file: exp, sections: ["routing"], dry_run });
  assert.deepEqual((await run(true)).data.items.map((i) => [i.label, i.action]), [["group big", "add"], ["group office", "add"], ["rule for fast", "add"]]);
  const r = await run(false);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await ask(key, "fast")).host, "sim-3");
});

test("routing rules that can't be read stop the gateway rather than being skipped", async () => {
  const file = path.join(stack.data.data, "gateway-routing.json");
  const good = fs.readFileSync(file);
  fs.writeFileSync(file, "{broken");
  const r = await ask(key, MODEL);
  assert.equal(r.status, 500);
  assert.match(r.data.error.message, /routing rules/);
  fs.writeFileSync(file, good);
  assert.equal((await ask(key, MODEL)).status, 200);
});
