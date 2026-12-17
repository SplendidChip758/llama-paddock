"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ago, api, untilText, copyText } from "@/lib/format";
import type { Alias, FleetModel, GatewayRouting, KeyLimits } from "@/lib/types";
import { usePaddock } from "./PaddockProvider";
import { Drawer } from "./ui";

interface Token {
  id: string;
  kind: "api" | "display" | "gateway";
  name: string;
  scopes: string[];
  created: string;
  expires: string | null;
  last_used: string | null;
  expired: boolean;
  /** gateway keys only, as the limits below */
  models?: string[] | null;
  groups?: string[] | null;
  requests_per_minute?: number | null;
  max_concurrent?: number | null;
  /** only when an admin lists everyone's */
  user?: string | null;
}

type Access = "read" | "write" | "gateway";

const ACCESS_KIND: Record<Access, Token["kind"]> = { read: "api", write: "api", gateway: "gateway" };
const ACCESS_SCOPES: Record<Access, string[]> = { read: ["api:read"], write: ["api:read", "api:write"], gateway: ["gateway:invoke"] };
const ACCESS_HELP: Record<Access, string> = {
  read: "Reads the fleet, history, alerts and logs. Changes nothing.",
  write: "Everything an admin can do through the API, such as restarting Ollama or pulling models, except managing users and tokens.",
  gateway: "For apps that call the OpenAI-compatible gateway at /v1: chat, completions, embeddings and the model list. It can't use the dashboard's API.",
};

const accessLabel = (t: Token) =>
  t.kind === "gateway" ? "gateway (/v1)" : t.kind !== "api" ? t.kind : t.scopes.includes("api:write") ? "read and write" : "read only";

const NO_LIMITS: KeyLimits = { models: null, groups: null, requests_per_minute: null, max_concurrent: null };

/** What a gateway key is limited to, one line each. */
const limitLines = (t: Token): string[] => [
  ...(t.models ? [`Models: ${t.models.join(", ")}`] : []),
  ...(t.groups ? [`Hosts in ${t.groups.join(", ")}`] : []),
  ...(t.requests_per_minute ? [`${t.requests_per_minute} request${t.requests_per_minute === 1 ? "" : "s"} a minute`] : []),
  ...(t.max_concurrent ? [`${t.max_concurrent} request${t.max_concurrent === 1 ? "" : "s"} at once`] : []),
];

/** Where apps send gateway requests: OpenAI client libraries call this their base URL. */
const gatewayUrl = () => `${window.location.origin}/v1`;

