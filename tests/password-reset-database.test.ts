import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { embeddedDatabase, postgresDatabase, type Database } from "../src/server/database";
import { migrate } from "../src/server/migrations";
import { DomainError } from "../src/server/livestock";
import { authenticate, createAccount, requestPasswordReset, resetPassword } from "../src/server/auth";
import { DevMailer } from "../src/server/mail";

let db: Database;
const email = () => `user-${crypto.randomUUID()}@example.com`;
const password = "correct-horse-battery-staple";
const RESET_BASE = "https://example.test/reset-password/";

async function tokenFor(mailer: DevMailer, to: string): Promise<string> {
  const entry = mailer.sent.find(m => m.type === "reset" && m.to === to);
  if (!entry) throw new Error("no reset email captured");
  return entry.url.slice(RESET_BASE.length);
}

describe("password reset", () => {
  beforeAll(async () => {
    db = process.env.TEST_DATABASE_URL ? postgresDatabase(process.env.TEST_DATABASE_URL) : embeddedDatabase();
    await migrate(db);
  });
  afterAll(async () => { await db?.close(); });

  it("issues a token, resets the password, and the old password stops working", async () => {
    const mail = email();
    await createAccount(mail, password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    const mailer = new DevMailer();
    await requestPasswordReset(mail, RESET_BASE, db, mailer);
    const token = await tokenFor(mailer, mail);
    const newPassword = "a-brand-new-password-123";
    await resetPassword(token, newPassword, db);
    await expect(authenticate(mail, password, db)).rejects.toThrow("Invalid email or password");
    await expect(authenticate(mail, newPassword, db)).resolves.toMatchObject({});
  });

  it("does not send an email or throw for an unknown address (no enumeration signal)", async () => {
    const mailer = new DevMailer();
    await expect(requestPasswordReset("no-such-account@example.com", RESET_BASE, db, mailer)).resolves.toBeUndefined();
    expect(mailer.sent).toHaveLength(0);
  });

  it("rejects a token that has already been used", async () => {
    const mail = email();
    await createAccount(mail, password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    const mailer = new DevMailer();
    await requestPasswordReset(mail, RESET_BASE, db, mailer);
    const token = await tokenFor(mailer, mail);
    await resetPassword(token, "first-new-password-123", db);
    await expect(resetPassword(token, "second-new-password-123", db)).rejects.toThrow(DomainError);
  });

  it("rejects an unknown/forged token", async () => {
    await expect(resetPassword("not-a-real-token-at-all-00000000", "whatever-password-123", db)).rejects.toThrow(DomainError);
  });

  it("invalidates other outstanding tokens once the password is reset", async () => {
    const mail = email();
    await createAccount(mail, password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    const mailer = new DevMailer();
    await requestPasswordReset(mail, RESET_BASE, db, mailer);
    const firstToken = await tokenFor(mailer, mail);
    await requestPasswordReset(mail, RESET_BASE, db, mailer);
    const resets = mailer.sent.filter(m => m.type === "reset" && m.to === mail);
    const secondToken = resets[1].url.slice(RESET_BASE.length);
    expect(secondToken).not.toBe(firstToken);
    await resetPassword(secondToken, "second-token-password-123", db);
    await expect(resetPassword(firstToken, "should-not-work-123456", db)).rejects.toThrow(DomainError);
  });

  it("rate limits repeated reset requests for the same email", async () => {
    const mail = email();
    await createAccount(mail, password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    const mailer = new DevMailer();
    for (let i = 0; i < 5; i++) await requestPasswordReset(mail, RESET_BASE, db, mailer);
    expect(mailer.sent.filter(m => m.type === "reset" && m.to === mail)).toHaveLength(5);
    await requestPasswordReset(mail, RESET_BASE, db, mailer);
    expect(mailer.sent.filter(m => m.type === "reset" && m.to === mail)).toHaveLength(5);
  });
});
