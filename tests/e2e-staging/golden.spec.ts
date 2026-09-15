import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const PASSWORD = "hosted-e2e-only-correct-horse-2026";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");

function identity(prefix: string, key: string) {
  return { email: `${prefix}-${key}@example.test`, slug: `${prefix}-${key}`.toLowerCase() };
}

async function signUp(page: Page, account: { email: string; slug: string }, organizationName: string) {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Organization name").fill(organizationName);
  await page.getByLabel("Organization slug").fill(account.slug);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { name: "Your farms" })).toBeVisible();
}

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
  const card = page.getByRole("heading", { name: organizationName, exact: true }).locator("..");
  await card.getByRole("button", { name: "Open" }).click();
  await expect(page.getByRole("heading", { name: "Your farms" })).toBeVisible();
}

async function changeMember(page: Page, email: string, role: string, status = "active") {
  await page.goto("/organizations/members");
  const row = page.getByRole("row").filter({ hasText: email });
  await row.getByLabel(`Role for ${email}`).selectOption(role);
  await row.getByLabel(`Status for ${email}`).selectOption(status);
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.locator("td").nth(1)).toHaveText(role);
  await expect(row.locator("td").nth(2)).toHaveText(status);
}

async function newPage(context: BrowserContext) {
  const page = await context.newPage();
  page.on("request", request => expect(request.url()).not.toContain("sb_secret_"));
  return page;
}

