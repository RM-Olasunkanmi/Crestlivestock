import { spawn } from "node:child_process";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Hosted Playwright requires ${name} in .env.staging.local.`);
  return value;
}

function main() {
  if (process.env.CREST_HOSTED_E2E !== "true") {
    throw new Error("Refusing to start the hosted E2E server without CREST_HOSTED_E2E=true.");
  }
  if (required("DATABASE_DRIVER") !== "postgres") {
    throw new Error("Hosted Playwright requires DATABASE_DRIVER=postgres.");
  }
  const runtimeUrl = required("DATABASE_URL");
  const migrationUrl = required("MIGRATION_DATABASE_URL");
  if (runtimeUrl === migrationUrl) {
    throw new Error("Hosted Playwright requires distinct runtime and migration database credentials.");
  }
  required("SESSION_SECRET");
  required("SUPABASE_URL");
  required("SUPABASE_SERVICE_ROLE_KEY");
  required("PEN_CAPTURE_BUCKET");

  const child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3200"],
    { stdio: "inherit", env: process.env },
  );
  const stop = () => child.kill();
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  child.on("exit", code => { process.exitCode = code ?? 1; });
}

try { main(); }
catch (error) { console.error(error instanceof Error ? error.message : "Hosted E2E server failed."); process.exitCode = 1; }
