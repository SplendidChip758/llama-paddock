import { aliases, saveAliases } from "@/lib/gateway";
import { handle, json, readBody } from "@/lib/server";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/** The gateway's aliases, such as `fast` → `qwen3:8b` (#23). */
export const GET = handle(async () => json({ aliases: aliases() }));

/** {aliases: [{name, model}]} replaces them all. Admins only, like every write (proxy.ts). */
export const PUT = handle(async (req: Request) => {
  const body = await readBody<{ aliases?: unknown }>(req);
  const before = new Map(aliases().map((a) => [a.name, a.model]));
  const list = saveAliases(body.aliases);
  const after = new Map(list.map((a) => [a.name, a.model]));
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((n) => before.get(n) !== after.get(n))
    .map((n) => `${n}: ${before.get(n) ?? "none"} → ${after.get(n) ?? "removed"}`);
  if (changed.length) audit(req, { action: "gateway.aliases", detail: changed.join("; ") });
  return json({ aliases: list });
});