export function TokensView() {
  const { me, toast } = usePaddock();
  const [tokens, setTokens] = useState<Token[] | null>(null);
  const [all, setAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Token | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // shown once, right after it is created
  const [fresh, setFresh] = useState<{ name: string; token: string; gateway: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      setTokens((await api<{ tokens: Token[] }>(all ? "/api/tokens?all=1" : "/api/tokens")).tokens);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [all]);

  useEffect(() => {
    if (me?.auth) load();
  }, [me?.auth, load]);

  const revoke = async (t: Token) => {
    const whose = t.user && t.user.toLowerCase() !== me?.username?.toLowerCase() ? ` (${t.user}'s)` : "";
    if (!confirm(`Revoke "${t.name}"${whose}? Anything using it stops working at once.`)) return;
    setBusy(t.id);
    try {
      await api(`/api/tokens/${encodeURIComponent(t.id)}`, { method: "DELETE" });
      toast(`Revoked ${t.name}`, "ok");
      await load();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(null);
    }
  };

  const copy = async (text: string) => {
    if (await copyText(text)) toast("Copied", "ok");
    else toast("Couldn't copy: select the token and copy it", "bad");
  };

  if (!me) return <div className="empty">Loading…</div>;
  if (!me.auth) {
    return (
      <>
        <div className="pagehead"><h1>API tokens</h1></div>
        <div className="notice">
          The dashboard&apos;s login is off (<code>PADDOCK_AUTH=off</code>), so there are no tokens: whatever your auth proxy
          lets through can call the API. Turn the login on to give scripts their own revocable tokens.
        </div>
      </>
    );
  }

  const admin = me.role === "admin";

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>API tokens</h1>
          <div className="sub">
            For scripts, Home Assistant and cron jobs, and gateway keys for apps that use <code>/v1</code>: send{" "}
            <code>Authorization: Bearer &lt;token&gt;</code>.
            A token can never do more than your account.
          </div>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>New token</button>
      </div>

      {fresh && (
        <div className="notice ok">
          <div className="row">
            <span className="grow">
              Token <b>{fresh.name}</b>:{" "}
              <span className="mono" style={{ userSelect: "all", wordBreak: "break-all" }}>{fresh.token}</span>
              <div className="hint">Copy it now and keep it somewhere safe. It isn&apos;t shown again.</div>
              {fresh.gateway && (
                <div className="hint">
                  In the app, set the OpenAI base URL to <span className="mono">{gatewayUrl()}</span> and use this token as the API key.
                </div>
              )}
            </span>
            <button className="btn sm" onClick={() => copy(fresh.token)}>Copy</button>
            <button className="ghost sm" onClick={() => setFresh(null)} aria-label="Hide the new token">✕</button>
          </div>
        </div>
      )}
      {error && <div className="notice bad">{error}</div>}

      {admin && (
        <label className="row" style={{ marginBottom: 12, gap: 8 }}>
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          <span>Show every user&apos;s tokens</span>
        </label>
      )}

      <div className="card">
        {tokens === null ? (
          <div className="empty">{error ? "Couldn't load the tokens." : "Loading tokens…"}</div>
        ) : tokens.length === 0 ? (
          <div className="empty">No tokens yet.</div>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  {all && <th>User</th>}
                  <th>Access</th>
                  <th>Created</th>
                  <th>Last used</th>
                  <th>Expires</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => (
                  <tr key={t.id}>
                    <td><b>{t.name}</b> <span className="faint mono" title="Token id">{t.id.slice(0, 8)}</span></td>
                    {all && <td>{t.user ?? "–"}</td>}
                    <td><span className="chip" title={t.scopes.join(", ")}>{accessLabel(t)}</span>{limitLines(t).map((l) => <div key={l} className="hint">{l}</div>)}</td>
                    <td>{ago(t.created)}</td>
                    <td>{t.last_used ? ago(t.last_used) : <span className="faint">never</span>}</td>
                    <td>
                      {t.expired
                        ? <span className="chip bad">expired</span>
                        : t.expires ? untilText(t.expires) : <span className="faint">never</span>}
                    </td>
                    <td>
                      <div className="actions">
                        {admin && t.kind === "gateway" && <button className="btn sm" onClick={() => setEditing(t)}>Limits</button>}
                        <button className="danger sm" disabled={busy === t.id} onClick={() => revoke(t)}>Revoke</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <EditLimits
          token={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast("Limits saved", "ok");
            load();
          }}
        />
      )}
      {adding && (
        <NewToken
          admin={admin}
          onClose={() => setAdding(false)}
          onCreated={(name, token, gateway) => {
            setAdding(false);
            setFresh({ name, token, gateway });
            load();
          }}
        />
      )}
    </>
  );
}

function NewToken({ admin, onClose, onCreated }: { admin: boolean; onClose: () => void; onCreated: (name: string, token: string, gateway: boolean) => void }) {
  const [name, setName] = useState("");
  const [access, setAccess] = useState<Access>("read");
  const [days, setDays] = useState("90");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [limits, setLimits] = useState<KeyLimits>(NO_LIMITS);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ name: string; token: string }>("/api/tokens", {
        method: "POST",
        body: { name: name.trim(), kind: ACCESS_KIND[access], scopes: ACCESS_SCOPES[access], expires_days: days ? Number(days) : null, ...(access === "gateway" ? limits : {}) },
      });
      onCreated(r.name, r.token, access === "gateway");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Drawer open onClose={onClose}>
      <form onSubmit={submit} autoComplete="off">
        <div className="drawer-head">
          <h3>New API token</h3>
          <button type="button" className="ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {error && <div className="notice bad">{error}</div>}
        <label className="field">
          <span>Name</span>
          <input type="text" autoFocus required maxLength={64} value={name} placeholder={access === "gateway" ? "open-webui" : "home-assistant"} onChange={(e) => setName(e.target.value)} />
          <div className="hint">What uses it, so you know what breaks if you revoke it.</div>
        </label>
        <label className="field">
          <span>Access</span>
          <select value={access} onChange={(e) => setAccess(e.target.value as Access)}>
            <option value="read">Read only</option>
            {admin && <option value="write">Read and write</option>}
            {admin && <option value="gateway">Gateway (/v1)</option>}
          </select>
          <div className="hint">{ACCESS_HELP[access]}</div>
        </label>
        {access === "gateway" && <LimitFields value={limits} onChange={setLimits} />}
        <label className="field">
          <span>Expires</span>
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="30">in 30 days</option>
            <option value="90">in 90 days</option>
            <option value="365">in a year</option>
            <option value="">never</option>
          </select>
        </label>
        <div className="hint">
          The token is shown once. If your role changes, the token loses whatever the new role can&apos;t do, for good.
          It is removed with your account.
        </div>
        <div className="row" style={{ marginTop: 20 }}>
          <span className="grow" />
          <button type="submit" className="btn primary" disabled={busy || !name.trim() || (access === "gateway" && incomplete(limits))}>{busy ? "Creating…" : "Create token"}</button>
        </div>
      </form>
    </Drawer>
  );
}

