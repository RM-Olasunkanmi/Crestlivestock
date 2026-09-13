import { describe, expect, it } from "vitest";
import { canManageMembership, emailSchema, orgSlugSchema, passwordResetRequestSchema, passwordResetSchema, passwordSchema, roleHasCapability, roles, signupSchema } from "../src/domain/auth";

describe("password reset schemas", () => {
  it("requires a valid email for a reset request", () => {
    expect(passwordResetRequestSchema.safeParse({ email: "user@example.com" }).success).toBe(true);
    expect(passwordResetRequestSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });
  it("requires a plausible token and a valid new password", () => {
    expect(passwordResetSchema.safeParse({ token: "a".repeat(32), password: "correct-horse-battery" }).success).toBe(true);
    expect(passwordResetSchema.safeParse({ token: "short", password: "correct-horse-battery" }).success).toBe(false);
    expect(passwordResetSchema.safeParse({ token: "a".repeat(32), password: "short" }).success).toBe(false);
  });
});

describe("auth domain", () => {
  it("grants hierarchy.write only to owner/manager", () => {
    expect(roleHasCapability("owner", "hierarchy.write")).toBe(true);
    expect(roleHasCapability("manager", "hierarchy.write")).toBe(true);
    for (const role of ["supervisor", "field_worker", "viewer"] as const) expect(roleHasCapability(role, "hierarchy.write")).toBe(false);
  });
  it("grants evidence.write to everyone except viewer", () => {
    for (const role of roles) expect(roleHasCapability(role, "evidence.write")).toBe(role !== "viewer");
  });
  it("grants membership.manage only to owner/manager", () => {
    expect(roleHasCapability("owner", "membership.manage")).toBe(true);
    expect(roleHasCapability("manager", "membership.manage")).toBe(true);
    expect(roleHasCapability("supervisor", "membership.manage")).toBe(false);
  });
  it("lets owner manage anyone, including other owners and managers", () => {
    for (const target of roles) expect(canManageMembership("owner", target)).toBe(true);
  });
  it("prevents a manager from managing owners or other managers", () => {
    expect(canManageMembership("manager", "owner")).toBe(false);
    expect(canManageMembership("manager", "manager")).toBe(false);
    expect(canManageMembership("manager", "supervisor")).toBe(true);
    expect(canManageMembership("manager", "field_worker")).toBe(true);
    expect(canManageMembership("manager", "viewer")).toBe(true);
  });
  it("prevents supervisors/field workers/viewers from managing anyone", () => {
    for (const acting of ["supervisor", "field_worker", "viewer"] as const) for (const target of roles) expect(canManageMembership(acting, target)).toBe(false);
  });
  it("rejects weak passwords and malformed emails/slugs", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("longenoughpassword").success).toBe(true);
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
    expect(emailSchema.safeParse("owner@example.com").success).toBe(true);
    expect(orgSlugSchema.safeParse("Not_Valid").success).toBe(false);
    expect(orgSlugSchema.safeParse("valid-slug-1").success).toBe(true);
  });
  it("rejects a signup payload with an unknown field (strict schema)", () => {
    const base = { email: "a@example.com", password: "longenoughpassword", organizationName: "Acme", organizationSlug: "acme" };
    expect(signupSchema.safeParse(base).success).toBe(true);
    expect(signupSchema.safeParse({ ...base, organizationId: "forged-id" }).success).toBe(false);
  });
});
