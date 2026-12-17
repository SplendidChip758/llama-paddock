import { catalog, gatewayHandle, modelObject } from "@/lib/gateway";

export const dynamic = "force-dynamic";

/** Every model on a reachable host that the key may use, in OpenAI's list shape. */
export const GET = gatewayHandle(async (req: Request) => Response.json({ object: "list", data: (await catalog(req)).map(modelObject) }));
