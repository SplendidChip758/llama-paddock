// Gateway aliases (#23): names apps can ask for instead of a model, such as `fast` for a small chat model.
// The gateway sends the request on with the alias's model, /v1/models lists an alias while its model is
// on a reachable host, and admins edit them on the Gateway page (/api/gateway/aliases); viewers read them.
import { after, before, test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { Client, PASSWORD, scenarioTest, startStack } from "./harness.mjs";

const holder = {};
const test = scenarioTest(nodeTest, holder);
let c, sim, stack, key;

before(async () => {
  stack = holder.stack = await startStack({ sim: { hosts: 2 } });
  ({ client: c, sim } = stack);
  for (const id of ["sim-1", "sim-2"]) await c.waitInstance(id, (x) => x.ollama_ok, "online");
  key = (await c.post("/api/tokens", { name: "app", kind: "gateway", scopes: ["gateway:invoke"] })).data.token;
  // a model only sim-2 has
  const r = await fetch(sim.host("sim-2").ollama_url + "/api/copy", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: "llama3.2:3b", destination: "tiny:1b" }),
  });
  assert.ok(r.ok);
});
after(() => holder.stack?.stop());

async function gateway(method, p, body) {
  const r = await fetch(stack.dashboard.url + p, {
    method, headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json(), headers: r.headers };
}

const chat = (model) => ({ model, messages: [{ role: "user", content: "hello" }] });

test("an admin sets aliases; bad names, bad models and duplicates are refused", async () => {
  const bad = [
    [{ name: "has:colon", model: "llama3.2:3b" }],
    [{ name: "", model: "llama3.2:3b" }],
    [{ name: "x", model: "" }],
    [{ name: "x", model: "two words" }],
    [{ name: "fast", model: "llama3.2:3b" }, { name: "FAST", model: "tiny:1b" }],
  ];
  for (const aliases of bad) assert.equal((await c.put("/api/gateway/aliases", { aliases })).status, 400, JSON.stringify(aliases));
  assert.equal((await c.put("/api/gateway/aliases", { aliases: "fast" })).status, 400);

  const r = await c.put("/api/gateway/aliases", {
    aliases: [{ name: "fast", model: "tiny:1b" }, { name: "embed", model: "nomic-embed-text" }, { name: "gone", model: "not-installed:7b" }],
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // stored with the tag Ollama would use
  assert.deepEqual(r.data.aliases.map((a) => a.model), ["tiny:1b", "nomic-embed-text:latest", "not-installed:7b"]);
  assert.deepEqual((await c.get("/api/gateway/aliases")).data.aliases, r.data.aliases);

  const file = path.join(stack.data.data, "gateway-aliases.json");
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);

  const audit = await c.get("/api/audit?action=gateway.aliases");
  assert.match(audit.data.entries[0].detail, /fast: none → tiny:1b/);
});

test("a request for an alias goes to a host with its model, sent on with the model's name", async () => {
  const r = await gateway("POST", "/v1/chat/completions", chat("fast"));
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.headers.get("x-paddock-host"), "sim-2", "only sim-2 has tiny:1b");
  assert.equal(r.headers.get("x-paddock-model"), "tiny:1b");
  assert.equal(r.data.model, "tiny:1b", "Ollama answered for the model, not the alias");

  // names compare without regard to case, as duplicates do
  assert.equal((await gateway("POST", "/v1/chat/completions", chat("Fast"))).status, 200);

  const e = await gateway("POST", "/v1/embeddings", { model: "embed", input: "hello" });
  assert.equal(e.status, 200, JSON.stringify(e.data));
  assert.equal(e.headers.get("x-paddock-model"), "nomic-embed-text:latest");
});

test("/v1/models lists an alias while a reachable host has its model", async () => {
  const ids = (await gateway("GET", "/v1/models")).data.data.map((m) => m.id);
  assert.ok(ids.includes("fast") && ids.includes("embed"), `${ids}`);
  assert.ok(!ids.includes("gone"), "its model isn't installed anywhere");
  assert.equal((await gateway("GET", "/v1/models/fast")).data.id, "fast");

  const gone = await gateway("POST", "/v1/chat/completions", chat("gone"));
  assert.equal(gone.status, 404);
  assert.match(gone.data.error.message, /not-installed:7b.*alias 'gone'/);

  // the host with tiny:1b goes away: so does the alias
  await sim.scenario("sim-2", { ollama: "down" });
  await c.waitInstance("sim-2", (x) => !x.ollama_ok, "sim-2 offline");
  const now = (await gateway("GET", "/v1/models")).data.data.map((m) => m.id);
  assert.ok(!now.includes("fast") && now.includes("embed"), `${now}`);
  assert.equal((await gateway("POST", "/v1/chat/completions", chat("fast"))).status, 404);
  await sim.scenario("sim-2", { ollama: "up" });
  await c.waitInstance("sim-2", (x) => x.ollama_ok, "sim-2 back");
});

test("the Gateway page's model list shows each model's hosts, and whether it's loaded there", async () => {
  const r = await c.get("/api/gateway/models");
  assert.equal(r.status, 200);
  const llama = r.data.models.find((m) => m.id === "llama3.2:3b");
  assert.deepEqual(llama.hosts.map((h) => h.id).sort(), ["sim-1", "sim-2"]);
  // the simulator starts with llama3.2:3b loaded on its first host
  assert.equal(llama.hosts.find((h) => h.id === "sim-1").loaded, true);
  assert.deepEqual(r.data.models.find((m) => m.id === "tiny:1b").hosts.map((h) => h.id), ["sim-2"]);
});

test("viewers read the aliases but can't change them; gateway keys can't use these endpoints", async () => {
  const add = await c.post("/api/users", { username: "viewer1", role: "viewer" });
  const viewer = new Client(stack.dashboard.url);
  await viewer.post("/api/auth/login", { username: "viewer1", password: add.data.password });
  await viewer.post("/api/auth/password", { password: "viewer-password-1" });
  assert.equal((await viewer.get("/api/gateway/aliases")).status, 200);
  assert.equal((await viewer.get("/api/gateway/models")).status, 200);
  assert.equal((await viewer.put("/api/gateway/aliases", { aliases: [] })).status, 403);
  assert.equal((await gateway("GET", "/api/gateway/aliases")).status, 403);
});

test("aliases travel with the configuration export", async () => {
  const exp = await c.post("/api/config/export", { password: PASSWORD, unencrypted: true });
  assert.equal(exp.status, 200, JSON.stringify(exp.data).slice(0, 300));
  const payload = exp.data;
  const aliases = payload.config.gateway_aliases;
  assert.deepEqual(aliases?.map((a) => a.name), ["fast", "embed", "gone"]);

  // removed here, then a dry-run import says it would add them back
  assert.equal((await c.put("/api/gateway/aliases", { aliases: [] })).status, 200);
  const dry = await c.post("/api/config/import", { file: payload, sections: ["aliases"], dry_run: true });
  assert.equal(dry.status, 200, JSON.stringify(dry.data));
  const items = dry.data.items.filter((i) => i.section === "aliases");
  assert.deepEqual(items.map((i) => i.action), ["add", "add", "add"]);
});
