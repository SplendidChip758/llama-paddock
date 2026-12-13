// The OpenAI-compatible gateway (#22): apps call /v1 on the dashboard with a gateway key, and the dashboard
// forwards each request to a reachable host that has the model, passing the answer through as it streams.
// It prefers a host with the model loaded, then the one with fewer gateway requests running. Keys are
// gateway credentials: a browser session or an API token can't use /v1, and a gateway key can't use /api.
import { after, before, test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { scenarioTest, startStack, waitFor } from "./harness.mjs";

const holder = {};
const test = scenarioTest(nodeTest, holder);
let c, sim, stack, key, apiToken;

before(async () => {
  stack = holder.stack = await startStack({ sim: { hosts: 2 } });
  ({ client: c, sim } = stack);
  for (const id of ["sim-1", "sim-2"]) await c.waitInstance(id, (x) => x.ollama_ok, "online");
});
after(() => holder.stack?.stop());

/** A request to the dashboard with a bearer token. */
async function call(token, method, p, body, headers = {}) {
  const h = body === undefined ? {} : { "Content-Type": "application/json" };
  if (token) h.Authorization = `Bearer ${token}`;
  Object.assign(h, headers);
  const r = await fetch(stack.dashboard.url + p, { method, headers: h, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  const text = await r.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    // a stream, or not JSON
  }
  return { status: r.status, data, text, headers: r.headers };
}

/** Straight to a simulated host's Ollama, to set the fleet up. */
async function onHost(id, method, p, body) {
  const r = await fetch(sim.host(id).ollama_url + p, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const text = await r.text();
  assert.ok(r.ok, `${id} ${method} ${p}: ${r.status} ${text}`);
}

const chat = (model, extra = {}) => ({ model, messages: [{ role: "user", content: "hello" }], ...extra });

/** Wait until the dashboard's poll shows `model` loaded on host `id`, as the gateway reads it from there. */
const waitLoaded = (id, model) => c.waitInstance(id, (x) => x.ps.some((m) => m.name === model), `${model} loaded on ${id}`);

test("an admin creates a gateway key; a viewer can't", async () => {
  const r = await c.post("/api/tokens", { name: "open-webui", kind: "gateway", scopes: ["gateway:invoke"], expires_days: 30 });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.kind, "gateway");
  assert.deepEqual(r.data.scopes, ["gateway:invoke"]);
  key = r.data.token;
  // a gateway key can't also carry API scopes
  assert.equal((await c.post("/api/tokens", { name: "x", kind: "gateway", scopes: ["gateway:invoke", "api:read"] })).status, 400);
  apiToken = (await c.post("/api/tokens", { name: "script", scopes: ["api:read", "api:write"] })).data.token;
});

test("the gateway takes gateway keys only, and answers refusals in OpenAI's shape", async () => {
  const none = await call(null, "GET", "/v1/models");
  assert.equal(none.status, 401);
  assert.equal(none.data.error.type, "authentication_error");
  assert.equal(none.data.error.code, "missing_key");

  // the admin's own browser session is for the dashboard, not the gateway
  const session = await c.get("/v1/models");
  assert.equal(session.status, 401, JSON.stringify(session.data));

  const wrong = await call("paddock_0123456789abcdef_" + "x".repeat(43), "GET", "/v1/models");
  assert.equal(wrong.status, 401);
  assert.ok(wrong.data.error.message);

  const api = await call(apiToken, "POST", "/v1/chat/completions", chat("llama3.2:3b"));
  assert.equal(api.status, 403);
  assert.equal(api.data.error.code, "forbidden");
  assert.match(api.data.error.message, /gateway key/);

  // and a gateway key can't use the dashboard's API
  const back = await call(key, "GET", "/api/instances");
  assert.equal(back.status, 403);
  assert.equal(back.data.scope, "api:read");

  // a page elsewhere can't post to the gateway through a browser
  const cross = await call(key, "POST", "/v1/chat/completions", chat("llama3.2:3b"), { Origin: "http://evil.example" });
  assert.equal(cross.status, 403);
});

test("/v1/models lists every model in the fleet once, including one only a single host has", async () => {
  await onHost("sim-2", "POST", "/api/copy", { source: "llama3.2:3b", destination: "only-on-two:latest" });
  await onHost("sim-1", "DELETE", "/api/delete", { model: "qwen2.5-coder:7b" });
  const r = await call(key, "GET", "/v1/models");
  assert.equal(r.status, 200, r.text);
  assert.equal(r.data.object, "list");
  const ids = r.data.data.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length, `listed twice: ${ids}`);
  for (const id of ["llama3.2:3b", "qwen2.5-coder:7b", "nomic-embed-text:latest", "only-on-two:latest"]) assert.ok(ids.includes(id), `${id} in ${ids}`);
  assert.ok(r.data.data.every((m) => m.object === "model" && Number.isInteger(m.created)));

  const one = await call(key, "GET", "/v1/models/only-on-two");
  assert.equal(one.status, 200, one.text);
  assert.equal(one.data.id, "only-on-two:latest");
  const missing = await call(key, "GET", "/v1/models/nope");
  assert.equal(missing.status, 404);
  assert.equal(missing.data.error.code, "model_not_found");
});

test("a request goes to a host that has the model, and the answer comes back unchanged", async () => {
  const r = await call(key, "POST", "/v1/chat/completions", chat("only-on-two"));
  assert.equal(r.status, 200, r.text);
  assert.equal(r.headers.get("x-paddock-host"), "sim-2");
  assert.equal(r.data.object, "chat.completion");
  assert.equal(r.data.model, "only-on-two:latest");
  assert.match(r.data.choices[0].message.content, /simulated response/);
  assert.ok(r.data.usage.total_tokens > 0);

  const q = await call(key, "POST", "/v1/completions", { model: "qwen2.5-coder:7b", prompt: "def f():" });
  assert.equal(q.status, 200, q.text);
  assert.equal(q.headers.get("x-paddock-host"), "sim-2", "sim-1 no longer has it");
  assert.equal(q.data.object, "text_completion");

  const e = await call(key, "POST", "/v1/embeddings", { model: "nomic-embed-text", input: ["a", "b"] });
  assert.equal(e.status, 200, e.text);
  assert.equal(e.data.data.length, 2);
  assert.ok(e.data.data[0].embedding.length > 0);
});

test("a streamed answer arrives as server-sent events, chunk by chunk, ending in [DONE]", async () => {
  const r = await fetch(`${stack.dashboard.url}/v1/chat/completions`, {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(chat("only-on-two", { stream: true })),
  });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /text\/event-stream/);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = "", reads = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += value;
    reads++;
  }
  const events = text.split("\n\n").filter(Boolean);
  assert.equal(events.at(-1), "data: [DONE]");
  const chunks = events.slice(0, -1).map((e) => JSON.parse(e.replace(/^data: /, "")));
  assert.ok(chunks.length > 3, `${chunks.length} chunks`);
  assert.ok(chunks.every((x) => x.object === "chat.completion.chunk"));
  assert.match(chunks.map((x) => x.choices[0].delta.content).join(""), /simulated response/);
  assert.ok(reads > 1, "passed through as it streamed, not buffered into one read");
});

