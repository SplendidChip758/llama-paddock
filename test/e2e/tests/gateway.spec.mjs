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
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();

  await name.fill("e2e-fast");
  await page.getByLabel("Model").last().fill("llama3.2:3b");
  const row = page.getByRole("row").filter({ has: page.getByLabel("Alias name") }).last();
  await expect(row.locator(".chip.ok")).toContainText("loaded");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Aliases saved")).toBeVisible();
  await expect(llama).toContainText("e2e-fast");
  expect((await (await request.get("/api/gateway/aliases")).json()).aliases)
    .toContainEqual({ name: "e2e-fast", model: "llama3.2:3b" });

  // removed again, so other tests see the fleet without it
  await row.getByRole("button", { name: "Remove" }).click();
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/gateway/aliases") && r.request().method() === "PUT" && r.ok()),
    page.getByRole("button", { name: "Save" }).click(),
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

    // and the key's usage, which leads to its requests
    const usage = page.locator(".card").filter({ has: page.getByRole("heading", { name: "Usage by key" }) });
    await usage.getByRole("row").filter({ hasText: "e2e-gateway-log" }).getByRole("button", { name: "Show requests" }).click();
    await expect(log.getByRole("button", { name: /Only e2e-gateway-log/ })).toBeVisible();
    await expect(log.getByRole("row")).toHaveCount(2);
  } finally {
    await request.delete(`/api/tokens/${id}`);
  }
});
