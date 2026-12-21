import { randomBytes } from "node:crypto";

// Shared by proxy.ts, which refuses some gateway requests itself, and lib/gateway.ts (#163).

/** The header OpenAI uses, so its client libraries show the ID as `_request_id` and in their errors. */
export const REQUEST_ID_HEADER = "x-request-id";

export const newRequestId = () => `req_${randomBytes(12).toString("hex")}`;
