# Gateway

The dashboard serves an OpenAI-compatible API at `/v1`. Apps that talk to OpenAI, such as Open WebUI, Continue, LangChain or the OpenAI client libraries, can use your whole fleet through one URL and one key. The dashboard sends each request to an Ollama host that has the model, and passes the answer back as it arrives.

The gateway is new and still growing: model aliases, load balancing with failover, routing rules and per-key usage follow. See [M7 on the roadmap](../ROADMAP.md#m7-routing-gateway--10).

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

Model names are Ollama's: `llama3.2:3b`, or `llama3.2` for `llama3.2:latest`.

## Endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/v1/models` | Every model installed on a reachable host, each listed once |
| GET | `/v1/models/{model}` | One model, if a reachable host has it |
| POST | `/v1/chat/completions` | Chat, streamed with `"stream": true` |
| POST | `/v1/completions` | Text completion |
| POST | `/v1/embeddings` | Embeddings |

The request goes to Ollama's own [OpenAI-compatible endpoint](https://github.com/ollama/ollama/blob/main/docs/openai.md) on the chosen host, as the app sent it. Whatever Ollama supports there, such as tools, JSON output or images, works through the gateway, and what it doesn't support doesn't. Streamed answers are passed on chunk by chunk as server-sent events. When the app closes the connection, the dashboard stops the request on the host.

Each answer has an `X-Paddock-Host` header with the ID of the host that answered.

## How a host is chosen

The gateway only uses hosts whose Ollama answered the dashboard's last poll, and only hosts that have the model installed. Among those it picks:

1. a host where the model is already loaded, so nothing has to load first;
2. then the host with the fewest gateway requests running;
3. then the first in the hosts list.

The list of each host's installed models is read when the gateway needs it and kept for 30 seconds. A model pulled since then is looked up again when no host seems to have it.

If the chosen host fails, the request fails: the gateway doesn't yet retry on another host. That and smarter choices come with load balancing ([#24](https://github.com/SplendidChip758/llama-paddock/issues/24)).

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
| 502 | The host can't be reached, or the proxy in front of its Ollama refused the dashboard's key |
| 504 | The host didn't start answering within 10 minutes |

Errors from Ollama itself, such as a model that can't run, are passed through with Ollama's status.
