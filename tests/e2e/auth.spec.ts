import { test, expect, type Page } from "@playwright/test";

function unique(prefix: string) {
  const key = crypto.randomUUID().slice(0, 8);
  return { email: `${prefix}-${key}@example.test`, slug: `${prefix}-${key}` };
}

const PASSWORD = "correct-horse-battery-staple";

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}
async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/organizations$/);
}
async function openOrganization(page: Page, organizationName: string) {
  await page.getByRole("heading", { name: organizationName, exact: true }).locator("..").getByRole("button", { name: "Open" }).click();
  await expect(page.getByRole("heading", { name: "Your operation" })).toBeVisible();
}

test("signed-out visitors are redirected to /login for every operational route, with no unauthenticated DEMO fallback", async ({ page }) => {
  for (const path of ["/", "/tasks", "/farms/00000000-0000-0000-0000-000000000000", "/zones/00000000-0000-0000-0000-000000000000", "/pens/00000000-0000-0000-0000-000000000000"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("owner signs up, builds a hierarchy in their own organization, and records evidence", async ({ page }) => {
  const owner = unique("owner");
  await page.goto("/signup");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Organization name").fill("Owner Farms");
  await page.getByLabel("Organization slug").fill(owner.slug);
  await page.getByRole("button", { name: "Create organization" }).click();

  await expect(page.getByRole("heading", { name: "Your operation" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Owner Farm");
  await page.getByLabel("Code", { exact: true }).fill("OWNFARM");
  await page.getByRole("button", { name: "Save farm", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Owner Farm" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Owner Zone");
  await page.getByLabel("Code", { exact: true }).fill("OWNZONE");
  await page.getByRole("button", { name: "Save zone", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Owner Zone" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Owner Pen");
  await page.getByLabel("Code", { exact: true }).fill("OWNPEN");
  await page.getByLabel("Species", { exact: true }).fill("Chicken");
  await page.getByRole("button", { name: "Save area", exact: true }).click();
  await expect(page.getByTestId("expected")).toHaveText("0");

  await page.getByLabel("Event type").selectOption("opening_balance");
  await page.getByLabel("Signed quantity").fill("40");
  await page.getByRole("button", { name: "Save population event", exact: true }).click();
  await expect(page.getByTestId("expected")).toHaveText("40");

  await signOut(page);
});

test("a suspended member loses access, and cross-tenant access is denied end to end", async ({ page }) => {
  const owner = unique("owner2");
  const worker = unique("worker");
  const orgName = "Second Owner Farms";

  // Owner signs up and creates a pen to hand off.
  await page.goto("/signup");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Organization name").fill(orgName);
  await page.getByLabel("Organization slug").fill(owner.slug);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { name: "Your operation" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Farm"); await page.getByLabel("Code", { exact: true }).fill("F1"); await page.getByRole("button", { name: "Save farm", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Farm", exact: true })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Zone"); await page.getByLabel("Code", { exact: true }).fill("Z1"); await page.getByRole("button", { name: "Save zone", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Zone", exact: true })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Pen"); await page.getByLabel("Code", { exact: true }).fill("P1"); await page.getByLabel("Species", { exact: true }).fill("Chicken"); await page.getByRole("button", { name: "Save area", exact: true }).click();
  await expect(page.getByTestId("expected")).toHaveText("0");
  const penUrl = page.url();
  await signOut(page);

  // Worker signs up for their own, unrelated organization first (an account is required to be invited).
  await page.goto("/signup");
  await page.getByLabel("Email").fill(worker.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Organization name").fill("Worker's Own Org");
  await page.getByLabel("Organization slug").fill(worker.slug);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { name: "Your operation" })).toBeVisible();
  // Before any invite, the worker cannot open the owner's pen by guessing its URL.
  await page.goto(penUrl);
  await expect(page.getByRole("heading", { name: "Location not found" })).toBeVisible();
  await signOut(page);

  // Owner signs back in (login always lands on the organization picker; select it explicitly)
  // and invites the worker as a field worker.
  await login(page, owner.email);
  await openOrganization(page, orgName);
  await page.goto("/organizations/members");
  await page.getByLabel("Email", { exact: true }).fill(worker.email);
  await page.getByLabel("Role").selectOption("field_worker");
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(page.getByRole("cell", { name: worker.email, exact: true })).toBeVisible();
  await signOut(page);

  // Worker logs in, switches into the owner's organization, and can now record evidence there.
  await login(page, worker.email);
  await openOrganization(page, orgName);
  await page.goto(penUrl);
  await expect(page.getByRole("heading", { name: "Pen", exact: true })).toBeVisible();
  await page.getByLabel("Event type").selectOption("opening_balance");
  await page.getByLabel("Signed quantity").fill("15");
  await page.getByRole("button", { name: "Save population event", exact: true }).click();
  await expect(page.getByTestId("expected")).toHaveText("15");
  await signOut(page);

  // Owner revokes the worker's access.
  await login(page, owner.email);
  await openOrganization(page, orgName);
  await page.goto("/organizations/members");
  const workerRow = page.getByRole("row").filter({ hasText: worker.email });
  await workerRow.getByRole("combobox").nth(1).selectOption("revoked");
  await workerRow.getByRole("button", { name: "Save" }).click();
  await expect(workerRow.locator("td").nth(2)).toHaveText("revoked");
  await signOut(page);

  // The revoked worker can no longer open that organization at all.
  await login(page, worker.email);
  await expect(page.getByText(orgName)).toBeVisible();
  await expect(page.getByText("Not available")).toBeVisible();
});
