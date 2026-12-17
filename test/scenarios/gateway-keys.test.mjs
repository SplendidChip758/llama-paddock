// Gateway keys (#26): each key's requests and tokens are counted, a key can be limited to models and aliases,
// and the request log says which key a request came with (/api/gateway/usage, /api/gateway/requests).
import { after, before, test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { scenarioTest, startStack, waitFor } from "./harness.mjs";

const holder = {};
const test = scenarioTest(nodeTest, holder);
let c, sim, stack;

before(async () => {
  stack = holder.stack = await startStack({ sim: { hosts: 2 } });
  ({ client: c, sim } = stack);
  for (const id of ["sim-1", "sim-2"]) await c.waitInstance(id, (x) => x.ollama_ok, "online");
  const r = await c.put("/api/gateway/aliases", { aliases: [{ name: "fast", model: "llama3.2:3b" }, { name: "code", model: "qwen2.5-coder:7b" }] });
  assert.equal(r.status, 200);
});
after(() => holder.stack?.stop());

const create = (name, extra = {}) => c.post("/api/tokens", { name, kind: "gateway", ...extra });
async function newKey(name, extra) {
  const r = await create(name, extra);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data;
}

const call = (key, method, p, body, opts = {}) => fetch(stack.dashboard.url + p, {
  method, headers: { Authorization: `Bearer ${key.token}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body), ...opts,
});
const messages = [{ role: "user", content: "one two three" }];
const ask = async (key, model, extra = {}) => {
  const r = await call(key, "POST", "/v1/chat/completions", { model, messages, ...extra });
  return { status: r.status, text: await r.text() };
};
const chunks = (text) => text.split("\n\n").filter((e) => e.startsWith("data: {")).map((e) => JSON.parse(e.slice(6)));

/** A key's requests in the log, newest first, once there are `count`. */
const logged = (key, count) => waitFor(async () => {
  const { data } = await c.get(`/api/gateway/requests?key=${key.id}`);
  return data.requests.length >= count && data.requests;
}, { what: `${count} requests of ${key.name}` });
const usage = async (key, range = "24h") => (await c.get(`/api/gateway/usage?range=${range}`)).data.keys.find((k) => k.key_id === key.id);

test("tokens are counted for each kind of answer, as Ollama reports them", async () => {
  const key = await newKey("counted");
  const plain = JSON.parse((await ask(key, "llama3.2:3b")).text).usage;
  const { prompt_tokens: prompt, completion_tokens: answer } = plain;
  assert.ok(prompt > 0 && answer > 0);

  const streamed = await ask(key, "llama3.2:3b", { stream: true });
  assert.equal(streamed.status, 200);
  await (await call(key, "POST", "/v1/completions", { model: "llama3.2:3b", prompt: "one two three", stream: true })).text();
  await (await call(key, "POST", "/v1/embeddings", { model: "nomic-embed-text", input: ["a", "b"] })).text();

  const [embed, completion, stream, first] = await logged(key, 4);
  for (const r of [first, stream, completion]) assert.deepEqual([r.prompt_tokens, r.completion_tokens], [prompt, answer], r.path);
  assert.deepEqual([embed.prompt_tokens, embed.completion_tokens], [2, null]);
  assert.ok([embed, completion, stream, first].every((r) => r.key_name === "counted"));

  const u = await usage(key);
  assert.deepEqual(
    { requests: u.requests, errors: u.errors, prompt_tokens: u.prompt_tokens, completion_tokens: u.completion_tokens, revoked: u.revoked },
    { requests: 4, errors: 0, prompt_tokens: 3 * prompt + 2, completion_tokens: 3 * answer, revoked: false },
  );
});

test("a streamed answer has usage only when the app asked for it", async () => {
  const key = await newKey("streams");
  const without = await ask(key, "llama3.2:3b", { stream: true });
  assert.ok(!without.text.includes("usage"), without.text);
  assert.ok(chunks(without.text).every((x) => x.choices.length === 1));
  assert.ok(without.text.endsWith("data: [DONE]\n\n"));

  const completion = await (await call(key, "POST", "/v1/completions", { model: "llama3.2:3b", prompt: "hi", stream: true })).text();
  assert.ok(!completion.includes("usage"), completion);
  assert.match(chunks(completion).map((x) => x.choices[0].text).join(""), /simulated response/);

  const asked = await ask(key, "llama3.2:3b", { stream: true, stream_options: { include_usage: true } });
  assert.ok(chunks(asked.text).at(-1).usage.total_tokens > 0);
  assert.equal((await logged(key, 3))[0].prompt_tokens, chunks(asked.text).at(-1).usage.prompt_tokens);
});

test("failures count as errors, and an answer stopped early has no token count", async () => {
  const key = await newKey("troubled");
  assert.equal((await ask(key, "no-such-model")).status, 404);
  const ctl = new AbortController();
  const r = await call(key, "POST", "/v1/completions", { model: "llama3.2:3b", prompt: "hi", stream: true }, { signal: ctl.signal });
  await r.body.getReader().read();
  ctl.abort();
  const [stopped] = await logged(key, 2);
  assert.deepEqual([stopped.outcome, stopped.prompt_tokens, stopped.completion_tokens], ["cancelled", null, null]);
  const u = await usage(key);
  assert.deepEqual([u.requests, u.errors, u.prompt_tokens], [2, 1, 0]);
});

test("a key limited to an alias uses its model only through the alias, and follows it", async () => {
  const key = await newKey("alias-only", { models: ["fast"] });
  assert.deepEqual(key.models, ["fast"]);
  assert.equal((await ask(key, "Fast")).status, 200);
  const refused = await ask(key, "llama3.2:3b");
  assert.equal(refused.status, 403);
  assert.equal(JSON.parse(refused.text).error.code, "model_not_allowed");
  assert.equal((await ask(key, "code")).status, 403);
  const list = await (await call(key, "GET", "/v1/models")).json();
  assert.deepEqual(list.data.map((m) => m.id), ["fast"]);
  assert.equal((await call(key, "GET", "/v1/models/fast")).status, 200);
  assert.equal((await call(key, "GET", "/v1/models/llama3.2:3b")).status, 403);

  // the refusals are in the log, sent to no host
  const [last] = await logged(key, 3);
  assert.deepEqual([last.status, last.attempts.length], [403, 0]);

  await c.put("/api/gateway/aliases", { aliases: [{ name: "fast", model: "qwen2.5-coder:7b" }, { name: "code", model: "qwen2.5-coder:7b" }] });
  assert.equal(JSON.parse((await ask(key, "fast")).text).model, "qwen2.5-coder:7b");
});

test("a key limited to a model uses it by name and through its aliases", async () => {
  const key = await newKey("model-only", { models: ["nomic-embed-text", "qwen2.5-coder:7b"] });
  assert.deepEqual(key.models, ["nomic-embed-text:latest", "qwen2.5-coder:7b"], "stored with the tag");
  assert.equal((await ask(key, "qwen2.5-coder:7b")).status, 200);
  assert.equal((await ask(key, "code")).status, 200);
  assert.equal((await ask(key, "llama3.2:3b")).status, 403);
  const ids = (await (await call(key, "GET", "/v1/models")).json()).data.map((m) => m.id);
  assert.deepEqual(ids.sort(), ["code", "fast", "nomic-embed-text:latest", "qwen2.5-coder:7b"]);
  const listed = (await c.get("/api/tokens")).data.tokens.find((t) => t.id === key.id);
  assert.deepEqual(listed.models, key.models);
});

test("bad model limits are refused", async () => {
  for (const models of [[], "fast", ["two words"], [""], [5]]) assert.equal((await create("bad", { models })).status, 400, JSON.stringify(models));
  assert.equal((await c.post("/api/tokens", { name: "script", scopes: ["api:read"], models: ["fast"] })).status, 400, "not for API tokens");
});

test("a revoked key keeps its usage, and is marked", async () => {
  const key = await newKey("retired");
  await ask(key, "llama3.2:3b");
  await logged(key, 1);
  assert.equal((await c.del(`/api/tokens/${key.id}`)).status, 200);
  const u = await usage(key, "30d");
  assert.deepEqual([u.key_name, u.requests, u.revoked], ["retired", 1, true]);
  assert.equal((await c.get("/api/gateway/usage?range=1y")).status, 400);
  // no part of a key's secret is kept
  assert.ok(!JSON.stringify((await c.get("/api/gateway/requests?limit=500")).data).includes("paddock_"));
});
