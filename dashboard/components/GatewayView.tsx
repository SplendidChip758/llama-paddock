"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, copyText } from "@/lib/format";
import type { Alias, FleetModel } from "@/lib/types";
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
            Each request goes to a host that has the model.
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
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Models in the fleet</h3>
        <div className="hint" style={{ marginBottom: 12 }}>
          What apps can ask for, as <span className="mono">/v1/models</span> lists it: every model on a host whose Ollama answers.
          A highlighted host has the model loaded, and gets the request first.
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
    </>
  );
}

/** The hosts that have a model; the ones with it loaded are highlighted, since they get requests first. */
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
