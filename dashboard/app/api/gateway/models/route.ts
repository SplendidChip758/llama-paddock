import { fleetModels } from "@/lib/gateway";
import { handle, json } from "@/lib/server";

export const dynamic = "force-dynamic";

/** What the gateway can serve: each model on a reachable host, with the hosts that have it. */
export const GET = handle(async () => json({ models: await fleetModels() }));
