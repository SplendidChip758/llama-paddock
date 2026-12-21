# Gateway

The dashboard serves an OpenAI-compatible API at `/v1`. Apps that talk to OpenAI, such as Open WebUI, Continue, LangChain or the OpenAI client libraries, can use your whole fleet through one URL and one key. The dashboard sends each request to an Ollama host that has the model, and passes the answer back as it arrives.

The gateway is new and still growing: service classes and other providers follow. See [M7 on the roadmap](../ROADMAP.md#m7-routing-gateway--10).

## Getting a key

The gateway takes gateway keys only. A browser session or an API token can't call it, and a gateway key can't call the dashboard's own API.

1. Open **API tokens** from the account menu and click **New token**.
2. Name it after the app, choose **Gateway (/v1)** under **Access**, pick an expiry and click **Create token**. You can [limit what it may use](#limiting-a-key).
3. Copy the key. It's shown once, with the base URL to give the app.

Only admins can create gateway keys for now: running a model changes what is loaded on a host. Gateway keys are listed, expire and are revoked like [API tokens](api.md#api-tokens), and they're removed with their user.

### Limiting a key

A key has no limits unless you set some when you create it, or later with **Limits** next to the key under **API tokens** (admins). A change applies from the key's next request, and the key itself stays the same.

| Limit | What it does |
|---|---|
| **Models** | The key can use only the models and aliases you pick. `/v1/models` lists only those, and a request for another gets 403 |
| **Hosts** | Its requests go only to hosts in the [groups](#host-groups-and-rules) you pick, whatever the rules say |
| **Requests a minute** | More than this in any 60 seconds get 429, with `Retry-After` saying when there's room again |
| **Requests at once** | More than this running at the same time get 429 |

Most OpenAI client libraries wait and try again after a 429. Refused requests don't count towards the limits. The counts are kept in memory, so they start over when the dashboard restarts.

For models:

- Pick an **alias** to let the app use whatever the alias stands for, also after you point it at another model. The model's own name doesn't work with that key, unless you pick it too.
- Pick a **model** to let the app use it by its name or through any alias of it.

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

## Host groups and rules

By default a model can go to any host that has it. To decide which hosts serve what, put hosts in **groups**, such as `gpu-big` or `office`, and add **rules** on the **Gateway** page under **Routing** (admins; viewers can read them).

A rule names a model or an alias and the groups its requests go to, in order:

- The first group's hosts come first. Inside a group, the host is [chosen as usual](#how-a-host-is-chosen).
- The next group is used when no host in the ones before it can answer: they're unreachable, don't have the model, or just failed. A group that's only busy keeps its requests. To share the load between hosts, put them in the same group.
- With **Any other host after that**, the rest of the fleet is the last resort. Without it, requests never leave the rule's groups, and get 404 when none of their hosts can answer.

A model's rule also applies to its aliases, unless the alias has a rule of its own. A host can be in several groups. A group that a key is limited to can't be renamed or removed until the key is changed.

For example, with `gpu-big` and `office` as groups, a rule that sends `qwen3:32b` to `gpu-big` only keeps the large model off the office PCs, and one that sends `fast` to `office`, then `gpu-big` keeps small chats away from the large GPUs while an office PC is up.

Groups and rules are recorded in the audit log as `gateway.routing`, and travel with the [configuration export](operations.md#configuration-export).

## Endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/v1/models` | Every model installed on a reachable host, each listed once, and the aliases for them. A [limited key](#limiting-a-key) sees only its own |
| GET | `/v1/models/{model}` | One model or alias, if a reachable host has the model |
| POST | `/v1/chat/completions` | Chat, streamed with `"stream": true` |
| POST | `/v1/completions` | Text completion |
| POST | `/v1/embeddings` | Embeddings |
| POST | `/v1/feedback` | [What became of an answer](#request-ids-and-feedback). Not part of OpenAI's API |

The request goes to Ollama's own [OpenAI-compatible endpoint](https://github.com/ollama/ollama/blob/main/docs/openai.md) on the chosen host, as the app sent it, except that an alias is replaced by its model and a streamed request also asks for its [token counts](#usage-by-key). Whatever Ollama supports there, such as tools, JSON output or images, works through the gateway, and what it doesn't support doesn't. Streamed answers are passed on chunk by chunk as server-sent events. When the app closes the connection, the dashboard stops the request on the host.

Each answer has an `X-Paddock-Host` header with the ID of the host that answered.

## Request IDs and feedback

Every answer from these endpoints, errors included, has an `X-Request-Id` header, such as `req_3f9a1c5e7b2d4f6081a2b3c4`. It's the header OpenAI uses, so its client libraries show it as `_request_id` and with their errors. The [request log](#request-log) lists the same ID. The gateway makes up every ID itself: one that the app sends is ignored.

With that ID, an app can tell the gateway how the answer turned out. A 200 only says that a host answered, not that the answer was any good:

```bash
curl http://192.168.30.100:8080/v1/feedback \
  -H "Authorization: Bearer paddock_…" \
  -H "Content-Type: application/json" \
  -d '{"request_id": "req_3f9a1c5e7b2d4f6081a2b3c4", "outcome": "accepted"}'
```

| `outcome` | Meaning |
|---|---|
| `accepted` | The answer was used |
| `rejected` | The answer wasn't good enough, or its tests failed |
| `tests_passed` | The answer passed the app's own checks, such as a test run |
| `retried` | The app asked again instead of using it |

- Only the key that made the request can give feedback on it. Any other key gets 404, as for an ID that doesn't exist.
- Send it once the answer has ended. Before that it gets 409, after which most client libraries try again.
- Feedback sent again replaces the earlier one.
- Only the two fields are accepted, and anything else gets 400: there is no place for comments, prompts or answers.
- It doesn't count towards the key's [limits](#limiting-a-key).
- It's kept with the request and deleted with it. Requests that aren't in the log can't have any.

For now feedback is only shown in the request log and returned by [`/api/gateway/requests`](api.md#gateway). It doesn't change how a host is chosen.

## How a host is chosen

The gateway only uses hosts whose Ollama answered the dashboard's last poll, and only hosts that have the model installed. [Rules](#host-groups-and-rules) and the key's host groups narrow that down further. Among those it picks, in this order:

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

## Usage by key

The **Gateway** page adds up each key's requests, errors, prompt tokens and answer tokens over the last 24 hours, 7 days or 30 days, so give each app a key of its own. Viewers see it too, with the keys' names. The numbers come from the [request log](#request-log), so they go back no further than it does, and a revoked key stays listed until its requests are deleted.

Tokens are counted by Ollama. An answer that was cut off or stopped early has no count, so its tokens are missing from the totals. For streamed answers the gateway asks Ollama for the count (`stream_options.include_usage`) and leaves it out of the answer unless the app asked for it too.

## Request log

The **Gateway** page lists the latest requests: the key, the model, each host it was sent to and why, what went wrong there, the result, the app's [feedback](#request-ids-and-feedback), the tokens and the time taken, with the request's ID. **Show requests** next to a key lists only its requests. It's also at [`/api/gateway/requests`](api.md#gateway). Prompts and answers aren't kept, and of a key only its name and ID. Requests are deleted after [`history_retention_days`](configuration.md). Requests refused before a host is looked for, such as one with a bad key or an invalid body, aren't listed.

## Errors

Errors use OpenAI's shape, which client libraries show as the message:

```json
{"error": {"message": "The model 'mistral' does not exist on any reachable host", "type": "not_found_error", "param": null, "code": "model_not_found"}}
```

| Status | When |
|---|---|
| 400 | The body isn't a JSON object, or has no `model`. For feedback: a field is missing, unknown or has another value |
| 401 | No key, or an unknown, revoked or expired one (`code: "bad_token"` or `"missing_key"`) |
| 403 | The key isn't a gateway key, it's limited to other models (`code: "model_not_allowed"`), or a browser sent the request from another site |
| 404 | No reachable host has the model, or only hosts that a rule or the key's host groups don't allow (`code: "model_not_found"`). For feedback: the key has no such request (`code: "request_not_found"`) |
| 409 | Feedback on a request that is still running (`code: "request_running"`) |
| 413 | The body is over 32 MB |
| 415 | The body isn't sent as `application/json` |
| 429 | The key is over its [limit](#limiting-a-key) (`code: "rate_limit_exceeded"` or `"concurrency_limit_exceeded"`), or too many failed keys came from one address: wait as `Retry-After` says |
| 502 | No host that was tried could be reached, or the proxy in front of Ollama refused the dashboard's key |
| 504 | The host didn't start answering within 5 minutes. An answer that isn't streamed only starts once it's complete, so use `"stream": true` for long ones |

Errors from Ollama itself, such as a model that can't run, are passed through with Ollama's status when no other host can take the request.
