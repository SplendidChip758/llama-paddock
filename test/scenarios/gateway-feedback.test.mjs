// Request IDs and feedback (#163): every /v1 answer has an X-Request-Id, and the key that made a request can say
// what became of its answer (POST /v1/feedback), which the request log shows. Nothing but the outcome is kept.
import { after, before, test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { scenarioTest, startDashboard, startStack, waitFor } from "./harness.mjs";

const holder = {};
const test = scenarioTest(nodeTest, holder);
let c, stack, key, other;

before(async () => {
  stack = holder.stack = await startStack({ sim: { hosts: 1 } });
  c = stack.client;
  await c.waitInstance("sim-1", (x) => x.ollama_ok, "online");
  const create = async (name, extra) => {
    const r = await c.post("/api/tokens", { name, kind: "gateway", ...extra });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return r.data;
  };
  key = await create("app");
  other = await create("other", { requests_per_minute: 1 });
});
after(() => holder.stack?.stop());

const ID = /^req_[0-9a-f]{24}$/;
const call = (k, method, p, body, opts = {}) => fetch(stack.dashboard.url + p, {
  method, headers: { ...(k ? { Authorization: `Bearer ${k.token}` } : {}), "Content-Type": "application/json", ...opts.headers },
  body: body && JSON.stringify(body), signal: opts.signal,
});
const ask = (k, extra = {}, opts) => call(k, "POST", "/v1/chat/completions", { model: "llama3.2:3b", messages: [{ role: "user", content: "hi" }], ...extra }, opts);
const idOf = (r) => r.headers.get("x-request-id");
/** Ask, read the whole answer, and return its request ID. */
async function answered(k, extra) {
  const r = await ask(k, extra);
  assert.equal(r.status, 200);
  await r.text();
  return idOf(r);
}
async function send(k, request_id, outcome, extra = {}) {
  const r = await call(k, "POST", "/v1/feedback", { request_id, outcome, ...extra });
  return { status: r.status, data: await r.json(), headers: r.headers };
}
const entry = async (id) => (await c.get("/api/gateway/requests?limit=500")).data.requests.find((r) => r.request_id === id);

test("every answer has an ID of its own, refusals and errors included", async () => {
  const answers = [
    await ask(key), await ask(key, { stream: true }), await ask(key, { model: "no-such-model" }),
    await call(key, "POST", "/v1/chat/completions", {}), await call(key, "GET", "/v1/models"), await call(key, "GET", "/v1/models/llama3.2:3b"),
    await call(null, "GET", "/v1/models"), await ask({ token: "paddock_0123456789abcdef_" + "x".repeat(43) }),
  ];
  assert.deepEqual(answers.map((r) => r.status), [200, 200, 404, 400, 200, 200, 401, 401]);
  await Promise.all(answers.map((r) => r.text()));
  for (const r of answers) assert.match(idOf(r) ?? "", ID, `${r.status} ${r.url}`);
  assert.equal(new Set(answers.map(idOf)).size, answers.length);
  // the log has the same ID, and the dashboard's own API has none
  assert.equal((await entry(idOf(answers[2]))).status, 404);
  assert.equal((await c.get("/api/gateway/requests")).data.requests.length, 3);

  const named = await ask(key, {}, { headers: { "X-Request-Id": "mine" } });
  await named.text();
  assert.match(idOf(named), ID, "an ID the app sends isn't used");
});

test("feedback is kept with its request, and later feedback replaces it", async () => {
  const id = await answered(key, { stream: true });
  assert.deepEqual([(await entry(id)).feedback, (await entry(id)).feedback_t], [null, null]);
  for (const outcome of ["accepted", "tests_passed", "retried", "rejected"]) {
    const r = await send(key, id, outcome);
    assert.deepEqual([r.status, r.data], [200, { request_id: id, outcome }]);
    assert.notEqual(idOf(r), id, "the feedback call has its own ID");
    const e = await entry(id);
    assert.equal(e.feedback, outcome);
    assert.ok(Math.abs(e.feedback_t - Date.now() / 1000) < 30);
  }
});

test("only the key that made a request can say how it went, within no limit", async () => {
  const id = await answered(key);
  const theirs = await send(other, id, "rejected");
  const unknown = await send(other, "req_" + "0".repeat(24), "rejected");
  assert.deepEqual([theirs.status, theirs.data.error.code], [404, "request_not_found"]);
  assert.deepEqual(theirs.data, unknown.data, "nothing tells another key that the ID exists");
  assert.equal((await entry(id)).feedback, null);

  // `other` may make one request a minute; feedback isn't one
  const own = await answered(other);
  assert.equal((await ask(other)).status, 429);
  assert.equal((await send(other, own, "accepted")).status, 200);

  // a session isn't a key here either
  assert.equal((await c.post("/v1/feedback", { request_id: id, outcome: "accepted" })).status, 401);
});

test("anything but an ID and a known outcome is refused", async () => {
  const id = await answered(key);
  for (const [request_id, outcome, extra] of [
    [undefined, "accepted"], [5, "accepted"], [id, undefined], [id, "great"], [id, "constructor"], [id, ["accepted"]], [id, "accepted", { comment: "the prompt was ..." }],
  ]) {
    const r = await send(key, request_id, outcome, extra);
    assert.equal(r.status, 400, JSON.stringify([request_id, outcome, extra]));
    assert.equal(r.data.error.type, "invalid_request_error");
  }
  assert.equal((await entry(id)).feedback, null);
});

test("a request that is still running takes feedback once it has ended", async () => {
  const ctl = new AbortController();
  const r = await ask(key, { stream: true }, { signal: ctl.signal });
  const id = idOf(r);
  await r.body.getReader().read();
  const early = await send(key, id, "retried");
  assert.deepEqual([early.status, early.data.error.code], [409, "request_running"]);
  assert.equal((await send(other, id, "retried")).status, 404, "and other keys aren't told that it's running");
  ctl.abort();
  await waitFor(async () => (await send(key, id, "retried")).status === 200, { what: "feedback on the stopped request" });
  const e = await entry(id);
  assert.deepEqual([e.outcome, e.feedback], ["cancelled", "retried"]);
});

test("feedback survives a restart, and with the login off needs no key", async () => {
  const id = await answered(key);
  assert.equal((await send(key, id, "accepted")).status, 200);
  const restart = async (env) => {
    await stack.dashboard.stop();
    stack.dashboard = await startDashboard(stack.data, { port: stack.dashboard.port, env });
    await c.waitInstance("sim-1", (x) => x.ollama_ok, "online");
  };
  await restart();
  assert.equal((await entry(id)).feedback, "accepted");
  assert.equal((await send(key, id, "rejected")).status, 200);

  await restart({ PADDOCK_AUTH: "off" });
  assert.equal((await send(null, await answered(null), "accepted")).status, 200);
  assert.equal((await send(null, id, "accepted")).status, 404, "a request made with a key stays that key's");
});
