import { routing, saveRouting } from "@/lib/gateway";
import { handle, json, readBody } from "@/lib/server";
import { audit } from "@/lib/audit";
import type { GatewayRouting } from "@/lib/types";

export const dynamic = "force-dynamic";

/** The gateway's host groups, and the rules that send models to them (#25). */
export const GET = handle(async () => json(routing()));

/** One line per group and rule, to say what changed. */
const lines = (r: GatewayRouting) => new Map([
  ...r.groups.map((g): [string, string] => [`group ${g.name}`, g.hosts.join(", ") || "no hosts"]),
  ...r.rules.map((x): [string, string] => [`rule for ${x.match}`, [...x.groups, ...(x.others ? ["any other host"] : [])].join(", then ")]),
]);

/** {groups: [{name, hosts}], rules: [{match, groups, others}]} replaces them all. Admins only, like every write (proxy.ts). */
export const PUT = handle(async (req: Request) => {
  const body = await readBody<{ groups?: unknown; rules?: unknown }>(req);
  const before = lines(routing());
  const saved = saveRouting(body);
  const after = lines(saved);
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((k) => before.get(k) !== after.get(k))
    .map((k) => `${k}: ${before.get(k) ?? "none"} → ${after.get(k) ?? "removed"}`);
  if (changed.length) audit(req, { action: "gateway.routing", detail: changed.join("; ") });
  return json(saved);
});
