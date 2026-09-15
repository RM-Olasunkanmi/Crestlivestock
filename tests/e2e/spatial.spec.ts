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

// End-to-end pen capture + sensor placement + reference-photo linkage journey, at 375px (see
// playwright.config.ts's "spatial" project). Covers the workflow described in
// docs/STORAGE_AND_SPATIAL_UI_HANDOFF.md: manager uploads a reference photo, places a sensor
// against it, creates a sensor-check task; a worker opens the task, locates the sensor, sees the
// same reference photo, records an observation, and completes the task. Photo bytes are an inline
// minimal JPEG (no fixture file needed) -- this exercises the real upload/gallery/placement code
// paths against local PGlite, not a fake.
test("manager uploads a pen reference photo, places a sensor against it, and a worker locates the sensor via the photo", async ({ page }) => {
  const manager = unique("spatial-mgr");
  const worker = unique("spatial-worker");
  const orgName = "Spatial Farms";
  const key = crypto.randomUUID().slice(0, 6).toUpperCase();

  await signUpFresh(page, worker, "Spatial Worker's Own Org");
  await signOut(page);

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
  await page.getByLabel("Species", { exact: true }).fill("Goat");
  await page.getByRole("button", { name: "Save area", exact: true }).click();
  await expect(page.getByTestId("expected")).toHaveText("0");
  const penUrl = page.url().split("?")[0];

  // Upload a reference photo directly on the pen page.
  const viewpoint = `Ceiling corner facing the feeder ${key}`;
  await page.setInputFiles('input[name="file"]', { name: "reference.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });
  await page.getByLabel("Viewpoint").fill(viewpoint);
  await page.getByRole("button", { name: "Add photo" }).click();
  await expect(page.getByText(viewpoint, { exact: true })).toBeVisible();

  // Measure the pen layout so a sensor can be placed.
  await page.goto(`${penUrl}/location`);
  await page.getByLabel("Length (m)", { exact: true }).fill("10");
  await page.getByLabel("Width (m)", { exact: true }).fill("20");
  await page.getByLabel("Grid interval (m)").fill("2");
  await page.getByLabel("Origin landmark").fill("Front left door");
  await page.getByRole("button", { name: "Save paddock layout" }).click();
  await expect(page.getByRole("heading", { name: "Local paddock layout" })).toBeVisible();

  // Register a sensor scoped to this pen.
  await page.goto("/environment");
  await page.getByLabel("Farm", { exact: true }).selectOption({ label: `Farm ${key}` });
  await page.getByLabel("Zone (optional)", { exact: true }).selectOption({ label: `Zone ${key}` });
  await page.getByLabel("Location (optional)", { exact: true }).selectOption({ label: `Pen ${key}` });
  await page.getByLabel("Device name").fill("Corner sensor");
  await page.getByLabel("External device ID").fill(`CS-${key}`);
  await page.getByLabel("Device type").fill("environment");
  await page.getByRole("button", { name: "Register sensor", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Corner sensor", exact: true })).toBeVisible();
  const sensorUrl = page.url();

  // Place the sensor, linking it to the reference photo just uploaded.
  await page.goto(`${penUrl}/location`);
  await page.getByLabel("X (m)", { exact: true }).fill("1");
  await page.getByLabel("Y (m)", { exact: true }).fill("1");
  await page.getByLabel("Location label", { exact: true }).fill("Corner mount");
  await page.getByLabel("Landmark description").fill("Above the feeder, ceiling corner");
  const referenceSelect = page.getByLabel("Reference photo (optional)");
  const referenceValue = await referenceSelect.locator("option", { hasText: viewpoint }).getAttribute("value");
  await referenceSelect.selectOption(referenceValue!);
  await page.getByRole("button", { name: "Save device location" }).click();
  await expect(page.getByText("Corner mount: Above the feeder, ceiling corner", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "View reference photo →" })).toBeVisible();

  // Create a sensor-check task from the device page and assign it to the invited worker.
  await page.goto("/organizations/members");
  await page.getByLabel("Email", { exact: true }).fill(worker.email);
  await page.getByLabel("Role").selectOption("field_worker");
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(page.getByRole("cell", { name: worker.email, exact: true })).toBeVisible();

  await page.goto(sensorUrl);
  await expect(page.getByText(/Health: /)).toBeVisible();
  await page.getByRole("button", { name: "Create linked task" }).click();
  await expect(page.getByRole("heading", { name: "Check Corner sensor" })).toBeVisible();
  const taskUrl = page.url();
  await page.getByLabel("Assign to").selectOption({ label: worker.email });
  await page.getByRole("button", { name: "Reassign" }).click();
  await signOut(page);

  // Worker opens the task, locates the sensor via its pen location, sees the same reference
  // photo, records an observation, and completes the task.
  await login(page, worker.email);
  await openOrganization(page, orgName);
  await page.goto(taskUrl);
  await page.getByRole("button", { name: "Start task", exact: true }).click();
  await page.getByRole("link", { name: "Open sensor location →" }).click();
  await expect(page.getByText("Corner mount: Above the feeder, ceiling corner", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "View reference photo →" })).toBeVisible();
  await page.goto(taskUrl);
  await page.getByLabel("What did you observe?").fill("Located the sensor using the reference photo; mounting looks secure.");
  await page.getByRole("button", { name: "Add observation", exact: true }).click();
  await expect(page.getByText("Located the sensor using the reference photo; mounting looks secure.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Complete task", exact: true }).click();
  await expect(page.locator(".status-completed")).toBeVisible();
});