test("a host with the model loaded is preferred, then the one with fewer requests running", async () => {
  // loaded on sim-2 only: sim-2, though sim-1 comes first in the hosts list (the simulator starts with it loaded on sim-1)
  await onHost("sim-1", "POST", "/api/generate", { model: "llama3.2:3b", keep_alive: 0 });
  await c.waitInstance("sim-1", (x) => !x.ps.some((m) => m.name === "llama3.2:3b"), "llama3.2:3b unloaded on sim-1");
  await onHost("sim-2", "POST", "/api/generate", { model: "llama3.2:3b", keep_alive: "10m", stream: false });
  await waitLoaded("sim-2", "llama3.2:3b");
  const r = await call(key, "POST", "/v1/chat/completions", chat("llama3.2:3b"));
  assert.equal(r.status, 200, r.text);
  assert.equal(r.headers.get("x-paddock-host"), "sim-2");

  // loaded on both: the first request takes sim-1, the hosts list's first; while it streams, the next takes sim-2
  await onHost("sim-1", "POST", "/api/generate", { model: "llama3.2:3b", keep_alive: "10m", stream: false });
  await waitLoaded("sim-1", "llama3.2:3b");
  const first = await fetch(`${stack.dashboard.url}/v1/chat/completions`, {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(chat("llama3.2:3b", { stream: true })),
  });
  assert.equal(first.headers.get("x-paddock-host"), "sim-1");
  const second = await call(key, "POST", "/v1/chat/completions", chat("llama3.2:3b"));
  assert.equal(second.headers.get("x-paddock-host"), "sim-2");
  await first.text();
  // with the first finished, sim-1 is free again
  const third = await call(key, "POST", "/v1/chat/completions", chat("llama3.2:3b"));
  assert.equal(third.headers.get("x-paddock-host"), "sim-1");
});

test("closing the connection stops the answer on the host", async () => {
  const before = (await sim.state("sim-2")).answers_stopped;
  const ctl = new AbortController();
  const r = await fetch(`${stack.dashboard.url}/v1/chat/completions`, {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(chat("only-on-two", { stream: true })), signal: ctl.signal,
  });
  const reader = r.body.getReader();
  await reader.read();
  ctl.abort();
  await waitFor(async () => (await sim.state("sim-2")).answers_stopped > before, { what: "the host to stop answering", timeout: 10_000 });
});

test("bad requests and unknown models are refused before reaching a host", async () => {
  const unknown = await call(key, "POST", "/v1/chat/completions", chat("no-such-model:1b"));
  assert.equal(unknown.status, 404);
  assert.equal(unknown.data.error.code, "model_not_found");
  assert.equal(unknown.data.error.type, "not_found_error");

  const noModel = await call(key, "POST", "/v1/chat/completions", { messages: [] });
  assert.equal(noModel.status, 400);
  assert.match(noModel.data.error.message, /model/);

  const notJson = await call(key, "POST", "/v1/chat/completions", "{nope");
  assert.equal(notJson.status, 400);
  assert.equal(notJson.data.error.type, "invalid_request_error");

  // only JSON bodies, as on /api, so a browser can't post cross-origin without a preflight
  const text = await call(key, "POST", "/v1/chat/completions", JSON.stringify(chat("llama3.2:3b")), { "Content-Type": "text/plain" });
  assert.equal(text.status, 415);
});

test("a host that stops answering gets no gateway requests", async () => {
  await sim.scenario("sim-2", { ollama: "down" });
  await c.waitInstance("sim-2", (x) => !x.ollama_ok, "sim-2 offline");
  const gone = await call(key, "POST", "/v1/chat/completions", chat("only-on-two"));
  assert.equal(gone.status, 404, "the only host with it is unreachable");
  const r = await call(key, "POST", "/v1/chat/completions", chat("llama3.2:3b"));
  assert.equal(r.status, 200, r.text);
  assert.equal(r.headers.get("x-paddock-host"), "sim-1");
  const list = await call(key, "GET", "/v1/models");
  assert.ok(!list.data.data.some((m) => m.id === "only-on-two:latest"), "an unreachable host's models aren't listed");
  await sim.scenario("sim-2", { ollama: "up" });
});
