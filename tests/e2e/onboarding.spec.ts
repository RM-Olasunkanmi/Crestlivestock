import { test, expect } from "@playwright/test";

function unique(prefix: string) {
  const key = crypto.randomUUID().slice(0, 8);
  return { email: `${prefix}-${key}@example.test`, slug: `${prefix}-${key}` };
}

const PASSWORD = "correct-horse-battery-staple";

test("guided setup: Nigeria state selection filters the LGA list, and the farm saves with both", async ({ page }) => {
  const owner = unique("setup-owner");
  await page.goto("/signup");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Organization name").fill("Setup Journey Farms");
  await page.getByLabel("Organization slug").fill(owner.slug);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { name: "Your operation" })).toBeVisible();

  await page.getByRole("link", { name: "Set up a farm", exact: false }).click();
  await expect(page.getByRole("heading", { name: "Set up your farm" })).toBeVisible();

  await page.getByLabel("Farm / site name").fill("Epe Poultry Farm");
  await page.getByLabel("Country").fill("Nigeria");
  await expect(page.getByLabel("Country")).toHaveValue("Nigeria");

  // Before a state is chosen, the LGA select is disabled and offers no LGA options yet.
  const stateSelect = page.locator('select[name="adminRegion"]');
  await expect(stateSelect).toBeVisible({ timeout: 15000 });
  const lgaSelect = page.locator('select[name="adminDistrict"]');
  await expect(lgaSelect).toBeDisabled({ timeout: 15000 });

  await stateSelect.selectOption("Lagos");
  await expect(lgaSelect).toBeEnabled();
  await expect(lgaSelect.locator("option")).toContainText(["Epe"]);
  await lgaSelect.selectOption("Epe");

  // Switching state resets the LGA choice so a mismatched state/LGA pair can never be submitted.
  await stateSelect.selectOption("Ogun");
  await expect(lgaSelect).toHaveValue("");
  await expect(lgaSelect.locator("option")).toContainText(["Abeokuta North"]);
  await lgaSelect.selectOption("Abeokuta North");

  await page.getByRole("button", { name: "Create farm and get started" }).click();
  await expect(page).toHaveURL(/\/farms\//);
});

test("map picker: dropping a pin fills the location fields without the user ever typing coordinates", async ({ page }) => {
  const owner = unique("map-owner");
  await page.goto("/signup");
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Organization name").fill("Map Picker Farms");
  await page.getByLabel("Organization slug").fill(owner.slug);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { name: "Your operation" })).toBeVisible();

  await page.getByLabel("Name", { exact: true }).fill("Map Farm");
  await page.getByLabel("Code", { exact: true }).fill("MAPFARM");
  await page.getByRole("button", { name: "Save farm", exact: true }).click();
  await expect(page).toHaveURL(/\/farms\//);
  await page.goto(`${page.url()}/map`);
  await expect(page.getByRole("heading", { name: "Add farm location" })).toBeVisible();

  await page.getByRole("button", { name: "Pick on map" }).click();
  const map = page.locator(".leaflet-container");
  await expect(map).toBeVisible({ timeout: 15000 });
  const box = await map.boundingBox();
  if (!box) throw new Error("map container has no bounding box");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  const confirmButton = page.getByRole("button", { name: "Use this location" });
  await expect(confirmButton).toBeEnabled();
  await confirmButton.click();

  await expect(page.getByText(/Location set: -?\d+\.\d+, -?\d+\.\d+/)).toBeVisible();
  await page.getByRole("button", { name: "Save private farm location" }).click();
  await expect(page.getByRole("heading", { name: /Farm location/ })).toBeVisible();
});
