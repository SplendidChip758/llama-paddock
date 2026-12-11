import { expect, test } from "@playwright/test";

// A gateway key (#22) is made on the Tokens page like an API token. It's shown once, with the base URL
// apps need, and it works on /v1 and nowhere else.
test("an admin creates a gateway key that apps can use on /v1", async ({ page, request }) => {
  await page.goto("/tokens");
  await expect(page.getByRole("heading", { name: "API tokens" })).toBeVisible();

  await page.getByRole("button", { name: "New token" }).click();
  await page.getByLabel("Name").fill("e2e-gateway-app");
  await page.getByLabel("Access").selectOption({ label: "Gateway (/v1)" });
  await expect(page.getByText(/OpenAI-compatible gateway at \/v1/)).toBeVisible();
  await page.getByRole("button", { name: "Create token" }).click();

  const fresh = page.locator(".notice.ok");
  await expect(fresh).toContainText("e2e-gateway-app");
  const baseUrl = new URL("/v1", page.url()).toString();
  await expect(fresh).toContainText(`set the OpenAI base URL to ${baseUrl}`);
  const token = (await fresh.locator(".mono").first().textContent()).trim();
  expect(token).toMatch(/^paddock_[0-9a-f]{16}_/);

  const row = page.getByRole("row").filter({ hasText: "e2e-gateway-app" });
  await expect(row.getByText("gateway (/v1)")).toBeVisible();

  // the key works on the gateway, and only there
  const models = await request.get("/v1/models", { headers: { Authorization: `Bearer ${token}` } });
  expect(models.status()).toBe(200);
  expect((await models.json()).object).toBe("list");
  const api = await request.get("/api/instances", { headers: { Authorization: `Bearer ${token}` } });
  expect(api.status()).toBe(403);

  // revoked, it stops working at once
  page.once("dialog", (d) => d.accept());
  await row.getByRole("button", { name: "Revoke" }).click();
  await expect(row).toHaveCount(0);
  expect((await request.get("/v1/models", { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(401);
});
