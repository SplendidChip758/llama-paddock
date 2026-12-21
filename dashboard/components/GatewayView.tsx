"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, copyText, fmtMs, fmtNum } from "@/lib/format";
import type { Alias, FeedbackOutcome, FleetModel, GatewayReason, GatewayRequest, GatewayUsage } from "@/lib/types";
import { whenText } from "./AlertBits";
import { GatewayRouting } from "./GatewayRouting";
import { usePaddock } from "./PaddockProvider";

/** Same rule as ALIAS_NAME in lib/gateway.ts, so a bad name is caught before saving. */
const ALIAS_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

/** `llama3` means `llama3:latest`, as in lib/gateway.ts. */
const fullName = (name: string) => (/:[^/]+$/.test(name) ? name : `${name}:latest`);

interface Row extends Alias {
  /** stable across edits, for React keys */
  key: number;
}

let nextKey = 0;
const toRows = (list: Alias[]): Row[] => list.map((a) => ({ ...a, key: nextKey++ }));
const sameList = (a: Alias[], b: Alias[]) =>
  a.length === b.length && a.every((x, i) => x.name === b[i].name && fullName(x.model) === fullName(b[i].model));

export function GatewayView() {
  const { readOnly, toast } = usePaddock();
  const [saved, setSaved] = useState<Alias[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [models, setModels] = useState<FleetModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [baseUrl, setBaseUrl] = useState("/v1");
  /** the key whose requests the log shows; null for all */
  const [keyShown, setKeyShown] = useState<KeyRef | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, m] = await Promise.all([
        api<{ aliases: Alias[] }>("/api/gateway/aliases"),
        api<{ models: FleetModel[] }>("/api/gateway/models"),
      ]);
      setSaved(a.aliases);
      setRows(toRows(a.aliases));
      setModels(m.models);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    setBaseUrl(`${window.location.origin}/v1`);
    load();
  }, [load]);

  const byModel = useMemo(() => new Map((models ?? []).map((m) => [m.id, m])), [models]);
  const dirty = saved !== null && !sameList(saved, rows);
  const invalid = rows.some((r) => !ALIAS_NAME.test(r.name.trim()) || !r.model.trim());
  const duplicate = rows.find((r, i) => rows.findIndex((x) => x.name.trim().toLowerCase() === r.name.trim().toLowerCase()) !== i);

  const edit = (key: number, patch: Partial<Alias>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const save = async () => {
    setBusy(true);
    try {
      const r = await api<{ aliases: Alias[] }>("/api/gateway/aliases", {
        method: "PUT",
        body: { aliases: rows.map(({ name, model }) => ({ name: name.trim(), model: model.trim() })) },
      });
      setSaved(r.aliases);
      setRows(toRows(r.aliases));
      toast("Aliases saved", "ok");
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (await copyText(baseUrl)) toast("Copied", "ok");
    else toast("Couldn't copy: select the URL and copy it", "bad");
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Gateway</h1>
          <div className="sub">
            An OpenAI-compatible API for apps such as Open WebUI. Give them the base URL{" "}
            <span className="mono">{baseUrl}</span> and a gateway key from <Link href="/tokens">API tokens</Link>.
            Each request goes to the best host that has the model, and to another if that one fails before answering.
          </div>
        </div>
        <button className="btn" onClick={copy}>Copy base URL</button>
      </div>

      {error && <div className="notice bad">{error}</div>}

      <div className="card">
        <div className="row" style={{ marginBottom: 8 }}>
          <h3 className="grow" style={{ margin: 0 }}>Aliases</h3>
          {!readOnly && (
            <>
              <button className="btn sm" onClick={() => setRows((rs) => [...rs, { name: "", model: "", key: nextKey++ }])}>Add alias</button>
              <button className="btn primary sm" disabled={!dirty || invalid || !!duplicate || busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
            </>
          )}
        </div>
        <div className="hint" style={{ marginBottom: 12 }}>
          Names apps can ask for instead of a model, so you can change the model behind them without touching the apps.
          An alias wins over a model with the same name without a tag.
        </div>
        {duplicate && <div className="notice warn">The alias &quot;{duplicate.name.trim()}&quot; is listed twice.</div>}
        {saved === null ? (
          <div className="empty">{error ? "Couldn't load the aliases." : "Loading…"}</div>
        ) : rows.length === 0 ? (
          <div className="empty">No aliases yet.{!readOnly && " Add one, such as fast for a small chat model."}</div>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Alias</th>
                  <th>Model</th>
                  <th>Hosts with the model</th>
                  {!readOnly && <th />}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const target = r.model.trim() ? byModel.get(fullName(r.model.trim())) : undefined;
                  const badName = r.name.trim() !== "" && !ALIAS_NAME.test(r.name.trim());
                  return (
                    <tr key={r.key}>
                      <td>
                        {readOnly ? <b className="mono">{r.name}</b> : (
                          <input type="text" aria-label="Alias name" className="mono" value={r.name} placeholder="fast" maxLength={64}
                            aria-invalid={badName} onChange={(e) => edit(r.key, { name: e.target.value })} />
                        )}
                        {badName && <div className="hint" style={{ color: "var(--bad)" }}>Letters, digits, dots, dashes and underscores; no colon.</div>}
                      </td>
                      <td>
                        {readOnly ? <span className="mono">{r.model}</span> : (
                          <input type="text" aria-label="Model" className="mono" list="gateway-models" value={r.model} placeholder="qwen3:8b"
                            onChange={(e) => edit(r.key, { model: e.target.value })} />
                        )}
                      </td>
                      <td>
                        {!r.model.trim() ? <span className="faint">–</span>
                          : target ? <HostChips hosts={target.hosts} />
                          : <span className="chip warn">not on any reachable host</span>}
                      </td>
                      {!readOnly && (
                        <td>
                          <div className="actions">
                            <button className="danger sm" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>Remove</button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <datalist id="gateway-models">
          {(models ?? []).map((m) => <option key={m.id} value={m.id} />)}
        </datalist>
        {/* what a routing rule can name */}
        <datalist id="gateway-targets">
          {(saved ?? []).map((a) => <option key={a.name} value={a.name} />)}
          {(models ?? []).map((m) => <option key={m.id} value={m.id} />)}
        </datalist>
      </div>

      <GatewayRouting />

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Models in the fleet</h3>
        <div className="hint" style={{ marginBottom: 12 }}>
          What apps can ask for, as <span className="mono">/v1/models</span> lists it: every model on a host whose Ollama answers.
          A highlighted host has the model loaded, and gets requests first while it has room.
        </div>
        {models === null ? (
          <div className="empty">{error ? "Couldn't load the models." : "Loading…"}</div>
        ) : models.length === 0 ? (
          <div className="empty">No reachable host has a model.</div>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr><th>Model</th><th>Hosts</th><th>Aliases</th></tr>
              </thead>
              <tbody>
                {models.map((m) => {
                  const named = (saved ?? []).filter((a) => a.model === m.id).map((a) => a.name);
                  return (
                    <tr key={m.id}>
                      <td className="mono">{m.id}</td>
                      <td><HostChips hosts={m.hosts} /></td>
                      <td className="mono">{named.length ? named.join(", ") : <span className="faint">–</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Usage onPick={setKeyShown} />
      <RequestLog only={keyShown} onClear={() => setKeyShown(null)} />
    </>
  );
}

const PAGE = 25;
const REFRESH_MS = 5_000;

const REASONS: Record<GatewayReason, string> = {
  loaded: "model loaded",
  fits: "idle, model fits its free GPU memory",
  "loaded-busy": "model loaded, but busy",
  "not-loaded": "model not loaded",
};

const FEEDBACK: Record<FeedbackOutcome, { text: string; cls: string }> = {
  accepted: { text: "accepted", cls: "ok" },
  rejected: { text: "rejected", cls: "bad" },
  tests_passed: { text: "tests passed", cls: "ok" },
  retried: { text: "retried", cls: "warn" },
};

const result = (r: GatewayRequest) =>
  r.outcome === "cancelled" ? { text: "stopped by the app", cls: "" }
    : r.outcome === "interrupted" ? { text: "cut off", cls: "bad" }
    : { text: String(r.status), cls: r.outcome === "ok" ? "ok" : "bad" };

interface KeyRef {
  id: string;
  name: string;
}

const USAGE_RANGES = { "24h": "Last 24 hours", "7d": "Last 7 days", "30d": "Last 30 days" };

/** Requests and tokens per gateway key. */
function Usage({ onPick }: { onPick: (key: KeyRef) => void }) {
  const [range, setRange] = useState<keyof typeof USAGE_RANGES>("24h");
  const [keys, setKeys] = useState<GatewayUsage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    const load = async () => {
      try {
        const r = await api<{ keys: GatewayUsage[] }>(`/api/gateway/usage?range=${range}`);
        if (stale) return;
        setKeys(r.keys);
        setError(null);
      } catch (e) {
        if (!stale) setError((e as Error).message);
      }
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => {
      stale = true;
      clearInterval(t);
    };
  }, [range]);

  return (
    <div className="card">
      <div className="row" style={{ marginBottom: 12 }}>
        <h3 className="grow" style={{ margin: 0 }}>Usage by key</h3>
        <select aria-label="Usage range" style={{ width: "auto" }} value={range} onChange={(e) => setRange(e.target.value as keyof typeof USAGE_RANGES)}>
          {Object.entries(USAGE_RANGES).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      </div>
      {error && <div className="notice bad">{error}</div>}
      {keys === null ? (
        <div className="empty">{error ? "Couldn't load the usage." : "Loading…"}</div>
      ) : keys.length === 0 ? (
        <div className="empty">No requests in this time.</div>
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Key</th><th className="num">Requests</th><th className="num">Errors</th>
                <th className="num">Prompt tokens</th><th className="num">Answer tokens</th><th>Last request</th><th />
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => {
                const { key_id: id, key_name: name } = k;
                return (
                  <tr key={id ?? ""}>
                    <td>{name === null ? <span className="faint">no key</span> : <b>{name}</b>}{k.revoked && <> <span className="chip">revoked</span></>}</td>
                    <td className="num">{fmtNum(k.requests)}</td>
                    <td className={`num ${k.errors ? "bad-text" : ""}`}>{k.errors ? fmtNum(k.errors) : "–"}</td>
                    <td className="num">{fmtNum(k.prompt_tokens)}</td>
                    <td className="num">{fmtNum(k.completion_tokens)}</td>
                    <td className="mono">{whenText(k.last)}</td>
                    <td><div className="actions">{id && name && <button className="btn sm" onClick={() => onPick({ id, name })}>Show requests</button>}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Where each request went and why, newest first; `only` shows one key's. */
function RequestLog({ only, onClear }: { only: KeyRef | null; onClear: () => void }) {
  const [rows, setRows] = useState<GatewayRequest[] | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const keyId = only?.id;
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    const load = async () => {
      try {
        const r = await api<{ requests: GatewayRequest[]; next: number | null }>(`/api/gateway/requests?limit=${limit}${keyId ? `&key=${encodeURIComponent(keyId)}` : ""}`);
        if (stale) return;
        setRows(r.requests);
        setMore(r.next !== null);
        setError(null);
      } catch (e) {
        if (!stale) setError((e as Error).message);
      }
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => {
      stale = true;
      clearInterval(t);
    };
  }, [limit, keyId]);

  return (
    <div className="card">
      <div className="row">
        <h3 className="grow" style={{ margin: 0 }}>Requests</h3>
        {only && <button className="btn sm" onClick={onClear}>Only {only.name} ✕</button>}
      </div>
      <div className="hint" style={{ marginBottom: 12 }}>
        Which host got each request, and why, with what the app said became of the answer. Prompts and answers aren&apos;t kept.
      </div>
      {error && <div className="notice bad">{error}</div>}
      {rows === null ? (
        <div className="empty">{error ? "Couldn't load the requests." : "Loading…"}</div>
      ) : rows.length === 0 ? (
        <div className="empty">No requests yet.</div>
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr><th>Time</th><th>Key</th><th>Model</th><th>Host</th><th>Result</th><th>Feedback</th><th className="num">Tokens</th><th className="num">First response</th><th className="num">Total</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const res = result(r);
                return (
                  <tr key={r.id}>
                    <td className="mono" title={new Date(r.t * 1000).toLocaleString()}>{whenText(r.t)}</td>
                    <td>{r.key_name ?? <span className="faint">–</span>}</td>
                    <td className="mono" title={r.path}>
                      {r.asked === r.model ? r.model : `${r.asked} → ${r.model}`}
                      {r.request_id && <div className="faint">{r.request_id}</div>}
                    </td>
                    <td>
                      {r.attempts.length === 0 ? <span className="faint">{r.status === 403 ? "this key can't use it" : r.status === 429 ? "over the key's limit" : "no host available"}</span> : r.attempts.map((a, i) => (
                        <div key={i}>
                          {a.name} <span className="faint">{a.group ? `${a.group}, ` : ""}{REASONS[a.reason]}{i === 0 && r.candidates > 1 ? `, 1 of ${r.candidates} hosts` : ""}</span>
                          {a.error && <span className="bad-text"> · {a.error}</span>}
                        </div>
                      ))}
                    </td>
                    <td><span className={`chip ${res.cls}`}>{res.text}</span></td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {r.feedback === null ? <span className="faint">–</span>
                        : <span className={`chip ${FEEDBACK[r.feedback].cls}`} title={`The app said so ${whenText(r.feedback_t!)}`}>{FEEDBACK[r.feedback].text}</span>}
                    </td>
                    <td className="num" title={r.prompt_tokens === null ? undefined : `${fmtNum(r.prompt_tokens)} in the prompt, ${fmtNum(r.completion_tokens ?? 0)} in the answer`}>
                      {r.prompt_tokens === null ? "–" : fmtNum(r.prompt_tokens + (r.completion_tokens ?? 0))}
                    </td>
                    <td className="num">{r.first_ms === null ? "–" : fmtMs(r.first_ms)}</td>
                    <td className="num" style={{ whiteSpace: "nowrap" }}>{fmtMs(r.duration_ms)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {more && limit < 500 && <button className="btn sm" style={{ marginTop: 10 }} onClick={() => setLimit((n) => Math.min(500, n * 2))}>Show more</button>}
    </div>
  );
}

/** The hosts that have a model; the ones with it loaded are highlighted, since they get requests first while they have room. */
function HostChips({ hosts }: { hosts: FleetModel["hosts"] }) {
  return (
    <div className="chips">
      {hosts.map((h) => (
        <span key={h.id} className={`chip ${h.loaded ? "ok" : ""}`} title={h.loaded ? `loaded on ${h.name}` : `installed on ${h.name}`}>
          {h.name}{h.loaded ? " · loaded" : ""}
        </span>
      ))}
    </div>
  );
}
