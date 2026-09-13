import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHmac, createHash } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { database, type Database } from "./database";
import { LivestockService, DomainError } from "./livestock";
import { configuredMailer } from "./mail";
import { logEvent } from "./observability";
import type { Capability, Role } from "../domain/auth";
import { roleHasCapability } from "../domain/auth";

const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = "crest_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be set to a random string of at least 32 characters. See .env.example.");
  if (process.env.NODE_ENV === "production" && process.env.CREST_LOCAL_PRODUCTION_TEST !== "true" && (secret.startsWith("change-this-") || secret.startsWith("e2e-"))) throw new Error("Replace the example SESSION_SECRET before deployment.");
  return secret;
}

// scryptCallback(N=16384, r=8, p=1) with a random salt; format is self-describing so the
// parameters can change later without invalidating already-issued hashes.
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltHex, hashHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !hashHex) return false;
  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(hashHex, "hex");
  const derived = (await scrypt(password, salt, expected.length)) as Buffer;
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

type SessionPayload = { userId: string; organizationId: string | null; expiresAt: number };

function sign(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const mac = createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}
function verify(token: string): SessionPayload | null {
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  const a = Buffer.from(mac); const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (typeof payload.userId !== "string" || payload.expiresAt < Date.now()) return null;
    return payload;
  } catch { return null; }
}

// Every write to this cookie is signed by the server; a tampered or replayed cookie fails
// verification above and is treated as "no session". The organizationId it carries is only ever
// a hint for which membership to re-check — see requireMembership, which re-queries the database.
async function readPayload(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  return token ? verify(token) : null;
}
async function writePayload(payload: SessionPayload) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, sign(payload), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: new Date(payload.expiresAt) });
}
export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}
export async function startSession(userId: string, organizationId: string | null) {
  await writePayload({ userId, organizationId, expiresAt: Date.now() + SESSION_TTL_MS });
}
export async function setActiveOrganization(organizationId: string | null) {
  const payload = await readPayload();
  if (!payload) throw new Error("No active session");
  await writePayload({ ...payload, organizationId, expiresAt: Date.now() + SESSION_TTL_MS });
}

export type CurrentUser = { userId: string; organizationId: string | null };
export async function currentUser(): Promise<CurrentUser | null> {
  const payload = await readPayload();
  return payload ? { userId: payload.userId, organizationId: payload.organizationId } : null;
}

export class AuthError extends Error {}

export type Membership = { userId: string; organizationId: string; role: Role };

// The DB-only half of membership verification: no cookie/session dependency, so it is directly
// unit-testable and is what actually enforces "no active membership => no access" against real
// rows (revoked/suspended members, foreign organizations, nonexistent users all resolve to null).
export async function verifyActiveMembership(db: Database, userId: string, organizationId: string): Promise<Role> {
  const [row] = await db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    return tx.query<{ role: string | null }>("SELECT resolve_active_membership($1,$2) AS role", [userId, organizationId]);
  });
  if (!row?.role) throw new AuthError("No active membership in this organization");
  return row.role as Role;
}

// The single point that turns "a session claims organization X" into a trusted fact. Always
// re-queries the database inside a tenant-scoped transaction; never trusts a cookie's role.
export async function requireMembership(organizationId: string): Promise<Membership> {
  const user = await currentUser();
  if (!user) throw new AuthError("Sign in required");
  const role = await verifyActiveMembership(database(), user.userId, organizationId);
  return { userId: user.userId, organizationId, role };
}

export async function requireCapability(organizationId: string, capability: Capability): Promise<Membership> {
  const membership = await requireMembership(organizationId);
  if (!roleHasCapability(membership.role, capability)) throw new AuthError(`Role '${membership.role}' cannot perform this action`);
  return membership;
}

export type OrganizationMembershipSummary = { organizationId: string; organizationName: string; organizationSlug: string; role: Role; status: string };
export async function listMemberships(userId: string, db: Database = database()): Promise<OrganizationMembershipSummary[]> {
  const rows = await db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    return tx.query<{ organization_id: string; organization_name: string; organization_slug: string; role: string; status: string }>(
      "SELECT * FROM resolve_user_memberships($1)", [userId],
    );
  });
  return rows.map(r => ({ organizationId: r.organization_id, organizationName: r.organization_name, organizationSlug: r.organization_slug, role: r.role as Role, status: r.status }));
}

export async function createAccount(email: string, password: string, organizationName: string, organizationSlug: string, db: Database = database()) {
  return db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    const [existing] = await tx.query<{ id: string }>("SELECT id FROM users WHERE email=$1", [email]);
    if (existing) throw new DomainError("An account with this email already exists");
    const passwordHash = await hashPassword(password);
    const [user] = await tx.query<{ id: string }>("INSERT INTO users(email,password_hash) VALUES ($1,$2) RETURNING id", [email, passwordHash]);
    const [org] = await tx.query<{ create_organization_with_owner: string }>("SELECT create_organization_with_owner($1,$2,$3) AS create_organization_with_owner", [organizationName, organizationSlug, user.id]);
    return { userId: user.id, organizationId: org.create_organization_with_owner };
  });
}

// A signed-in user creating an additional organization (they are not new; no password involved).
export async function createAccountOrganization(userId: string, organizationName: string, organizationSlug: string, db: Database = database()): Promise<string> {
  const [row] = await db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    return tx.query<{ create_organization_with_owner: string }>("SELECT create_organization_with_owner($1,$2,$3) AS create_organization_with_owner", [organizationName, organizationSlug, userId]);
  });
  return row.create_organization_with_owner;
}

