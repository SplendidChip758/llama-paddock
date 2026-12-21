import { expect, test } from "@playwright/test";

// The Gateway page (#23): the base URL for apps, the fleet's models with their hosts, and the aliases
// an admin gives them.
test("an admin names a model with an alias on the Gateway page", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Gateway", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Gateway", level: 1 })).toBeVisible();
  await expect(page.locator(".pagehead .mono")).toHaveText(new URL("/v1", page.url()).toString());

  // the simulator's first host has llama3.2:3b loaded
  const fleet = page.locator(".card").filter({ has: page.getByRole("heading", { name: "Models in the fleet" }) });
  const llama = fleet.getByRole("row").filter({ hasText: "llama3.2:3b" });
  await expect(llama.locator(".chip.ok")).toContainText("loaded");

  await page.getByRole("button", { name: "Add alias" }).click();
  const name = page.getByLabel("Alias name").last();
  await name.fill("bad:name");
  await expect(page.getByText("no colon")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();

  await name.fill("e2e-fast");
  await page.getByLabel("Model").last().fill("llama3.2:3b");
  const row = page.getByRole("row").filter({ has: page.getByLabel("Alias name") }).last();
  await expect(row.locator(".chip.ok")).toContainText("loaded");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Aliases saved")).toBeVisible();
  await expect(llama).toContainText("e2e-fast");
  expect((await (await request.get("/api/gateway/aliases")).json()).aliases)
    .toContainEqual({ name: "e2e-fast", model: "llama3.2:3b" });

  // removed again, so other tests see the fleet without it
  await row.getByRole("button", { name: "Remove" }).click();
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/gateway/aliases") && r.request().method() === "PUT" && r.ok()),
    page.getByRole("button", { name: "Save", exact: true }).click(),
  ]);
  await expect(page.getByText("No aliases yet.")).toBeVisible();
  expect((await (await request.get("/api/gateway/aliases")).json()).aliases).toEqual([]);
});

test("the Gateway page lists a request with the host it went to", async ({ page, request }) => {
  const made = await request.post("/api/tokens", { data: { name: "e2e-gateway-log", kind: "gateway", scopes: ["gateway:invoke"] } });
  expect(made.status()).toBe(201);
  const { id, token } = await made.json();
  try {
    await page.goto("/gateway");
    const r = await fetch(new URL("/v1/chat/completions", page.url()), {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "llama3.2:3b", messages: [{ role: "user", content: "hello" }] }),
    });
    expect(r.status).toBe(200);
    await r.text();
    const log = page.locator(".card").filter({ has: page.getByRole("heading", { name: "Requests" }) });
    const row = log.getByRole("row").filter({ hasText: "llama3.2:3b" }).first();
    await expect(row).toContainText("model loaded");
    await expect(row.locator(".chip.ok")).toHaveText("200");
    await expect(row).toContainText("e2e-gateway-log");

    // what the app says became of the answer shows up next to it (#163)
    const requestId = r.headers.get("x-request-id");
    await expect(row).toContainText(requestId);
    const sent = await fetch(new URL("/v1/feedback", page.url()), {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ request_id: requestId, outcome: "tests_passed" }),
    });
    expect(sent.status).toBe(200);
    await expect(row).toContainText("tests passed");

    // and the key's usage, which leads to its requests
    const usage = page.locator(".card").filter({ has: page.getByRole("heading", { name: "Usage by key" }) });
    await usage.getByRole("row").filter({ hasText: "e2e-gateway-log" }).getByRole("button", { name: "Show requests" }).click();
    await expect(log.getByRole("button", { name: /Only e2e-gateway-log/ })).toBeVisible();
    await expect(log.getByRole("row")).toHaveCount(2);
  } finally {
    await request.delete(`/api/tokens/${id}`);
  }
});

test("an admin groups hosts, routes a model to the group, and limits a key to it", async ({ page, request }) => {
  await page.goto("/gateway");
  await expect(page.getByText("No host groups yet")).toBeVisible();
  await page.getByRole("button", { name: "Add group" }).click();
  await page.getByLabel("Group name").fill("gpu-big");
  await page.getByRole("checkbox", { name: "sim-2" }).check();
  await page.getByRole("button", { name: "Add rule" }).click();
  await page.getByRole("combobox", { name: "Model or alias" }).fill("llama3.2:3b");
  await expect(page.getByRole("button", { name: "Save routing" })).toBeDisabled();
  await page.getByLabel("Add a group to the rule").selectOption("gpu-big");
  // a renamed group keeps its rule
  await page.getByLabel("Group name").fill("gpu-large");
  await page.getByRole("button", { name: "Save routing" }).click();
  await expect(page.getByText("Routing saved")).toBeVisible();
  expect(await (await request.get("/api/gateway/routing")).json())
    .toEqual({ groups: [{ name: "gpu-large", hosts: ["sim-2"] }], rules: [{ match: "llama3.2:3b", groups: ["gpu-large"], others: true }] });

  const key = await (await request.post("/api/tokens", { data: { name: "e2e-routed", kind: "gateway" } })).json();
  await page.goto("/tokens");
  const row = page.getByRole("row").filter({ hasText: "e2e-routed" });
  await row.getByRole("button", { name: "Limits" }).click();
  await page.getByLabel("Hosts").selectOption({ label: "Only these host groups" });
  await page.getByRole("checkbox", { name: "gpu-large" }).check();
  await page.getByLabel("Requests a minute").fill("30");
  await page.getByRole("button", { name: "Save limits" }).click();
  await expect(row).toContainText("Hosts in gpu-large");
  await expect(row).toContainText("30 requests a minute");

  expect((await request.delete(`/api/tokens/${key.id}`)).ok()).toBe(true);
  expect((await request.put("/api/gateway/routing", { data: { groups: [], rules: [] } })).ok()).toBe(true);
});
