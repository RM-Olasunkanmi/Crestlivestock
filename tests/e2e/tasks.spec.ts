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
async function signUpFresh(page: Page, account: { email: string; slug: string }, orgName: string) {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Organization name").fill(orgName);
  await page.getByLabel("Organization slug").fill(account.slug);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { name: "Your operation" })).toBeVisible();
}
async function fitsViewport(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const input of await page.locator("input:not([type=hidden]),select,textarea,button,a.card,a.button-link").all()) {
    const box = await input.boundingBox();
    if (box) { expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual((page.viewportSize()?.width ?? 0) + 1); }
  }
}

test("manager assigns field work, worker completes it with an observation, and both see the durable result", async ({ page }) => {
  const manager = unique("mgr");
  const worker = unique("worker");
  const orgName = "Task Farms";
  const key = crypto.randomUUID().slice(0, 6).toUpperCase();

  // The worker must already have an account before an owner/manager can add them.
  await signUpFresh(page, worker, "Worker's Own Org");
  await signOut(page);

  // Manager (organization owner) signs up and builds a hierarchy to attach the task to.
  await signUpFresh(page, manager, orgName);
  await page.getByLabel("Name", { exact: true }).fill(`Farm ${key}`);
  await page.getByLabel("Code", { exact: true }).fill(`F-${key}`);
  await page.getByRole("button", { name: "Save farm", exact: true }).click();
  await expect(page.getByRole("heading", { name: `Farm ${key}`, exact: true })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(`Zone ${key}`);
  await page.getByLabel("Code", { exact: true }).fill(`Z-${key}`);
  await page.getByRole("button", { name: "Save zone", exact: true }).click();
  await expect(page.getByRole("heading", { name: `Zone ${key}`, exact: true })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(`Pen ${key}`);
  await page.getByLabel("Code", { exact: true }).fill(`P-${key}`);
  await page.getByLabel("Species", { exact: true }).fill("Chicken");
  await page.getByRole("button", { name: "Save area", exact: true }).click();
  await expect(page.getByTestId("expected")).toHaveText("0");
  const penUrl = page.url().split("?")[0];

  // Poultry pens use species-aware "house" terminology for the local layout heading and save
  // button, driven by the species profile (see docs/POST_AUDIT_PUSH_HANDOFF.md item 3).
  await page.goto(`${penUrl}/location`);
  await page.getByLabel("Length (m)", { exact: true }).fill("15");
  await page.getByLabel("Width (m)", { exact: true }).fill("10");
  await page.getByLabel("Grid interval (m)").fill("1");
  await page.getByLabel("Origin landmark").fill("Feed store door");
  await page.getByRole("button", { name: "Save house layout" }).click();
  await expect(page.getByRole("heading", { name: "Local house layout" })).toBeVisible();

  // Invite the worker into this organization.
  await page.goto("/organizations/members");
  await page.getByLabel("Email", { exact: true }).fill(worker.email);
  await page.getByLabel("Role").selectOption("field_worker");
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(page.getByRole("cell", { name: worker.email, exact: true })).toBeVisible();

  // Create a task, assigned to the worker, scoped to the pen just created.
  await page.goto("/tasks/new");
  await fitsViewport(page);
  await page.getByLabel("Farm").selectOption({ label: `Farm ${key}` });
  await page.getByLabel("Zone (optional)").selectOption({ label: `Zone ${key}` });
  await page.getByLabel("Location (optional)").selectOption({ label: `Pen ${key}` });
  await page.getByLabel("Title").fill("Check ventilation fans");
  await page.getByLabel("Instructions").fill("Fans should all be spinning; note any that are not.");
  await page.getByLabel("Task type").selectOption("maintenance");
  await page.getByLabel("Priority").selectOption("high");
  await page.getByLabel("Assign to (optional)").selectOption({ label: worker.email });
  await page.getByRole("button", { name: "Create task" }).click();
  await expect(page.getByRole("heading", { name: "Check ventilation fans" })).toBeVisible();
  const taskUrl = page.url().split("?")[0];
  await expect(page.locator(".badge.status-assigned")).toBeVisible();
  await signOut(page);

  // Worker signs in, switches into the manager's organization, and sees the assigned task.
  await login(page, worker.email);
  await openOrganization(page, orgName);
  await page.goto("/tasks");
  await fitsViewport(page);
  await expect(page.getByRole("heading", { name: "My tasks" })).toBeVisible();
  await expect(page.getByText("Check ventilation fans")).toBeVisible();
  await page.getByText("Check ventilation fans").click();
  await expect(page).toHaveURL(taskUrl);
  await fitsViewport(page);

  await page.getByRole("button", { name: "Start task" }).click();
  await expect(page.locator(".badge.status-in_progress")).toBeVisible();

  await page.getByLabel("Category").selectOption("equipment");
  await page.getByLabel("Severity (optional)").selectOption("concern");
  await page.getByLabel("What did you observe?").fill("Fan 3 is not spinning; the others are fine.");
  await page.getByRole("button", { name: "Add observation" }).click();
  await expect(page.getByText("Fan 3 is not spinning; the others are fine.")).toBeVisible();

  await page.getByRole("button", { name: "Complete task" }).click();
  await expect(page.locator(".badge.status-completed")).toBeVisible();

  // Refresh: completion and observation must both be durable.
  await page.reload();
  await expect(page.locator(".badge.status-completed")).toBeVisible();
  await expect(page.getByText("Fan 3 is not spinning; the others are fine.")).toBeVisible();
  await fitsViewport(page);
  await signOut(page);

  // Manager signs back in and sees the completed task, the worker's name, and the observation.
  await login(page, manager.email);
  await openOrganization(page, orgName);
  await page.goto(taskUrl);
  await expect(page.locator(".badge.status-completed")).toBeVisible();
  await expect(page.getByText(`Completed by ${worker.email}`)).toBeVisible();
  await expect(page.getByText("Fan 3 is not spinning; the others are fine.")).toBeVisible();
  await expect(page.getByText(worker.email).first()).toBeVisible();
});
