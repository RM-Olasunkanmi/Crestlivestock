"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { ZodError } from "zod";
import { signupSchema, loginSchema, orgNameSchema, orgSlugSchema, inviteSchema, membershipUpdateSchema, passwordResetRequestSchema, passwordResetSchema } from "../domain/auth";
import { AuthError, authenticate, clearSession, createAccount, createAccountOrganization, currentUser, requestPasswordReset, requireCapability, requireMembership, resetPassword, serviceFor, setActiveOrganization, startSession } from "../server/auth";
import { DomainError } from "../server/livestock";
import { logActionFailure } from "../server/observability";

// Best-effort origin for the link in a reset email; falls back to localhost in contexts without a
// request (e.g. tests). Never trusted for anything security-sensitive -- the token itself is what
// actually authorizes the reset, not this URL.
async function appOrigin(): Promise<string> {
  try {
    const h = await headers();
    const host = h.get("host") ?? "localhost:3000";
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  } catch { return "http://localhost:3000"; }
}

export type FormState = { error: string; values?: Record<string, string>; attempt?: number };
const text = (data: FormData, key: string) => { const v = data.get(key); return typeof v === "string" ? v : ""; };

function describe(error: unknown): string {
  if (typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string" && error.digest.startsWith("NEXT_REDIRECT")) throw error;
  if (error instanceof ZodError) return error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ");
  if (error instanceof AuthError) return error.message;
  if (error instanceof DomainError) return error.message;
  const requestId = logActionFailure("auth", error);
  return `Unable to complete this request (ref: ${requestId}). Check the server configuration and database connection.`;
}

export async function signupAction(_state: FormState, data: FormData): Promise<FormState> {
  try {
    const v = signupSchema.parse({ email: text(data, "email"), password: text(data, "password"), organizationName: text(data, "organizationName"), organizationSlug: text(data, "organizationSlug") });
    const account = await createAccount(v.email, v.password, v.organizationName, v.organizationSlug);
    await startSession(account.userId, account.organizationId);
  } catch (error) { return { error: describe(error) }; }
  revalidatePath("/", "layout");
  redirect("/");
}

export async function loginAction(_state: FormState, data: FormData): Promise<FormState> {
  try {
    const v = loginSchema.parse({ email: text(data, "email"), password: text(data, "password") });
    const { userId } = await authenticate(v.email, v.password);
    await startSession(userId, null);
  } catch (error) { return { error: describe(error) }; }
  redirect("/organizations");
}

export async function requestPasswordResetAction(_state: FormState, data: FormData): Promise<FormState> {
  const GENERIC = { error: "", values: { sent: "1" } };
  try {
    const v = passwordResetRequestSchema.parse({ email: text(data, "email") });
    await requestPasswordReset(v.email, `${await appOrigin()}/reset-password/`);
  } catch (error) {
    if (error instanceof ZodError) return { error: describe(error) };
    logActionFailure("password-reset-request", error);
  }
  // Same response whether the email existed, was rate limited, or a token was actually sent.
  return GENERIC;
}

export async function resetPasswordAction(_state: FormState, data: FormData): Promise<FormState> {
  try {
    const v = passwordResetSchema.parse({ token: text(data, "token"), password: text(data, "password") });
    await resetPassword(v.token, v.password);
  } catch (error) { return { error: describe(error) }; }
  redirect("/login");
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}

export async function selectOrganizationAction(data: FormData) {
  const organizationId = text(data, "organizationId");
  await requireMembership(organizationId); // fails closed if not an active member
  await setActiveOrganization(organizationId);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function createOrganizationAction(_state: FormState, data: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) return { error: "Sign in required" };
  let organizationId: string;
  try {
    const name = orgNameSchema.parse(text(data, "organizationName"));
    const slug = orgSlugSchema.parse(text(data, "organizationSlug"));
    organizationId = await createAccountOrganization(user.userId, name, slug);
  } catch (error) { return { error: describe(error) }; }
  await setActiveOrganization(organizationId);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function inviteAction(_state: FormState, data: FormData): Promise<FormState> {
  const values = { email: text(data, "email"), role: text(data, "role") };
  try {
    const user = await currentUser();
    if (!user?.organizationId) return { error: "Sign in required" };
    const membership = await requireCapability(user.organizationId, "membership.manage");
    const v = inviteSchema.parse({ email: text(data, "email"), role: text(data, "role") });
    await serviceFor(membership).invite(v, membership.role);
  } catch (error) { return { error: describe(error), values, attempt: (_state.attempt ?? 0) + 1 }; }
  revalidatePath("/organizations/members");
  return { error: "" };
}

export async function updateMembershipAction(_state: FormState, data: FormData): Promise<FormState> {
  const values = { role: text(data, "role"), status: text(data, "status") };
  try {
    const user = await currentUser();
    if (!user?.organizationId) return { error: "Sign in required" };
    const membership = await requireCapability(user.organizationId, "membership.manage");
    const roleValue = text(data, "role"); const statusValue = text(data, "status");
    const v = membershipUpdateSchema.parse({ membershipId: text(data, "membershipId"), role: roleValue || undefined, status: statusValue || undefined });
    await serviceFor(membership).updateMembership(v, membership.role, membership.userId);
  } catch (error) { return { error: describe(error), values, attempt: (_state.attempt ?? 0) + 1 }; }
  revalidatePath("/organizations/members");
  return { error: "" };
}
