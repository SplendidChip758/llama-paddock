import { feedback, gatewayHandle } from "@/lib/gateway";

export const dynamic = "force-dynamic";

/** How an earlier answer turned out: `{request_id, outcome}`, from the key that made the request. Not part of OpenAI's API. */
export const POST = gatewayHandle(async (req: Request) => Response.json(await feedback(req)));
