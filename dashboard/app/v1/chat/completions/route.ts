import { forward, gatewayHandle } from "@/lib/gateway";

export const dynamic = "force-dynamic";

/** OpenAI-compatible: forwarded to /v1/chat/completions on a host that has the model (lib/gateway.ts). */
export const POST = gatewayHandle(async (req: Request) => forward(req, "chat/completions"));
