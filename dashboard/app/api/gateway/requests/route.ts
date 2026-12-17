import type { NextRequest } from "next/server";
import { listGatewayRequests } from "@/lib/db";
import { HttpError, handle, json } from "@/lib/server";

export const dynamic = "force-dynamic";

/** The gateway's request log, newest first: ?key=<key id> for one key's, ?before=<id> for the next page, limit 1–500 (default 50). */
export const GET = handle(async (req: NextRequest) => {
  const q = req.nextUrl.searchParams;
  const limit = Number(q.get("limit") ?? 50);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new HttpError(400, "limit must be from 1 to 500");
  const before = q.get("before");
  if (before !== null && !/^\d{1,15}$/.test(before)) throw new HttpError(400, "before must be a request id");
  const requests = listGatewayRequests(limit, before ? Number(before) : undefined, q.get("key") || undefined);
  // the id to pass as ?before= for older requests, or null at the end
  return json({ requests, next: requests.length === limit ? requests[requests.length - 1].id : null });
});
