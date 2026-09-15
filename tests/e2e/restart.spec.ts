import { test, expect } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { embeddedDatabase } from "../../src/server/database";
import { migrate } from "../../src/server/migrations";

test("browser writes survive an application process stop and restart", async ({ page }) => {
  test.setTimeout(120000);
  const dir = await mkdtemp(join(tmpdir(), "crest-app-restart-"));
  const db = embeddedDatabase(dir);
  try { await migrate(db); } finally { await db.close(); }

  let child: ChildProcess | undefined;
  let logs = "";
  const base = "http://127.0.0.1:3101";
  const key = crypto.randomUUID().slice(0, 8);
  const account = { email: `restart-${key}@example.test`, slug: `restart-${key}` };
  async function start() {
    child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3101"], {
      env: { ...process.env, CREST_LOCAL_PRODUCTION_TEST: "true", DATABASE_DRIVER: "pglite", PGLITE_DATA_DIR: dir, CREST_DEMO_MODE: "true", SESSION_SECRET: "e2e-restart-test-only-secret-not-for-production-use-000000" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout?.on("data", chunk => { logs += String(chunk); });
    child.stderr?.on("data", chunk => { logs += String(chunk); });
    await expect.poll(async () => {
      if (child?.exitCode !== null) throw new Error(`Application exited: ${logs}`);
      try { return (await fetch(base)).status; } catch { return 0; }
    }, { timeout: 45000 }).toBe(200);
  }
  async function stop() {
    if (!child || child.exitCode !== null) return;
    const processToStop = child;
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Application did not stop")), 15000);
      processToStop.once("exit", () => { clearTimeout(timeout); resolve(); });
      processToStop.kill();
    });
    child = undefined;
  }

  try {
    await start();
    await page.goto(`${base}/signup`);
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password").fill("correct-horse-battery-staple");
    await page.getByLabel("Organization name").fill(`Restart Org ${key}`);
    await page.getByLabel("Organization slug").fill(account.slug);
    await page.getByRole("button", { name: "Create organization" }).click();
    await expect(page.getByRole("heading", { name: "Your operation" })).toBeVisible();
    const code = key.toUpperCase();
    await page.getByLabel("Name", { exact: true }).fill("Restart Farm");
    await page.getByLabel("Code", { exact: true }).fill(`RF-${code}`);
    await page.getByRole("button", { name: "Save farm", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Restart Farm", exact: true })).toBeVisible();
    await page.getByLabel("Name", { exact: true }).fill("Restart Zone");
    await page.getByLabel("Code", { exact: true }).fill(`RZ-${code}`);
    await page.getByRole("button", { name: "Save zone", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Restart Zone", exact: true })).toBeVisible();
    await page.getByLabel("Name", { exact: true }).fill("Restart Pen");
    await page.getByLabel("Code", { exact: true }).fill(`RP-${code}`);
    await page.getByLabel("Species", { exact: true }).fill("Chicken");
    await page.getByRole("button", { name: "Save area", exact: true }).click();
    await expect(page.getByTestId("expected")).toHaveText("0");

    await page.getByLabel("Event type").selectOption("opening_balance");
    await page.getByLabel("Signed quantity").fill("480");
    await page.getByRole("button", { name: "Save population event", exact: true }).click();
    await expect(page.getByTestId("expected")).toHaveText("480");
    await page.getByLabel("Event type").selectOption("mortality");
    await page.getByLabel("Signed quantity").fill("-3");
    await page.getByRole("button", { name: "Save population event", exact: true }).click();
    await expect(page.getByTestId("expected")).toHaveText("477");

    await page.getByLabel("Signed quantity").fill("2");
    await page.getByRole("button", { name: "Save population event", exact: true }).click();
    await expect(page.getByTestId("expected")).toHaveText("479");
    await page.getByLabel("Observed count", { exact: true }).fill("478");
    await page.getByRole("button", { name: "Save physical count", exact: true }).click();
    await expect(page.getByTestId("observed")).toHaveText("478");
    await stop(); await start(); await page.reload();
    await expect(page.getByTestId("expected")).toHaveText("479");
    await expect(page.getByTestId("observed")).toHaveText("478");
  } finally {
    await stop(); await rm(dir, { recursive: true, force: true });
  }
});