/** A list was asked for, but nothing is picked yet. */
const incomplete = (l: KeyLimits) => l.models?.length === 0 || l.groups?.length === 0;

function EditLimits({ token, onClose, onSaved }: { token: Token; onClose: () => void; onSaved: () => void }) {
  const [limits, setLimits] = useState<KeyLimits>({
    models: token.models ?? null, groups: token.groups ?? null,
    requests_per_minute: token.requests_per_minute ?? null, max_concurrent: token.max_concurrent ?? null,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/api/tokens/${encodeURIComponent(token.id)}`, { method: "PATCH", body: limits });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Drawer open onClose={onClose}>
      <form onSubmit={submit} autoComplete="off">
        <div className="drawer-head">
          <h3>Limits of {token.name}</h3>
          <button type="button" className="ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {error && <div className="notice bad">{error}</div>}
        <LimitFields value={limits} onChange={setLimits} />
        <div className="hint">They apply from the key&apos;s next request. The key itself stays the same.</div>
        <div className="row" style={{ marginTop: 20 }}>
          <span className="grow" />
          <button type="submit" className="btn primary" disabled={busy || incomplete(limits)}>{busy ? "Saving…" : "Save limits"}</button>
        </div>
      </form>
    </Drawer>
  );
}

/** What a gateway key may use, and how much. */
function LimitFields({ value, onChange }: { value: KeyLimits; onChange: (v: KeyLimits) => void }) {
  const [models, setModels] = useState<string[] | null>(null);
  const [groups, setGroups] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api<{ aliases: Alias[] }>("/api/gateway/aliases"), api<{ models: FleetModel[] }>("/api/gateway/models"), api<GatewayRouting>("/api/gateway/routing"),
    ]).then(([a, m, r]) => {
      setModels([...a.aliases.map((x) => x.name), ...m.models.map((x) => x.id)]);
      setGroups(r.groups.map((g) => g.name));
    }).catch((e) => setError((e as Error).message));
  }, []);

  const number = (field: "requests_per_minute" | "max_concurrent", label: string, max: number) => (
    <label className="field">
      <span>{label}</span>
      <input type="number" min={1} max={max} step={1} value={value[field] ?? ""} placeholder="no limit"
        onChange={(e) => onChange({ ...value, [field]: e.target.value ? Number(e.target.value) : null })} />
    </label>
  );

  return (
    <>
      {error && <div className="notice bad">{error}</div>}
      <Pick label="Models" all="Every model" hint="An alias keeps working when you change the model behind it."
        choices={models} value={value.models} onChange={(v) => onChange({ ...value, models: v })} />
      <Pick label="Hosts" all="Every host" hint="Host groups, from the Gateway page." none="No host groups yet: add them on the Gateway page."
        some="Only these host groups" choices={groups} value={value.groups} onChange={(v) => onChange({ ...value, groups: v })} />
      {number("requests_per_minute", "Requests a minute", 10_000)}
      {number("max_concurrent", "Requests at once", 1000)}
    </>
  );
}

/** Everything, or a picked list. */
function Pick({ label, all, some = "Only the ones I pick", hint, none = "No reachable host has a model.", choices, value, onChange }: {
  label: string; all: string; some?: string; hint: string; none?: string; choices: string[] | null; value: string[] | null; onChange: (v: string[] | null) => void;
}) {
  // picked earlier but gone or unreachable now: still listed, so it can be seen and unticked
  const shown = choices && [...choices, ...(value ?? []).filter((v) => !choices.includes(v))];
  return (
    <>
      <label className="field">
        <span>{label}</span>
        <select value={value ? "some" : "all"} onChange={(e) => onChange(e.target.value === "all" ? null : [])}>
          <option value="all">{all}</option>
          <option value="some">{some}</option>
        </select>
      </label>
      {value && (
        <fieldset className="field" style={{ border: 0, padding: 0, margin: "0 0 14px" }}>
          <legend className="hint">{hint}</legend>
          {shown === null ? <div className="hint">Loading…</div>
            : shown.length === 0 ? <div className="hint">{none}</div>
            : shown.map((m) => (
              <label key={m} className="row" style={{ gap: 8 }}>
                <input type="checkbox" checked={value.includes(m)} onChange={(e) => onChange(e.target.checked ? [...value, m] : value.filter((x) => x !== m))} />
                <span className="mono">{m}</span>
              </label>
            ))}
        </fieldset>
      )}
    </>
  );
}
