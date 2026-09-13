import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { embeddedDatabase, postgresDatabase, type Database } from "../src/server/database";
import { migrate } from "../src/server/migrations";
import { AuthorizationError, DomainError, LivestockService } from "../src/server/livestock";
import {
  AuthError, authenticate, createAccount, createAccountOrganization, hashPassword,
  listMemberships, serviceFor, verifyActiveMembership, verifyPassword,
} from "../src/server/auth";
import { seedDevAdmin } from "../src/server/seed";

let db: Database;
const email = () => `user-${crypto.randomUUID()}@example.com`;
const password = "correct-horse-battery-staple";

describe("password hashing", () => {
  it("round-trips and rejects the wrong password", async () => {
    const hash = await hashPassword(password);
    expect(await verifyPassword(password, hash)).toBe(true);
    expect(await verifyPassword("something-else-entirely", hash)).toBe(false);
  });
  it("produces a different hash (and salt) for the same password each time", async () => {
    const [a, b] = await Promise.all([hashPassword(password), hashPassword(password)]);
    expect(a).not.toBe(b);
  });
});

describe("identity, membership and authorization boundary", () => {
  beforeAll(async () => {
    db = process.env.TEST_DATABASE_URL ? postgresDatabase(process.env.TEST_DATABASE_URL) : embeddedDatabase();
    await migrate(db);
  });
  afterAll(async () => { await db?.close(); });

  it("signup creates a user, a fresh organization and an active owner membership", async () => {
    const mail = email();
    const account = await createAccount(mail, password, "Acme Farms", `acme-${crypto.randomUUID().slice(0, 8)}`, db);
    const role = await verifyActiveMembership(db, account.userId, account.organizationId);
    expect(role).toBe("owner");
  });

  it("rejects signup with an email already in use", async () => {
    const mail = email();
    await createAccount(mail, password, "Org A", `org-a-${crypto.randomUUID().slice(0, 8)}`, db);
    await expect(createAccount(mail, "different-password-1", "Org B", `org-b-${crypto.randomUUID().slice(0, 8)}`, db)).rejects.toThrow(DomainError);
  });

  it("authenticate succeeds only with the correct password and never leaks which part was wrong", async () => {
    const mail = email();
    await createAccount(mail, password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    await expect(authenticate(mail, password, db)).resolves.toMatchObject({});
    await expect(authenticate(mail, "wrong-password-here", db)).rejects.toThrow("Invalid email or password");
    await expect(authenticate("no-such-account@example.com", password, db)).rejects.toThrow("Invalid email or password");
  });

  it("locks out an email after repeated failed attempts, database-backed, without a disabled UI button", async () => {
    const mail = email();
    await createAccount(mail, password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    for (let i = 0; i < 10; i++) await expect(authenticate(mail, "wrong-password", db)).rejects.toThrow("Invalid email or password");
    // The 11th attempt is refused as a lockout, even with the correct password -- the real
    // credential is never compared once the threshold is reached.
    await expect(authenticate(mail, password, db)).rejects.toThrow("Too many failed sign-in attempts");
    // A different, unrelated email is never affected by another email's lockout.
    const other = email();
    await createAccount(other, password, "Org2", `org2-${crypto.randomUUID().slice(0, 8)}`, db);
    await expect(authenticate(other, password, db)).resolves.toMatchObject({});
  });

  it("fails closed for anonymous access: no membership row means no role", async () => {
    const mail = email();
    const account = await createAccount(mail, password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    const otherOrgAccount = await createAccount(email(), password, "Other Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    // The first user has no membership at all in the second user's organization (cross-tenant).
    await expect(verifyActiveMembership(db, account.userId, otherOrgAccount.organizationId)).rejects.toThrow(AuthError);
    // A wholly unknown user id (e.g. a forged/leaked id) resolves to nothing, not a default role.
    await expect(verifyActiveMembership(db, crypto.randomUUID(), account.organizationId)).rejects.toThrow(AuthError);
  });

  it("revoked and suspended members cannot pass membership verification", async () => {
    const owner = await createAccount(email(), password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    const worker = await createAccount(email(), password, "Worker Org", `worker-org-${crypto.randomUUID().slice(0, 8)}`, db);
    const ownerService = serviceFor({ userId: owner.userId, organizationId: owner.organizationId, role: "owner" }, db);
    const membership = await ownerService.invite({ email: (await db.query<{ email: string }>("SELECT email FROM users WHERE id=$1", [worker.userId]))[0].email, role: "field_worker" }, "owner");
    expect(await verifyActiveMembership(db, worker.userId, owner.organizationId)).toBe("field_worker");

    await ownerService.updateMembership({ membershipId: membership.id, status: "suspended" }, "owner", owner.userId);
    await expect(verifyActiveMembership(db, worker.userId, owner.organizationId)).rejects.toThrow(AuthError);

    await ownerService.updateMembership({ membershipId: membership.id, status: "revoked" }, "owner", owner.userId);
    await expect(verifyActiveMembership(db, worker.userId, owner.organizationId)).rejects.toThrow(AuthError);
  });

  it("a forged organization id from a browser cannot be used to access another tenant's farms", async () => {
    const a = await createAccount(email(), password, "Org A", `org-a-${crypto.randomUUID().slice(0, 8)}`, db);
    const b = await createAccount(email(), password, "Org B", `org-b-${crypto.randomUUID().slice(0, 8)}`, db);
    const serviceA = serviceFor({ userId: a.userId, organizationId: a.organizationId, role: "owner" }, db);
    const farm = await serviceA.createFarm({ name: "Farm A", code: "FARM-A", status: "active" });
    // Even if user B's session were tricked into carrying organization A's id, verifyActiveMembership
    // (the sole trust boundary) rejects it because there is no membership row for B in org A.
    await expect(verifyActiveMembership(db, b.userId, a.organizationId)).rejects.toThrow(AuthError);
    // And a service scoped to B's own organization simply cannot see A's farm at all (RLS).
    const serviceB = serviceFor({ userId: b.userId, organizationId: b.organizationId, role: "owner" }, db);
    await expect(serviceB.farm(farm.id)).rejects.toThrow("not found");
  });

  it("viewer cannot write hierarchy or evidence, but can read", async () => {
    const owner = await createAccount(email(), password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    const viewerAccount = await createAccount(email(), password, "Viewer Org", `v-org-${crypto.randomUUID().slice(0, 8)}`, db);
    const ownerService = serviceFor({ userId: owner.userId, organizationId: owner.organizationId, role: "owner" }, db);
    const viewerEmail = (await db.query<{ email: string }>("SELECT email FROM users WHERE id=$1", [viewerAccount.userId]))[0].email;
    await ownerService.invite({ email: viewerEmail, role: "viewer" }, "owner");
    const viewerService = serviceFor({ userId: viewerAccount.userId, organizationId: owner.organizationId, role: "viewer" }, db);

    await expect(viewerService.createFarm({ name: "Nope", code: "NOPE", status: "active" })).rejects.toThrow(AuthorizationError);
    await expect(viewerService.farms()).resolves.toEqual([]);
    const farm = await ownerService.createFarm({ name: "Farm", code: "FARM", status: "active" });
    const zone = await ownerService.createZone({ farmId: farm.id, name: "Zone", code: "ZONE" });
    const pen = await ownerService.createPen({ zoneId: zone.id, name: "Pen", code: "PEN", species: "Chicken" });
    await expect(viewerService.recordEvent({ id: crypto.randomUUID(), penId: pen.id, eventType: "opening_balance", quantity: 10, occurredAt: new Date().toISOString(), source: "test" })).rejects.toThrow(AuthorizationError);
    await expect(viewerService.pen(pen.id)).resolves.toMatchObject({ expected: 0 });
  });

  it("field worker can record evidence but cannot create hierarchy or manage members", async () => {
    const owner = await createAccount(email(), password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    const workerAccount = await createAccount(email(), password, "Worker Org", `w-org-${crypto.randomUUID().slice(0, 8)}`, db);
    const ownerService = serviceFor({ userId: owner.userId, organizationId: owner.organizationId, role: "owner" }, db);
    const workerEmail = (await db.query<{ email: string }>("SELECT email FROM users WHERE id=$1", [workerAccount.userId]))[0].email;
    await ownerService.invite({ email: workerEmail, role: "field_worker" }, "owner");
    const workerService = serviceFor({ userId: workerAccount.userId, organizationId: owner.organizationId, role: "field_worker" }, db);

    await expect(workerService.createFarm({ name: "Nope", code: "NOPE", status: "active" })).rejects.toThrow(AuthorizationError);
    const farm = await ownerService.createFarm({ name: "Farm", code: "FARM", status: "active" });
    const zone = await ownerService.createZone({ farmId: farm.id, name: "Zone", code: "ZONE" });
    const pen = await ownerService.createPen({ zoneId: zone.id, name: "Pen", code: "PEN", species: "Chicken" });
    const event = await workerService.recordEvent({ id: crypto.randomUUID(), penId: pen.id, eventType: "opening_balance", quantity: 50, occurredAt: new Date().toISOString(), source: "field" });
    expect(event.created_by_user_id).toBe(workerAccount.userId);
  });

  it("a manager cannot elevate themselves or manage another manager or the owner", async () => {
    const owner = await createAccount(email(), password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    const managerAccount = await createAccount(email(), password, "Mgr Org", `m-org-${crypto.randomUUID().slice(0, 8)}`, db);
    const otherManagerAccount = await createAccount(email(), password, "Mgr Org 2", `m2-org-${crypto.randomUUID().slice(0, 8)}`, db);
    const ownerService = serviceFor({ userId: owner.userId, organizationId: owner.organizationId, role: "owner" }, db);
    const managerEmail = (await db.query<{ email: string }>("SELECT email FROM users WHERE id=$1", [managerAccount.userId]))[0].email;
    const otherManagerEmail = (await db.query<{ email: string }>("SELECT email FROM users WHERE id=$1", [otherManagerAccount.userId]))[0].email;
    await ownerService.invite({ email: managerEmail, role: "manager" }, "owner");
    const otherManagerMembership = await ownerService.invite({ email: otherManagerEmail, role: "manager" }, "owner");
    const managerService = serviceFor({ userId: managerAccount.userId, organizationId: owner.organizationId, role: "manager" }, db);

    await expect(managerService.invite({ email: email(), role: "owner" }, "manager")).rejects.toThrow(DomainError);
    await expect(managerService.updateMembership({ membershipId: otherManagerMembership.id, status: "revoked" }, "manager", managerAccount.userId)).rejects.toThrow(DomainError);
  });

  it("nobody can change their own membership through the management API", async () => {
    const owner = await createAccount(email(), password, "Org", `org-${crypto.randomUUID().slice(0, 8)}`, db);
    const ownerService = serviceFor({ userId: owner.userId, organizationId: owner.organizationId, role: "owner" }, db);
    const [ownMembership] = await ownerService.listMembers();
    await expect(ownerService.updateMembership({ membershipId: ownMembership.id, role: "viewer" }, "owner", owner.userId)).rejects.toThrow("own membership");
  });

  it("listMemberships never returns another user's organizations", async () => {
    const a = await createAccount(email(), password, "Org A", `org-a-${crypto.randomUUID().slice(0, 8)}`, db);
    const b = await createAccount(email(), password, "Org B", `org-b-${crypto.randomUUID().slice(0, 8)}`, db);
    const membershipsA = await listMemberships(a.userId, db);
    expect(membershipsA.map(m => m.organizationId)).toEqual([a.organizationId]);
    expect(membershipsA.map(m => m.organizationId)).not.toContain(b.organizationId);
  });

  it("a signed-in user can create a second organization and becomes its owner", async () => {
    const user = await createAccount(email(), password, "First Org", `first-${crypto.randomUUID().slice(0, 8)}`, db);
    const secondOrgId = await createAccountOrganization(user.userId, "Second Org", `second-${crypto.randomUUID().slice(0, 8)}`, db);
    expect(secondOrgId).not.toBe(user.organizationId);
    expect(await verifyActiveMembership(db, user.userId, secondOrgId)).toBe("owner");
    const memberships = await listMemberships(user.userId, db);
    expect(memberships.map(m => m.organizationId).sort()).toEqual([user.organizationId, secondOrgId].sort());
  });

  it("demo/internal service instances without a role are unrestricted (preserves pre-auth seed/DEMO behavior)", async () => {
    const org = await createAccount(email(), password, "Legacy-style Org", `legacy-${crypto.randomUUID().slice(0, 8)}`, db);
    const unrestricted = new LivestockService(db, org.organizationId); // no actorRole, like the old demoService()
    await expect(unrestricted.createFarm({ name: "Legacy Farm", code: "LEGACY", status: "active" })).resolves.toMatchObject({ created_by_user_id: null });
  });

  describe("development admin seed (scripts/seed-admin.ts)", () => {
    it("creates a real user with an active owner membership in a fresh organization", async () => {
      const mail = email();
      const slug = `dev-admin-${crypto.randomUUID().slice(0, 8)}`;
      const result = await seedDevAdmin(db, { email: mail, password, organizationName: "Dev Admin Org", organizationSlug: slug });
      expect(result.created).toBe(true);
      expect(await verifyActiveMembership(db, result.userId, result.organizationId)).toBe("owner");
      await expect(authenticate(mail, password, db)).resolves.toMatchObject({ userId: result.userId });
      // The seeded owner can reach every capability an owner needs: hierarchy, evidence and membership.
      const ownerService = serviceFor({ userId: result.userId, organizationId: result.organizationId, role: "owner" }, db);
      const farm = await ownerService.createFarm({ name: "Farm", code: "FARM", status: "active" });
      const zone = await ownerService.createZone({ farmId: farm.id, name: "Zone", code: "ZONE" });
      const pen = await ownerService.createPen({ zoneId: zone.id, name: "Pen", code: "PEN", species: "Chicken" });
      await expect(ownerService.recordEvent({ id: crypto.randomUUID(), penId: pen.id, eventType: "opening_balance", quantity: 10, occurredAt: new Date().toISOString(), source: "test" })).resolves.toMatchObject({ created_by_user_id: result.userId });
      const invitee = await createAccount(email(), password, "Invitee Org", `invitee-${crypto.randomUUID().slice(0, 8)}`, db);
      const inviteeEmail = (await db.query<{ email: string }>("SELECT email FROM users WHERE id=$1", [invitee.userId]))[0].email;
      await expect(ownerService.invite({ email: inviteeEmail, role: "viewer" }, "owner")).resolves.toMatchObject({ role: "viewer" });
    });

    it("is idempotent: rerunning for the same email changes nothing and never duplicates the user", async () => {
      const mail = email();
      const slug = `dev-admin-${crypto.randomUUID().slice(0, 8)}`;
      const first = await seedDevAdmin(db, { email: mail, password, organizationName: "Dev Admin Org", organizationSlug: slug });
      const second = await seedDevAdmin(db, { email: mail, password: "a-completely-different-password", organizationName: "Different Org Name", organizationSlug: `${slug}-other` });
      expect(second.created).toBe(false);
      expect(second.userId).toBe(first.userId);
      expect(second.organizationId).toBe(first.organizationId);
      const [{ count }] = await db.query<{ count: string }>("SELECT count(*)::text AS count FROM users WHERE email=$1", [mail]);
      expect(count).toBe("1");
      // The original password still works; the second call's password was never applied.
      await expect(authenticate(mail, password, db)).resolves.toMatchObject({ userId: first.userId });
    });
  });
});
