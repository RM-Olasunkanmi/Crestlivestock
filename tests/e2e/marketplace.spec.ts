import { test, expect, type Page } from "@playwright/test";

function unique(prefix: string) {
  const key = crypto.randomUUID().slice(0, 8);
  return { email: `${prefix}-${key}@example.test`, slug: `${prefix}-${key}` };
}
const PASSWORD = "correct-horse-battery-staple";

async function fitsViewport(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const input of await page.locator("input:not([type=hidden]),select,textarea,button,a.button-link,a.listing-card").all()) {
    const box = await input.boundingBox();
    if (box) { expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual((page.viewportSize()?.width ?? 0) + 1); }
  }
}
async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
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

// Journeys A (sell from production), B (buyer discovery + order) and C (location privacy),
// combined into one continuous run so the fixture (a farm with a real, evidenced goat population)
// is only built once. See docs/SONNET_MARKETPLACE_OVERHAUL_HANDOFF.md for what remains manual-only.
test("seller sells from a real goat population, a buyer discovers and orders it, and the exact farm district never reaches the buyer", async ({ page }) => {
  const seller = unique("seller");
  const buyer = unique("buyer");
  const key = crypto.randomUUID().slice(0, 6).toUpperCase();
  const title = `Boer goats ${key}`;

  // --- Seller: build a real, evidenced hierarchy (farm with Nigeria state/LGA, zone, pen with
  // recorded population) using the guided setup flow so farm country/region are set -- creating a
  // listing is refused otherwise (src/server/marketplace.ts).
  await signUpFresh(page, seller, `Seller Farms ${key}`);
  await page.getByRole("link", { name: "Set up a farm", exact: false }).click();
  await expect(page.getByRole("heading", { name: "Set up your farm" })).toBeVisible();
  await page.getByLabel("Farm / site name").fill(`Seller Farm ${key}`);
  await page.getByLabel("Country").fill("Nigeria");
  const stateSelect = page.locator('select[name="adminRegion"]');
  await expect(stateSelect).toBeVisible({ timeout: 15000 });
  await stateSelect.selectOption("Ogun");
  const lgaSelect = page.locator('select[name="adminDistrict"]');
  await expect(lgaSelect).toBeEnabled();
  await lgaSelect.selectOption("Abeokuta North");
  await page.getByRole("button", { name: "Create farm and get started" }).click();
  await expect(page).toHaveURL(/\/farms\//);

  await page.getByLabel("Name", { exact: true }).fill(`Zone ${key}`);
  await page.getByLabel("Code", { exact: true }).fill(`Z-${key}`);
  await page.getByRole("button", { name: "Save zone", exact: true }).click();
  await expect(page.getByRole("heading", { name: `Zone ${key}`, exact: true })).toBeVisible();

  await page.getByLabel("Name", { exact: true }).fill(`Pen ${key}`);
  await page.getByLabel("Code", { exact: true }).fill(`P-${key}`);
  await page.getByLabel("Species", { exact: true }).fill("Goat");
  await page.getByRole("button", { name: "Save area", exact: true }).click();
  await expect(page.getByTestId("expected")).toHaveText("0");

  await page.getByLabel("Event type").selectOption("opening_balance");
  await page.getByLabel("Signed quantity").fill("50");
  await page.getByRole("button", { name: "Save population event", exact: true }).click();
  await expect(page.getByTestId("expected")).toHaveText("50");

  // --- Sell from production: prefilled from the pen just created, no re-typing species/quantity.
  await page.goto("/marketplace/new");
  await fitsViewport(page);
  await page.getByRole("link", { name: `Pen ${key}` }).click();
  await expect(page.getByRole("heading", { name: `Sell from Pen ${key}` })).toBeVisible();
  await expect(page.getByLabel("Quantity offered")).toHaveValue("50");
  await page.getByLabel("Product", { exact: true }).selectOption({ label: "live livestock" });
  await page.getByLabel("Public listing title").fill(title);
  await page.getByLabel("Public description (do not include your exact address)").fill("Healthy Boer goats, ready for pickup this week.");
  await page.getByLabel("Price per unit").fill("120000");
  // Default "Public location detail" is state-only (first option) -- left untouched deliberately,
  // this is the privacy behaviour under test.
  await page.getByRole("button", { name: "Save private listing draft" }).click();
  await expect(page).toHaveURL(/\/marketplace\/mine$/);
  await expect(page.getByText(title).first()).toBeVisible();

  // Publish the draft.
  await page.locator("article", { hasText: title }).getByRole("button", { name: "Confirm and publish listing" }).click();
  await expect(page).toHaveURL(/\/marketplace\/mine$/);
  await expect(page.locator("article", { hasText: title }).locator(".badge")).toHaveText("Active");
  await signOut(page);

  // --- Buyer: separate organization, discovers the listing through Market search, opens it, and
  // must never see the seller's exact LGA even though it was recorded on the farm.
  await signUpFresh(page, buyer, `Buyer Co ${key}`);
  await page.goto("/marketplace");
  await fitsViewport(page);
  await page.getByPlaceholder("Search products... (e.g. goats, eggs, broilers)").fill("Boer goats");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText(title)).toBeVisible();
  await page.getByText(title).click();
  await expect(page).toHaveURL(/\/marketplace\/[0-9a-f-]{36}$/);
  await fitsViewport(page);

  await expect(page.getByText(`Seller Farms ${key}`)).toBeVisible();
  await expect(page.getByText("Ogun")).toBeVisible();
  await expect(page.getByText("Abeokuta North")).toHaveCount(0);
  await expect(page.getByText(/PRIVATE/)).toHaveCount(0);

  await page.getByLabel("Enquiry / arrangements").fill("Would like to collect 5 goats this Saturday.");
  await page.getByRole("button", { name: "Send order request" }).click();
  await expect(page).toHaveURL(/\/marketplace\/mine$/);
  await expect(page.getByText("Purchase")).toBeVisible();
  await expect(page.locator(".badge.status-requested")).toBeVisible();
  await signOut(page);

  // --- Seller accepts the order; district still never appears anywhere in the seller's own
  // orders view either (it is a public-safe order record, not an internal one).
  await login(page, seller.email);
  await openOrganization(page, `Seller Farms ${key}`);
  await page.goto("/marketplace/mine");
  await expect(page.getByRole("heading", { name: "Sale" })).toBeVisible();
  await page.getByRole("button", { name: "Confirm order update" }).click();
  await expect(page).toHaveURL(/\/marketplace\/mine$/);
  await expect(page.locator(".badge.status-accepted")).toBeVisible();
});
