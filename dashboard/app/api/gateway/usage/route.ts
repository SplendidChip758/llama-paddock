import type { NextRequest } from "next/server";
import { getCredential } from "@/lib/credentials";
import { gatewayUsage } from "@/lib/db";
import { HttpError, handle, json } from "@/lib/server";
import type { GatewayUsage } from "@/lib/types";

export const dynamic = "force-dynamic";

const RANGES: Record<string, number> = { "24h": 86400, "7d": 7 * 86400, "30d": 30 * 86400 };

/** Requests and tokens per gateway key over ?range= 24h (default), 7d or 30d, from the request log. */
export const GET = handle(async (req: NextRequest) => {
  const range = req.nextUrl.searchParams.get("range") ?? "24h";
  if (!Object.hasOwn(RANGES, range)) throw new HttpError(400, `range must be one of ${Object.keys(RANGES).join(", ")}`);
  const keys: GatewayUsage[] = gatewayUsage(Date.now() / 1000 - RANGES[range]).map((u) => ({ ...u, revoked: u.key_id !== null && !getCredential(u.key_id) }));
  return json({ range, keys });
});