test("E2E-STAGING golden journey uses hosted Postgres, PostGIS, private Storage, and fresh membership checks", async ({ page, browser, request }) => {
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  await expect(health.json()).resolves.toEqual({ status: "ok" });

  const readiness = await request.get("/api/readiness");
  expect(readiness.status()).toBe(200);
  await expect(readiness.json()).resolves.toMatchObject({ status: "ok", db: "ok", migrations: "current", storage: "configured" });

  const key = crypto.randomUUID().replaceAll("-", "").slice(0, 10);
  const tag = key.toUpperCase();
  const organizationName = `E2E-STAGING-${tag}`;
  const manager = identity("e2e-staging-manager", key);
  const worker = identity("e2e-staging-worker", key);
  const outsider = identity("e2e-staging-outsider", key);
  const workerContext = await browser.newContext();
  const outsiderContext = await browser.newContext();
  const workerPage = await newPage(workerContext);
  const outsiderPage = await newPage(outsiderContext);

  try {
    console.log("HOSTED E2E phase: identities and authentication");
    await signUp(workerPage, worker, `E2E-STAGING-WORKER-HOME-${tag}`);
    await signOut(workerPage);
    await signUp(outsiderPage, outsider, `E2E-STAGING-OUTSIDER-${tag}`);

    // Create the manager identity, then prove the real /login flow and cookie-backed refresh.
    await signUp(page, manager, organizationName);
    await signOut(page);
    await login(page, manager.email);
    expect((await page.context().cookies()).some(cookie => cookie.httpOnly)).toBe(true);
    await openOrganization(page, organizationName);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your farms" })).toBeVisible();

    console.log("HOSTED E2E phase: hierarchy and livestock evidence");
    const farmName = `E2E-STAGING Farm ${tag}`;
    const zoneName = `E2E-STAGING Zone ${tag}`;
    const penName = `E2E-STAGING Pen ${tag}`;
    await page.getByLabel("Name", { exact: true }).fill(farmName);
    await page.getByLabel("Code", { exact: true }).fill(`F-${tag}`);
    await page.getByRole("button", { name: "Save farm", exact: true }).click();
    await expect(page).toHaveURL(/\/farms\//);
    await expect(page.getByRole("heading", { name: farmName, exact: true })).toBeVisible();
    const farmUrl = page.url().split("?")[0];
    const farmId = farmUrl.split("/farms/")[1];
    await page.getByLabel("Name", { exact: true }).fill(zoneName);
    await page.getByLabel("Code", { exact: true }).fill(`Z-${tag}`);
    await page.getByRole("button", { name: "Save zone", exact: true }).click();
    await expect(page).toHaveURL(/\/zones\//);
    await expect(page.getByRole("heading", { name: zoneName, exact: true })).toBeVisible();
    const zoneId = page.url().split("/zones/")[1].split("?")[0];
    await page.getByLabel("Name", { exact: true }).fill(penName);
    await page.getByLabel("Code", { exact: true }).fill(`P-${tag}`);
    await page.getByLabel("Species", { exact: true }).fill("Goat");
    await page.getByLabel("Capacity (optional)").fill("150");
    await page.getByRole("button", { name: "Save area", exact: true }).click();
    await expect(page).toHaveURL(/\/pens\//);
    await expect(page.getByRole("heading", { name: penName, exact: true })).toBeVisible();
    const penUrl = page.url().split("?")[0];
    const penId = penUrl.split("/pens/")[1];
    await page.reload();
    await expect(page.getByRole("heading", { name: penName, exact: true })).toBeVisible();

    await page.getByLabel("Event type").selectOption("opening_balance");
    await page.getByLabel("Signed quantity").fill("100");
    await page.getByLabel("Note / correction reason").first().fill(`Opening flock ${tag}`);
    await page.getByLabel("Source / reference").first().fill(`E2E-STAGING-${tag}-OPENING`);
    await page.getByRole("button", { name: "Save population event", exact: true }).click();
    await expect(page.getByTestId("expected")).toHaveText("100");
    await expect(page.getByText(`Opening flock ${tag}`, { exact: true })).toBeVisible();
    await page.getByLabel("Event type").selectOption("acquisition");
    await page.getByLabel("Signed quantity").fill("5");
    await page.getByLabel("Source / reference").first().fill(`E2E-STAGING-${tag}-ACQUISITION`);
    await page.getByRole("button", { name: "Save population event", exact: true }).click();
    await expect(page.getByTestId("expected")).toHaveText("105");
    await page.getByLabel("Observed count").fill("104");
    await page.getByLabel("Note / correction reason").last().fill(`Physical count ${tag}`);
    await page.getByLabel("Source / reference").last().fill(`E2E-STAGING-${tag}-COUNT`);
    await page.getByRole("button", { name: "Save physical count", exact: true }).click();
    await expect(page.getByTestId("observed")).toHaveText("104");
    await page.reload();
    await expect(page.getByTestId("expected")).toHaveText("105");
    await expect(page.getByTestId("observed")).toHaveText("104");
    await expect(page.getByText(`Opening flock ${tag}`, { exact: true })).toBeVisible();

    console.log("HOSTED E2E phase: cycle and economics");
    await page.goto("/cycles");
    await page.getByLabel("Farm", { exact: true }).selectOption(farmId);
    await page.getByLabel("Zone (optional)", { exact: true }).selectOption(zoneId);
    await page.getByLabel("Location (optional)", { exact: true }).selectOption(penId);
    await page.getByLabel("Cycle name").fill(`E2E-STAGING Cycle ${tag}`);
    await page.getByLabel("Cycle code").fill(`C-${tag}`);
    await page.getByLabel("Species", { exact: true }).fill("Goat");
    await page.getByLabel("Production type").fill("grow_out");
    await page.getByRole("button", { name: "Plan cycle", exact: true }).click();
    await expect(page).toHaveURL(/\/cycles\/[0-9a-f-]+$/);
    await expect(page.getByRole("heading", { name: `E2E-STAGING Cycle ${tag}`, exact: true })).toBeVisible();
    const cycleId = page.url().split("/cycles/")[1];
    await page.getByRole("button", { name: "Confirm cycle transition" }).click();
    await expect(page.getByRole("heading", { name: "Close cycle", exact: true })).toBeVisible();
    await expect(page.getByText(/Opening: (?!Not activated)/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Opening population" }).locator("..").getByText("105", { exact: true })).toBeVisible();

    await page.goto("/economics");
    await page.getByLabel("Farm", { exact: true }).selectOption(farmId);
    await page.getByLabel("Zone (optional)", { exact: true }).selectOption(zoneId);
    await page.getByLabel("Location (optional)", { exact: true }).selectOption(penId);
    await page.getByLabel("Cycle allocation (optional)").selectOption(cycleId);
    await page.getByLabel("Kind").selectOption("expense");
    await page.getByLabel("Category").selectOption("feed");
    await page.getByLabel("Amount (positive decimal)").fill("125.25");
    await page.getByLabel("Description / reference").fill(`E2E-STAGING feed ${tag}`);
    await page.getByRole("button", { name: "Record economic entry" }).click();
    await expect(page.getByText(`E2E-STAGING feed ${tag}`, { exact: true })).toBeVisible();
    await page.getByLabel("Farm", { exact: true }).selectOption(farmId);
    await page.getByLabel("Zone (optional)", { exact: true }).selectOption(zoneId);
    await page.getByLabel("Location (optional)", { exact: true }).selectOption(penId);
    await page.getByLabel("Cycle allocation (optional)").selectOption(cycleId);
    await page.getByLabel("Kind").selectOption("revenue");
    await page.getByLabel("Category").selectOption("livestock_sale");
    await page.getByLabel("Amount (positive decimal)").fill("300.00");
    await page.getByLabel("Description / reference").fill(`E2E-STAGING sale ${tag}`);
    await page.getByRole("button", { name: "Record economic entry" }).click();
    await expect(page.getByText(`E2E-STAGING sale ${tag}`, { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Expenses", exact: true }).locator("..")).toContainText("USD 125.25");
    await expect(page.getByRole("heading", { name: "Revenue", exact: true }).locator("..")).toContainText("USD 300.00");
    await expect(page.getByRole("heading", { name: "Gross margin", exact: true }).locator("..")).toContainText("USD 174.75");

    console.log("HOSTED E2E phase: pen layout and real capture");
    await page.goto(`${penUrl}/location`);
    await page.getByLabel("Length (m)", { exact: true }).fill("12");
    await page.getByLabel("Width (m)", { exact: true }).fill("8");
    await page.getByLabel("Height (m, optional)").fill("3");
    await page.getByLabel("Grid interval (m)").fill("1");
    await page.getByLabel("Origin landmark").fill("South-west gate post");
    await page.getByLabel("Orientation (degrees, 0–359)").fill("15");
    await page.getByLabel("Local coordinate reference label").fill("E2E-STAGING measured metres");
    await page.getByRole("button", { name: "Save paddock layout" }).click();
    await expect(page.getByText("12 m × 8 m × 3 m high · Grid 1 m", { exact: true })).toBeVisible();
    await expect(page.getByText("Origin: South-west gate post · Orientation: 15° · E2E-STAGING measured metres", { exact: true })).toBeVisible();

    const viewpoint = `E2E-STAGING feeder reference ${tag}`;
    await page.goto(penUrl);
    await page.setInputFiles('input[name="file"]', { name: `e2e-staging-${key}.png`, mimeType: "image/png", buffer: PNG });
    await page.getByLabel("Viewpoint").fill(viewpoint);
    await page.getByLabel("Notes (optional)").fill("Dedicated harmless one-pixel hosted E2E image.");
    await page.getByRole("button", { name: "Add photo" }).click();
    const image = page.getByRole("img", { name: viewpoint });
    await image.scrollIntoViewIfNeeded();
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
    await expect(page.getByText(/photo · Captured .* by e2e-staging-manager-/)).toBeVisible();
    const originalSignedUrl = await image.getAttribute("src");
    expect(originalSignedUrl).toBeTruthy();
    expect(originalSignedUrl).not.toContain("sb_secret_");
    expect((await request.get(originalSignedUrl!)).ok()).toBe(true);
    const unsignedUrl = originalSignedUrl!.replace("/storage/v1/object/sign/", "/storage/v1/object/").split("?")[0];
    expect((await request.get(unsignedUrl)).ok()).toBe(false);

    console.log("HOSTED E2E phase: sensor placement and critical reading");
    await page.goto("/environment");
    await page.getByLabel("Farm", { exact: true }).selectOption(farmId);
    await page.getByLabel("Zone (optional)", { exact: true }).selectOption(zoneId);
    await page.getByLabel("Location (optional)", { exact: true }).selectOption(penId);
    await page.getByLabel("Device name").fill(`E2E-STAGING Sensor ${tag}`);
    await page.getByLabel("External device ID").fill(`S-${tag}`);
    await page.getByLabel("Device type").fill("environment");
    await page.getByLabel("Stale after (minutes)").fill("120");
    await page.getByLabel("Offline after (minutes)").fill("240");
    await page.getByRole("button", { name: "Register sensor", exact: true }).click();
    await expect(page).toHaveURL(/\/environment\/[0-9a-f-]+$/);
    await expect(page.getByRole("heading", { name: `E2E-STAGING Sensor ${tag}`, exact: true })).toBeVisible();
    const sensorUrl = page.url();
    await page.getByLabel("Metric key").fill("temperature");
    await page.getByLabel("Unit", { exact: true }).fill("C");
    await page.getByLabel("Warning upper limit").fill("30");
    await page.getByLabel("Critical upper limit").fill("35");
    await page.getByRole("button", { name: "Add reading type" }).click();
    await expect(page.getByRole("heading", { name: "Record reading", exact: true })).toBeVisible();
    await page.getByLabel("Unit (must match channel)").fill("C");
    await page.getByLabel("Measured value").fill("37");
    await page.getByLabel("Source / import reference").fill(`E2E-STAGING browser ${tag}`);
    await page.getByRole("button", { name: "Record sensor reading" }).click();
    await expect(page.getByText(/Latest temperature: 37 C .* critical/)).toBeVisible();

    await page.getByRole("link", { name: "Locate device in pen →" }).click();
    await page.getByLabel("X (m)", { exact: true }).fill("4.25");
    await page.getByLabel("Y (m)", { exact: true }).fill("6.5");
    await page.getByLabel("Z (m, optional)").fill("2.2");
    await page.getByLabel("Location label", { exact: true }).fill("Feeder north mount");
    await page.getByLabel("Landmark description").fill("Above blue feeder beside north ventilation louvre");
    const reference = page.getByLabel("Reference photo (optional)");
    await reference.selectOption((await reference.locator("option", { hasText: viewpoint }).getAttribute("value"))!);
    await page.getByRole("button", { name: "Save device location" }).click();
    await expect(page.getByRole("heading", { name: `E2E-STAGING Sensor ${tag} · critical`, exact: true })).toBeVisible();
    await expect(page.getByText("X: 4.25 m · Y: 6.5 m · Z: 2.2 m", { exact: true })).toBeVisible();
    await expect(page.getByText("Feeder north mount: Above blue feeder beside north ventilation louvre", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "View reference photo →" })).toBeVisible();

    console.log("HOSTED E2E phase: tenant and fresh-role security");
    await page.goto("/organizations/members");
    await page.getByLabel("Email", { exact: true }).fill(worker.email);
    await page.getByLabel("Role").selectOption("field_worker");
    await page.getByRole("button", { name: "Add member" }).click();
    await expect(page.getByText(worker.email)).toBeVisible();

    // A separate tenant cannot resolve the capture-bearing pen through the application.
    await outsiderPage.goto(penUrl);
    await expect(outsiderPage.getByRole("heading", { name: "Location not found" })).toBeVisible();
    await expect(outsiderPage.getByRole("img", { name: viewpoint })).toHaveCount(0);

    // A stale field-worker form is denied after a fresh database role change to viewer.
    await login(workerPage, worker.email);
    await openOrganization(workerPage, organizationName);
    await workerPage.goto(penUrl);
    await expect(workerPage.getByRole("button", { name: "Add photo" })).toBeVisible();
    await changeMember(page, worker.email, "viewer");
    await workerPage.setInputFiles('input[name="file"]', { name: "must-not-upload.png", mimeType: "image/png", buffer: PNG });
    await workerPage.getByLabel("Viewpoint").fill(`DENIED ${tag}`);
    await workerPage.getByRole("button", { name: "Add photo" }).click();
    await expect(workerPage.locator(".error[role=alert]")).toContainText("active membership does not permit this action");
    await workerPage.reload();
    await expect(workerPage.getByRole("button", { name: "Add photo" })).toHaveCount(0);
    await changeMember(page, worker.email, "field_worker");

    console.log("HOSTED E2E phase: worker task response and manager review");
    await page.goto(sensorUrl);
    await page.getByLabel("Task title").fill(`E2E-STAGING Check sensor ${tag}`);
    await page.getByRole("button", { name: "Create linked task" }).click();
    await expect(page.getByRole("heading", { name: `E2E-STAGING Check sensor ${tag}`, exact: true })).toBeVisible();
    const taskUrl = page.url().split("?")[0];
    await page.getByLabel("Assign to").selectOption({ label: worker.email });
    await page.getByRole("button", { name: "Reassign" }).click();

    await workerPage.goto("/organizations");
    await openOrganization(workerPage, organizationName);
    await workerPage.goto("/tasks");
    await expect(workerPage.getByText(`E2E-STAGING Check sensor ${tag}`, { exact: true })).toBeVisible();
    await workerPage.goto(taskUrl);
    await expect(workerPage.getByRole("heading", { name: `E2E-STAGING Check sensor ${tag}` })).toBeVisible();
    await expect(workerPage.getByText(`${farmName} / ${zoneName} / ${penName}`, { exact: true })).toBeVisible();
    await expect(workerPage.getByRole("heading", { name: `Find E2E-STAGING Sensor ${tag}` })).toBeVisible();
    await workerPage.getByRole("button", { name: "Start task" }).click();
    await expect(workerPage.locator(".status-in_progress")).toBeVisible();
    await workerPage.getByRole("link", { name: "Open sensor location →" }).click();
    await expect(workerPage.getByRole("heading", { name: `E2E-STAGING Sensor ${tag} · critical`, exact: true })).toBeVisible();
    await expect(workerPage.getByText("X: 4.25 m · Y: 6.5 m · Z: 2.2 m", { exact: true })).toBeVisible();
    await expect(workerPage.getByText("Feeder north mount: Above blue feeder beside north ventilation louvre", { exact: true })).toBeVisible();
    const workerPhotoUrl = await workerPage.getByRole("link", { name: "View reference photo →" }).getAttribute("href");
    expect(workerPhotoUrl).toBeTruthy();
    const photoPage = await newPage(workerContext);
    expect((await photoPage.goto(workerPhotoUrl!))?.ok()).toBe(true);
    await photoPage.close();
    await workerPage.goto(taskUrl);
    const observation = `E2E-STAGING located critical sensor and confirmed mount ${tag}`;
    await workerPage.getByLabel("Category").selectOption("equipment");
    await workerPage.getByLabel("Severity (optional)").selectOption("concern");
    await workerPage.getByLabel("What did you observe?").fill(observation);
    await workerPage.getByRole("button", { name: "Add observation" }).click();
    await expect(workerPage.getByText(observation, { exact: true })).toBeVisible();
    await workerPage.getByRole("button", { name: "Complete task" }).click();
    await workerPage.reload();
    await expect(workerPage.locator(".status-completed")).toBeVisible();
    await expect(workerPage.getByText(observation, { exact: true })).toBeVisible();

    await page.goto(taskUrl);
    await expect(page.locator(".status-completed")).toBeVisible();
    await expect(page.getByText(`Completed by ${worker.email}`)).toBeVisible();
    await expect(page.getByText(observation, { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Open sensor location →" }).click();
    await expect(page.getByRole("heading", { name: `E2E-STAGING Sensor ${tag} · critical`, exact: true })).toBeVisible();

    console.log("HOSTED E2E phase: revocation and signed URL expiry");
    // Revocation applies to the worker's existing cookie and prevents minting another signed URL.
    await changeMember(page, worker.email, "field_worker", "revoked");
    await workerPage.goto(penUrl);
    await expect(workerPage).toHaveURL(/\/organizations$/);
    await expect(workerPage.getByText(organizationName)).toBeVisible();
    await expect(workerPage.getByText("Not available")).toBeVisible();
    await expect(workerPage.getByRole("img", { name: viewpoint })).toHaveCount(0);

    // Supabase enforces the five-minute bearer expiry; reauthorization mints a new working URL.
    await expect.poll(async () => (await request.get(originalSignedUrl!)).ok(), { timeout: 370_000, intervals: [290_000, 20_000, 20_000, 20_000, 20_000] }).toBe(false);
    await page.goto(penUrl);
    const renewedUrl = await page.getByRole("img", { name: viewpoint }).getAttribute("src");
    expect(renewedUrl).toBeTruthy();
    expect(renewedUrl).not.toBe(originalSignedUrl);
    expect((await request.get(renewedUrl!)).ok()).toBe(true);
  } finally {
    await workerContext.close();
    await outsiderContext.close();
  }
});
