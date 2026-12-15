# Gateway

The dashboard serves an OpenAI-compatible API at `/v1`. Apps that talk to OpenAI, such as Open WebUI, Continue, LangChain or the OpenAI client libraries, can use your whole fleet through one URL and one key. The dashboard sends each request to an Ollama host that has the model, and passes the answer back as it arrives.

The gateway is new and still growing: routing rules and per-key usage follow. See [M7 on the roadmap](../ROADMAP.md#m7-routing-gateway--10).

## Getting a key

The gateway takes gateway keys only. A browser session or an API token can't call it, and a gateway key can't call the dashboard's own API.

1. Open **API tokens** from the account menu and click **New token**.
2. Name it after the app, choose **Gateway (/v1)** under **Access**, pick an expiry and click **Create token**.
3. Copy the key. It's shown once, with the base URL to give the app.

Only admins can create gateway keys for now: running a model changes what is loaded on a host. Gateway keys are listed, expire and are revoked like [API tokens](api.md#api-tokens), and they're removed with their user.

With the login off (`PADDOCK_AUTH=off`), there are no keys and the gateway is open to anyone who can reach the dashboard, like the rest of it.

## Connecting an app

Set the app's OpenAI **base URL** to the dashboard's address followed by `/v1`, and the **API key** to the gateway key. For example, with the dashboard at `http://192.168.30.100:8080`:

```bash
curl http://192.168.30.100:8080/v1/chat/completions \
  -H "Authorization: Bearer paddock_…" \
  -H "Content-Type: application/json" \
  -d '{"model": "llama3.2:3b", "messages": [{"role": "user", "content": "Hello"}]}'
```

With the OpenAI Python library:

```python
from openai import OpenAI

client = OpenAI(base_url="http://192.168.30.100:8080/v1", api_key="paddock_…")
reply = client.chat.completions.create(model="llama3.2:3b", messages=[{"role": "user", "content": "Hello"}])
print(reply.choices[0].message.content)
```

Model names are Ollama's: `llama3.2:3b`, or `llama3.2` for `llama3.2:latest`, or an [alias](#aliases).

## Aliases

An alias is a name of your own for a model, such as `fast` for `qwen3:8b` or `gpt-4o-mini` for `llama3.2:3b`. Apps ask for the alias, and the gateway sends the request on with the model's real name. Change what an alias points to, and every app that uses it moves with it, without changing the apps' settings.

Set aliases on the **Gateway** page (admins; viewers can read them). Names are up to 64 letters, digits, `.`, `_` or `-`, start with a letter or a digit, and are unique whatever the case. A name has no colon, so it can't be mistaken for a model with a tag. An alias points to a model, not to another alias, and it wins over a model of the same name without a tag (`fast` over `fast:latest`). Up to 200 aliases.

`/v1/models` lists an alias next to the models while a reachable host has its model. The answer's `X-Paddock-Model` header names the model an alias stood for. Aliases are recorded in the audit log as `gateway.aliases`, and travel with the [configuration export](operations.md#configuration-export).

The **Gateway** page also shows the base URL, and every model in the fleet with the hosts that have it and where it's loaded.

## Endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/v1/models` | Every model installed on a reachable host, each listed once, and the aliases for them |
| GET | `/v1/models/{model}` | One model or alias, if a reachable host has the model |
| POST | `/v1/chat/completions` | Chat, streamed with `"stream": true` |
| POST | `/v1/completions` | Text completion |
| POST | `/v1/embeddings` | Embeddings |

The request goes to Ollama's own [OpenAI-compatible endpoint](https://github.com/ollama/ollama/blob/main/docs/openai.md) on the chosen host, as the app sent it. Whatever Ollama supports there, such as tools, JSON output or images, works through the gateway, and what it doesn't support doesn't. Streamed answers are passed on chunk by chunk as server-sent events. When the app closes the connection, the dashboard stops the request on the host.

Each answer has an `X-Paddock-Host` header with the ID of the host that answered.

## How a host is chosen

The gateway only uses hosts whose Ollama answered the dashboard's last poll, and only hosts that have the model installed. Among those it picks, in this order:

1. a host where the model is loaded and has room for another request;
2. an idle host where the model isn't loaded, but fits in the free GPU memory;
3. a host where the model is loaded but busy: the request waits its turn in Ollama there;
4. any other host with the model, where loading it may unload another.

Between equal hosts, the one with the fewest gateway requests running goes first, then the one with the most free GPU memory, then the first in the hosts list.

A host has room while it runs fewer gateway requests than its `OLLAMA_NUM_PARALLEL`. The dashboard reads that setting and the free GPU memory through the [agent](agent-linux.md). On a host without an agent it assumes one request at a time, and can't tell whether a model fits, so that host is used for models it doesn't have loaded only when no better one is left. Only requests through the gateway are counted: the dashboard can't see how busy an app that calls Ollama directly keeps a host.

The list of each host's installed models is read when the gateway needs it and kept for 30 seconds. A model pulled since then is looked up again when no host seems to have it.

## When a host fails

If a host fails before its answer begins, the gateway sends the request to the next best host, up to three hosts in all. That covers a host that:

- can't be reached, or drops the connection;
- stops answering the dashboard's polls for 5 seconds while the request waits;
- answers with a 5xx status, 429 or 404 (the model was just deleted), or whose proxy refuses the dashboard's key.

The host goes to the back of the line for that model for 30 seconds, or until it answers for it again.

Once the first part of an answer has been passed on, the request stays with its host. If that host fails then, the connection to the app is cut, so the app sees an incomplete answer rather than a second one mixed in. Errors in the request itself, such as a 400, aren't retried, and neither is a request that timed out, since the host may still be working on it.

## Request log

The **Gateway** page lists the latest requests: the model, each host it was sent to and why, what went wrong there, the result and the time taken. It's also at [`/api/gateway/requests`](api.md#gateway). Prompts, answers and keys aren't kept. Requests are deleted after [`history_retention_days`](configuration.md). Requests refused before a host is looked for, such as one with a bad key or an invalid body, aren't listed.

## Errors

Errors use OpenAI's shape, which client libraries show as the message:

```json
{"error": {"message": "The model 'mistral' does not exist on any reachable host", "type": "not_found_error", "param": null, "code": "model_not_found"}}
```

| Status | When |
|---|---|
| 400 | The body isn't a JSON object, or has no `model` |
| 401 | No key, or an unknown, revoked or expired one (`code: "bad_token"` or `"missing_key"`) |
| 403 | The key isn't a gateway key, or a browser sent the request from another site |
| 404 | No reachable host has the model (`code: "model_not_found"`) |
| 413 | The body is over 32 MB |
| 415 | The body isn't sent as `application/json` |
| 429 | Too many failed keys from one address: wait as `Retry-After` says |
| 502 | No host that was tried could be reached, or the proxy in front of Ollama refused the dashboard's key |
| 504 | The host didn't start answering within 5 minutes. An answer that isn't streamed only starts once it's complete, so use `"stream": true` for long ones |

Errors from Ollama itself, such as a model that can't run, are passed through with Ollama's status when no other host can take the request.
