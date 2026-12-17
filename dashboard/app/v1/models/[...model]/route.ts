import { gatewayHandle, oneModel } from "@/lib/gateway";

export const dynamic = "force-dynamic";

/** One model, if a reachable host has it. A catch-all, since names such as hf.co/user/model:Q4 have slashes. */
export const GET = gatewayHandle(async (req: Request, ctx: { params: Promise<{ model: string[] }> }) =>
  Response.json(await oneModel(req, (await ctx.params).model.map(decodeURIComponent).join("/"))));