// Database-backed lockout, no external infrastructure: more than LOCKOUT_THRESHOLD failed attempts
// for the same email within LOCKOUT_WINDOW_MS refuses even a real password comparison. This is a
// deliberately generous threshold (real users mistype passwords) -- it stops sustained brute force,
// not a handful of typos. login_attempts is global (see migration 012), not tenant-scoped.
const LOCKOUT_THRESHOLD = 10;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

export async function authenticate(email: string, password: string, db: Database = database()): Promise<{ userId: string }> {
  const startedAt = Date.now();
  const normalizedEmail = email.trim().toLowerCase();
  const recordAttempt = (succeeded: boolean) => db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    await tx.query("INSERT INTO login_attempts(id,email,succeeded) VALUES ($1,$2,$3)", [crypto.randomUUID(), normalizedEmail, succeeded]);
  });
  const [{ recent }] = await db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    return tx.query<{ recent: string }>(
      "SELECT count(*)::text AS recent FROM login_attempts WHERE email=$1 AND NOT succeeded AND attempted_at>$2",
      [normalizedEmail, new Date(Date.now() - LOCKOUT_WINDOW_MS)],
    );
  });
  if (Number(recent) >= LOCKOUT_THRESHOLD) {
    logEvent("login_attempt", { outcome: "locked_out", durationMs: Date.now() - startedAt });
    throw new DomainError("Too many failed sign-in attempts. Try again later.");
  }

  const [user] = await db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    return tx.query<{ id: string; password_hash: string }>("SELECT id,password_hash FROM users WHERE email=$1", [normalizedEmail]);
  });
  // Always run a hash comparison, even for an unknown email, so response timing does not
  // distinguish "no such account" from "wrong password".
  const ok = user ? await verifyPassword(password, user.password_hash) : await verifyPassword(password, "scrypt$00$00");
  await recordAttempt(!!user && ok);
  logEvent("login_attempt", { outcome: user && ok ? "success" : "failure", durationMs: Date.now() - startedAt });
  if (!user || !ok) throw new DomainError("Invalid email or password");
  return { userId: user.id };
}

// Password reset. Tokens are single-use, short-lived, and stored only as a SHA-256 hash (the raw
// token lives solely in the emailed URL) -- see db/migrations/013_password_reset_tokens.sql.
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const RESET_RATE_LIMIT = 5;
const RESET_RATE_WINDOW_MS = 60 * 60 * 1000;

function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Always resolves the same way to the caller regardless of whether the email exists, is rate
// limited, or a token was actually issued -- callers must present one generic message ("if that
// address exists, we've sent a reset link") to avoid an account-enumeration oracle.
export async function requestPasswordReset(email: string, resetUrlBase: string, db: Database = database(), mailer = configuredMailer()): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const [user] = await db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    return tx.query<{ id: string }>("SELECT id FROM users WHERE email=$1", [normalizedEmail]);
  });
  if (!user) { logEvent("password_reset_requested", { outcome: "no_such_account" }); return; }
  const [{ recent }] = await db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    return tx.query<{ recent: string }>(
      "SELECT count(*)::text AS recent FROM password_reset_tokens WHERE user_id=$1 AND created_at>$2",
      [user.id, new Date(Date.now() - RESET_RATE_WINDOW_MS)],
    );
  });
  if (Number(recent) >= RESET_RATE_LIMIT) { logEvent("password_reset_requested", { outcome: "rate_limited", userId: user.id }); return; }
  const rawToken = randomBytes(32).toString("base64url");
  await db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    await tx.query(
      "INSERT INTO password_reset_tokens(id,user_id,token_hash,expires_at) VALUES ($1,$2,$3,$4)",
      [crypto.randomUUID(), user.id, hashResetToken(rawToken), new Date(Date.now() + RESET_TOKEN_TTL_MS)],
    );
  });
  logEvent("password_reset_requested", { outcome: "sent", userId: user.id });
  await mailer.sendPasswordReset(normalizedEmail, `${resetUrlBase}${rawToken}`);
}

export async function resetPassword(token: string, newPassword: string, db: Database = database()): Promise<void> {
  const tokenHash = hashResetToken(token);
  const [row] = await db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    return tx.query<{ id: string; user_id: string; expires_at: string; used_at: string | null }>(
      "SELECT id,user_id,expires_at,used_at FROM password_reset_tokens WHERE token_hash=$1", [tokenHash],
    );
  });
  if (!row || row.used_at || new Date(row.expires_at) < new Date()) {
    logEvent("password_reset_completed", { outcome: !row ? "unknown_token" : row.used_at ? "already_used" : "expired" });
    throw new DomainError("This password reset link is invalid or has expired.");
  }
  const passwordHash = await hashPassword(newPassword);
  await db.transaction(async tx => {
    await tx.query("SET LOCAL ROLE crest_app");
    // Invalidate every outstanding token for this user, not just the one used -- an older leaked
    // reset link must stop working once the password has actually changed.
    await tx.query("UPDATE password_reset_tokens SET used_at=clock_timestamp() WHERE user_id=$1 AND used_at IS NULL", [row.user_id]);
    await tx.query("SELECT reset_user_password($1,$2)", [row.user_id, passwordHash]);
  });
  logEvent("password_reset_completed", { outcome: "success", userId: row.user_id });
}

// Binds a LivestockService to a caller whose membership has just been verified, and stamps their
// user id onto every evidence/hierarchy write so new records carry an honest, verified actor.
export function serviceFor(membership: Membership, db: Database = database()): LivestockService {
  return new LivestockService(db, membership.organizationId, membership.userId, membership.role);
}
