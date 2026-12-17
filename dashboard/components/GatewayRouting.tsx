"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/format";
import type { GatewayRouting as Routing, HostGroup, RoutingRule } from "@/lib/types";
import { usePaddock } from "./PaddockProvider";

/** Same rule as ALIAS_NAME in lib/gateway.ts. */
const GROUP_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

interface Draft {
  groups: (HostGroup & { key: number })[];
  rules: (RoutingRule & { key: number })[];
}

let nextKey = 0;
const toDraft = (r: Routing): Draft => ({
  groups: r.groups.map((g) => ({ ...g, key: nextKey++ })),
  rules: r.rules.map((x) => ({ ...x, key: nextKey++ })),
});
const fromDraft = (d: Draft): Routing => ({
  groups: d.groups.map(({ name, hosts }) => ({ name: name.trim(), hosts })),
  rules: d.rules.map(({ match, groups, others }) => ({ match: match.trim(), groups, others })),
});

/** Host groups, and the rules that send models and aliases to them. Saved together, since the rules name the groups. */
export function GatewayRouting() {
  const { instances, readOnly, toast } = usePaddock();
  const [saved, setSaved] = useState<Routing | null>(null);
  const [draft, setDraft] = useState<Draft>({ groups: [], rules: [] });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Routing>("/api/gateway/routing")
      .then((r) => {
        setSaved(r);
        setDraft(toDraft(r));
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  const hostName = (id: string) => instances.find((i) => i.id === id)?.name ?? id;
  const dirty = saved !== null && JSON.stringify(saved) !== JSON.stringify(fromDraft(draft));
  const names = draft.groups.map((g) => g.name.trim().toLowerCase());
  const problem = draft.groups.some((g) => !GROUP_NAME.test(g.name.trim())) ? "Give every group a name of letters, digits, dots, dashes and underscores."
    : new Set(names).size !== names.length ? "Two groups have the same name."
    : draft.rules.some((r) => !r.match.trim() || !r.groups.length) ? "Every rule needs a model and at least one group."
    : null;

  const editGroup = (key: number, patch: Partial<HostGroup>) => setDraft((d) => {
    const old = d.groups.find((g) => g.key === key)!;
    return {
      groups: d.groups.map((g) => (g.key === key ? { ...g, ...patch } : g)),
      // a renamed group keeps its rules
      rules: patch.name === undefined ? d.rules : d.rules.map((r) => ({ ...r, groups: r.groups.map((n) => (n === old.name ? patch.name! : n)) })),
    };
  });
  const removeGroup = (key: number) => setDraft((d) => {
    const old = d.groups.find((g) => g.key === key)!;
    return { groups: d.groups.filter((g) => g.key !== key), rules: d.rules.map((r) => ({ ...r, groups: r.groups.filter((n) => n !== old.name) })) };
  });
  const editRule = (key: number, patch: Partial<RoutingRule>) => setDraft((d) => ({ ...d, rules: d.rules.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));

  const save = async () => {
    setBusy(true);
    try {
      const r = await api<Routing>("/api/gateway/routing", { method: "PUT", body: fromDraft(draft) });
      setSaved(r);
      setDraft(toDraft(r));
      toast("Routing saved", "ok");
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  };

  const groupNames = draft.groups.map((g) => g.name).filter((n) => n.trim());

  return (
    <div className="card">
      <div className="row" style={{ marginBottom: 8 }}>
        <h3 className="grow" style={{ margin: 0 }}>Routing</h3>
        {!readOnly && saved && (
          <>
            <button className="btn sm" onClick={() => setDraft((d) => ({ ...d, groups: [...d.groups, { name: "", hosts: [], key: nextKey++ }] }))}>Add group</button>
            <button className="btn sm" disabled={!groupNames.length} title={groupNames.length ? undefined : "Add a group first"}
              onClick={() => setDraft((d) => ({ ...d, rules: [...d.rules, { match: "", groups: [], others: true, key: nextKey++ }] }))}>Add rule</button>
            <button className="btn primary sm" disabled={!dirty || !!problem || busy} onClick={save}>{busy ? "Saving…" : "Save routing"}</button>
          </>
        )}
      </div>
      <div className="hint" style={{ marginBottom: 12 }}>
        Put hosts in groups, then send a model or an alias to the groups you want, in order. The next group is used when no host in the
        ones before it can answer. Models without a rule can go to any host.
      </div>
      {error && <div className="notice bad">{error}</div>}
      {dirty && problem && <div className="hint" style={{ marginBottom: 12 }}>{problem}</div>}
      {saved === null ? (
        <div className="empty">{error ? "Couldn't load the routing." : "Loading…"}</div>
      ) : draft.groups.length === 0 ? (
        <div className="empty">No host groups yet, so every model can go to any host that has it.</div>
      ) : (
        <>
          <div className="tablewrap">
            <table>
              <thead><tr><th>Group</th><th>Hosts</th>{!readOnly && <th />}</tr></thead>
              <tbody>
                {draft.groups.map((g) => (
                  <tr key={g.key}>
                    <td>
                      {readOnly ? <b className="mono">{g.name}</b> : (
                        <input type="text" aria-label="Group name" className="mono" value={g.name} placeholder="gpu-big" maxLength={64}
                          onChange={(e) => editGroup(g.key, { name: e.target.value })} />
                      )}
                    </td>
                    <td>
                      {readOnly ? <div className="chips">{g.hosts.map((id) => <span key={id} className="chip">{hostName(id)}</span>)}</div> : (
                        <div className="row" style={{ flexWrap: "wrap" }}>
                          {[...instances.map((i) => i.id), ...g.hosts.filter((id) => !instances.some((i) => i.id === id))].map((id) => (
                            <label key={id} className="row" style={{ gap: 6 }}>
                              <input type="checkbox" checked={g.hosts.includes(id)}
                                onChange={(e) => editGroup(g.key, { hosts: e.target.checked ? [...g.hosts, id] : g.hosts.filter((x) => x !== id) })} />
                              <span>{hostName(id)}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </td>
                    {!readOnly && <td><div className="actions"><button className="danger sm" onClick={() => removeGroup(g.key)}>Remove</button></div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {draft.rules.length > 0 && (
            <div className="tablewrap" style={{ marginTop: 14 }}>
              <table>
                <thead><tr><th>Model or alias</th><th>Goes to</th><th>Any other host after that</th>{!readOnly && <th />}</tr></thead>
                <tbody>
                  {draft.rules.map((r) => (
                    <tr key={r.key}>
                      <td>
                        {readOnly ? <span className="mono">{r.match}</span> : (
                          <input type="text" aria-label="Model or alias" className="mono" list="gateway-targets" value={r.match} placeholder="qwen3:8b"
                            onChange={(e) => editRule(r.key, { match: e.target.value })} />
                        )}
                      </td>
                      <td>
                        <div className="chips" style={{ alignItems: "center" }}>
                          {r.groups.map((n, i) => (
                            <span key={n} className="chip">
                              {i + 1}. {n}
                              {!readOnly && <button className="ghost sm" aria-label={`Remove ${n} from the rule`} style={{ padding: "0 4px", marginLeft: 4 }}
                                onClick={() => editRule(r.key, { groups: r.groups.filter((x) => x !== n) })}>✕</button>}
                            </span>
                          ))}
                          {!readOnly && groupNames.some((n) => !r.groups.includes(n)) && (
                            <select aria-label="Add a group to the rule" value="" style={{ width: "auto" }}
                              onChange={(e) => editRule(r.key, { groups: [...r.groups, e.target.value] })}>
                              <option value="" disabled>{r.groups.length ? "then…" : "choose a group"}</option>
                              {groupNames.filter((n) => !r.groups.includes(n)).map((n) => <option key={n} value={n}>{n}</option>)}
                            </select>
                          )}
                        </div>
                      </td>
                      <td>
                        {readOnly ? (r.others ? "yes" : "no") : (
                          <input type="checkbox" aria-label="Any other host after that" checked={r.others} onChange={(e) => editRule(r.key, { others: e.target.checked })} />
                        )}
                      </td>
                      {!readOnly && (
                        <td><div className="actions">
                          <button className="danger sm" onClick={() => setDraft((d) => ({ ...d, rules: d.rules.filter((x) => x.key !== r.key) }))}>Remove</button>
                        </div></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
