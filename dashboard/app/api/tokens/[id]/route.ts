import type { NextRequest } from "next/server";
import { requireSession, usernamesById } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { deleteCredential, getCredential, limitsOf, tokenInfo, updateLimits } from "@/lib/credentials";
import { checkLimits, limitsText } from "@/lib/gateway";
import { HttpError, handle, json, readBody } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Revoke a token: your own, or anyone's for an admin. Someone else's answers 404, as if it didn't exist. */
export const DELETE = handle(async (req: NextRequest, ctx: RouteContext<"/api/tokens/[id]">) => {
  const session = requireSession(req);
  const { id } = await ctx.params;
  const cred = getCredential(id);
  if (!cred || (cred.user !== session.id && session.role !== "admin")) throw new HttpError(404, "no such token");
  deleteCredential(id);
  const owner = cred.user === session.id ? "" : `, owned by ${usernamesById().get(cred.user) ?? "a removed user"}`;
  audit(req, { action: "token.revoke", target: cred.name, detail: `${cred.kind} token ${cred.id}${owner}` });
  return json({ ok: true });
});

/** Change what a gateway key is limited to: {models, groups, requests_per_minute, max_concurrent}. What is left out stays; null lifts a limit. Admins only. */
export const PATCH = handle(async (req: NextRequest, ctx: RouteContext<"/api/tokens/[id]">) => {
  const session = requireSession(req);
  const { id } = await ctx.params;
  const cred = getCredential(id);
  if (!cred || (cred.user !== session.id && session.role !== "admin")) throw new HttpError(404, "no such token");
  if (session.role !== "admin") throw new HttpError(403, "only admins can change a gateway key");
  if (cred.kind !== "gateway") throw new HttpError(400, "only a gateway key can have limits");
  const body = await readBody<Record<string, unknown>>(req);
  const before = limitsText(limitsOf(cred));
  const next = updateLimits(id, checkLimits(body, limitsOf(cred)));
  const after = limitsText(limitsOf(next));
  if (after !== before) audit(req, { action: "token.update", target: cred.name, detail: `gateway token ${cred.id}: ${before} → ${after}` });
  return json(tokenInfo(next));
});
