import { catalog, gatewayHandle, modelObject } from "@/lib/gateway";

export const dynamic = "force-dynamic";

/** Every model installed on a reachable host, in OpenAI's list shape. */
export const GET = gatewayHandle(async () => Response.json({ object: "list", data: (await catalog()).map(modelObject) }));
