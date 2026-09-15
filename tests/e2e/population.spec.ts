import { test, expect, type Page } from "@playwright/test";
async function fitsViewport(page: Page) {
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const input of await page.locator("input:not([type=hidden]),select,textarea,button").all()) {
    const box=await input.boundingBox();
    if (box) { expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x+box.width).toBeLessThanOrEqual((page.viewportSize()?.width ?? 0)+1); }
  }
}
test("create hierarchy, append ledger/count, reconcile and retain after refresh", async ({page},testInfo) => {
  const errors:string[]=[]; page.on("pageerror",e=>errors.push(e.message));
  const key=crypto.randomUUID().slice(0,8).toUpperCase();
  const account={email:`journey-${key.toLowerCase()}@example.test`,slug:`journey-${key.toLowerCase()}`};
  await page.goto("/signup");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill("correct-horse-battery-staple");
  await page.getByLabel("Organization name").fill(`Journey Org ${key}`);
  await page.getByLabel("Organization slug").fill(account.slug);
  await page.getByRole("button",{name:"Create organization"}).click();
  await expect(page.getByRole("heading",{name:"Your operation"})).toBeVisible(); await fitsViewport(page);
  await page.getByLabel("Name",{exact:true}).fill(`Journey ${key}`); await page.getByLabel("Code",{exact:true}).fill(`F-${key}`); await page.getByRole("button",{name:"Save farm",exact:true}).click();
  await expect(page.getByRole("heading",{name:`Journey ${key}`,exact:true})).toBeVisible(); await fitsViewport(page);
  await page.getByLabel("Name",{exact:true}).fill(`Zone ${key}`); await page.getByLabel("Code",{exact:true}).fill(`Z-${key}`); await page.getByRole("button",{name:"Save zone",exact:true}).click();
  await expect(page.getByRole("heading",{name:`Zone ${key}`,exact:true})).toBeVisible(); await fitsViewport(page);
  await page.getByLabel("Name",{exact:true}).fill(`Pen ${key}`); await page.getByLabel("Code",{exact:true}).fill(`P-${key}`); await page.getByLabel("Species",{exact:true}).fill("Chicken / broiler"); await page.getByRole("button",{name:"Save area",exact:true}).click();
  await expect(page.getByTestId("expected")).toHaveText("0"); await fitsViewport(page);
  await page.getByLabel("Event type").selectOption("opening_balance"); await page.getByLabel("Signed quantity").fill("100"); await page.getByRole("button",{name:"Save population event",exact:true}).click();
  await expect(page.getByTestId("expected")).toHaveText("100");
  await page.getByLabel("Event type").selectOption("acquisition"); await page.getByLabel("Signed quantity").fill("5"); await page.getByRole("button",{name:"Save population event",exact:true}).click();
  await expect(page.getByTestId("expected")).toHaveText("105");
  await page.getByLabel("Observed count",{exact:true}).fill("103"); await page.getByRole("button",{name:"Save physical count",exact:true}).click();
  await expect(page.getByTestId("observed")).toHaveText("103"); await expect(page.getByTestId("expected")).toHaveText("105"); await expect(page.getByTestId("variance")).toHaveText("-2");
  await page.reload(); await expect(page.getByTestId("expected")).toHaveText("105"); await expect(page.getByTestId("observed")).toHaveText("103");
  await page.getByText("Reconcile latest physical count with ledger",{exact:true}).click(); await page.getByLabel("Reconciliation reason",{exact:true}).fill("Verified DEMO count difference"); await page.getByRole("button",{name:"Confirm reconciliation"}).click();
  await expect(page.getByTestId("expected")).toHaveText("103"); await page.reload(); await expect(page.getByTestId("expected")).toHaveText("103"); await expect(page.getByTestId("variance")).toHaveText("-2");
  await page.getByLabel("Event type").selectOption("mortality"); await page.getByLabel("Signed quantity").fill("-999"); await page.getByRole("button",{name:"Save population event",exact:true}).click();
  await expect(page.locator(".error[role=alert]")).toContainText("Record rejected"); await expect(page.getByTestId("expected")).toHaveText("103");
  await expect(page.getByLabel("Signed quantity")).toHaveValue("-999");
  await expect(page.getByLabel("Event type")).toHaveValue("mortality");
  await expect(page.getByText("Record saved to the database. Original evidence retained.")).toHaveCount(0);
  await fitsViewport(page); await page.screenshot({path:testInfo.outputPath("pen-workflow.png"),fullPage:true});
  const penUrl=page.url(); const isMobileNav=(page.viewportSize()?.width??1440)<1024;
  await page.getByRole("navigation",{name:isMobileNav?"Primary (mobile)":"Primary"}).getByRole("link",{name:"Home",exact:true}).click();
  await page.getByRole("link").filter({has:page.getByRole("heading",{name:`Journey ${key}`,exact:true})}).click();
  await page.getByRole("link").filter({has:page.getByRole("heading",{name:`Zone ${key}`,exact:true})}).click();
  await page.getByRole("link").filter({has:page.getByRole("heading",{name:`Pen ${key}`,exact:true})}).click();
  await expect(page).toHaveURL(penUrl.split("?")[0]); await expect(page.getByTestId("expected")).toHaveText("103"); expect(errors).toEqual([]);
});
