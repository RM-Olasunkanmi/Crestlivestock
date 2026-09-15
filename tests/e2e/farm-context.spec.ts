import { test, expect, type Page } from "@playwright/test";

// This journey exists to prove the farm-context session's success condition end to end: once a
// user selects Epe Poultry Farm, Money/Production/Monitoring/Tasks must show ONLY Epe Poultry
// Farm's evidence, switching to Abeokuta Goat Farm must swap every one of those views without
// leaking the other farm's data, and "All farms" must be a distinct, deliberate aggregate view.
// See docs/FARM_CONTEXT_ARCHITECTURE.md.

// A farm alone (no zone/pen) is enough to exercise Money/Production/Monitoring/Tasks scope --
// their forms only require farmId, with zone/pen left as "whole farm".
async function createFarm(page: Page, name: string, code: string) {
  await page.goto("/");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Code", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Save farm", exact: true }).click();
  await expect(page).toHaveURL(/\/farms\//);
  return page.url().split("/farms/")[1].split(/[/?]/)[0];
}

test("switching farms scopes Money, Production, Monitoring and Tasks; All farms aggregates both", async ({ page }) => {
  const key = crypto.randomUUID().slice(0, 8);
  const email = `farmctx-${key}@example.test`;

  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("strong-test-password");
  await page.getByLabel("Organization name").fill("GreenField Livestock Ltd");
  await page.getByLabel("Organization slug").fill(`gfl-${key}`);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { name: "Your operation" })).toBeVisible();

  const farmA = await createFarm(page, "Epe Poultry Farm", `EPE${key}`.slice(0, 32).toUpperCase());
  const farmB = await createFarm(page, "Abeokuta Goat Farm", `ABK${key}`.slice(0, 32).toUpperCase());

  // --- Money: record one expense per farm through the farm-scoped Money view ---
  await page.goto(`/economics?farm=${farmA}`);
  await expect(page.locator(".heading-scope")).toHaveText("Epe Poultry Farm");
  await page.getByLabel("Amount (positive decimal)").fill("40.00");
  await page.getByLabel("Description / reference").fill("Epe feed invoice");
  await page.getByRole("button", { name: "Record economic entry" }).click();
  await expect(page).toHaveURL(new RegExp(`/economics\\?farm=${farmA}`));
  await expect(page.getByText("expense · USD 40.00", { exact: true })).toBeVisible();

  await page.goto(`/economics?farm=${farmB}`);
  await expect(page.locator(".heading-scope")).toHaveText("Abeokuta Goat Farm");
  await expect(page.getByText("Epe feed invoice")).toHaveCount(0);
  await page.getByLabel("Amount (positive decimal)").fill("999.00");
  await page.getByLabel("Description / reference").fill("Abeokuta veterinary bill");
  await page.getByRole("button", { name: "Record economic entry" }).click();
  await expect(page.getByText("expense · USD 999.00", { exact: true })).toBeVisible();
  await expect(page.getByText("Epe feed invoice")).toHaveCount(0);

  // Re-open Farm A's Money view: Farm B's entry must not appear here either.
  await page.goto(`/economics?farm=${farmA}`);
  await expect(page.getByText("expense · USD 40.00", { exact: true })).toBeVisible();
  await expect(page.getByText("Abeokuta veterinary bill")).toHaveCount(0);

  // All farms: both entries are visible together, and the page says so explicitly.
  await page.goto("/economics");
  await expect(page.locator(".heading-scope")).toHaveText("All farms");
  await expect(page.getByText("expense · USD 40.00", { exact: true })).toBeVisible();
  await expect(page.getByText("expense · USD 999.00", { exact: true })).toBeVisible();

  // --- Production: one cycle per farm ---
  await page.goto(`/cycles?farm=${farmA}`);
  await page.getByLabel("Cycle name").fill("Epe broiler batch");
  await page.getByLabel("Cycle code").fill("EPEC1");
  await page.getByLabel("Species", { exact: true }).fill("Poultry");
  await page.getByLabel("Production type").fill("broiler");
  await page.getByRole("button", { name: "Plan cycle", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Epe broiler batch", exact: true })).toBeVisible();

  await page.goto(`/cycles?farm=${farmB}`);
  await expect(page.getByText("Epe broiler batch")).toHaveCount(0);
  await page.getByLabel("Cycle name").fill("Abeokuta grow out");
  await page.getByLabel("Cycle code").fill("ABKC1");
  await page.getByLabel("Species", { exact: true }).fill("Goat");
  await page.getByLabel("Production type").fill("grow_out");
  await page.getByRole("button", { name: "Plan cycle", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Abeokuta grow out", exact: true })).toBeVisible();

  await page.goto(`/cycles?farm=${farmA}`);
  await expect(page.getByText("Epe broiler batch")).toBeVisible();
  await expect(page.getByText("Abeokuta grow out")).toHaveCount(0);

  // --- Monitoring: one sensor per farm ---
  await page.goto(`/environment?farm=${farmA}`);
  await page.getByLabel("Device name").fill("Epe barn sensor");
  await page.getByLabel("External device ID").fill(`EPE-DEV-${key}`);
  await page.getByLabel("Device type").fill("environment");
  await page.getByRole("button", { name: "Register sensor", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Epe barn sensor", exact: true })).toBeVisible();

  await page.goto(`/environment?farm=${farmB}`);
  await expect(page.getByText("Epe barn sensor")).toHaveCount(0);
  await page.getByLabel("Device name").fill("Abeokuta paddock sensor");
  await page.getByLabel("External device ID").fill(`ABK-DEV-${key}`);
  await page.getByLabel("Device type").fill("environment");
  await page.getByRole("button", { name: "Register sensor", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Abeokuta paddock sensor", exact: true })).toBeVisible();

  await page.goto(`/environment?farm=${farmA}`);
  await expect(page.getByText("Epe barn sensor")).toBeVisible();
  await expect(page.getByText("Abeokuta paddock sensor")).toHaveCount(0);

  await page.goto("/environment");
  await expect(page.getByText("Epe barn sensor")).toBeVisible();
  await expect(page.getByText("Abeokuta paddock sensor")).toBeVisible();

  // --- Tasks: already farm-scoped; confirm it still holds alongside the rest ---
  await page.goto("/tasks/new");
  // The computed accessible name of this implicit <label>Farm<select> pairing shifts as the
  // browser folds the select's own (currently selected) option text into it, so target the
  // control directly rather than via a label/role name match.
  await page.locator('select[name="farmId"]').selectOption(farmA);
  await page.getByLabel("Title").fill("Inspect Epe feeders");
  await page.getByRole("button", { name: "Create task" }).click();
  await expect(page).toHaveURL(/\/tasks\//);
  await page.goto(`/tasks?farm=${farmB}&view=active`);
  await expect(page.getByText("Inspect Epe feeders")).toHaveCount(0);
  await page.goto(`/tasks?farm=${farmA}&view=active`);
  await expect(page.getByText("Inspect Epe feeders")).toBeVisible();

  // --- Farm switcher: switch from Farm A's Money view to Farm B without returning to Home ---
  await page.goto(`/economics?farm=${farmA}`);
  await page.getByRole("button", { name: /Abeokuta Goat Farm|Epe Poultry Farm/, exact: false }).first().click();
  await page.getByRole("menuitem", { name: "Abeokuta Goat Farm" }).click();
  await expect(page).toHaveURL(new RegExp(`/economics\\?farm=${farmB}`));
  await expect(page.getByText("Abeokuta veterinary bill")).toBeVisible();
  await expect(page.getByText("Epe feed invoice")).toHaveCount(0);

  // Switching to "All farms" from the switcher clears the filter rather than leaving on a stale one.
  await page.getByRole("button", { name: "Abeokuta Goat Farm", exact: false }).first().click();
  await page.getByRole("menuitem", { name: "All farms" }).click();
  await expect(page).toHaveURL("/economics");
  await expect(page.getByText("Epe feed invoice")).toBeVisible();
  await expect(page.getByText("Abeokuta veterinary bill")).toBeVisible();

  // --- Deep link: opening a bookmarked farm-scoped URL directly resolves the right context ---
  await page.goto(`/economics?farm=${farmA}`);
  await expect(page.locator(".heading-scope")).toHaveText("Epe Poultry Farm");
  await expect(page.getByText("Abeokuta veterinary bill")).toHaveCount(0);

  // --- An invalid farm id is safely ignored rather than surfacing an error or leaking data ---
  await page.goto("/economics?farm=00000000-0000-0000-0000-000000000000");
  await expect(page.locator(".heading-scope")).toHaveText("All farms");
  await expect(page.getByText("Epe feed invoice")).toBeVisible();
  await expect(page.getByText("Abeokuta veterinary bill")).toBeVisible();
});
