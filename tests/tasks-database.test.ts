import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { embeddedDatabase, postgresDatabase, type Database } from "../src/server/database";
import { migrate } from "../src/server/migrations";
import { AuthorizationError, DomainError, LivestockService } from "../src/server/livestock";
import { TaskService } from "../src/server/tasks";
import { createAccount, serviceFor } from "../src/server/auth";
import type { Role } from "../src/domain/auth";

let db: Database;
const email = () => `user-${crypto.randomUUID()}@example.com`;
const password = "correct-horse-battery-staple";
const org = (name = "Org") => createAccount(email(), password, name, `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${crypto.randomUUID().slice(0, 8)}`, db);

async function memberEmail(userId: string) {
  return (await db.query<{ email: string }>("SELECT email FROM users WHERE id=$1", [userId]))[0].email;
}

async function invite(ownerService: LivestockService, ownerRole: Role, userId: string, role: Role) {
  return ownerService.invite({ email: await memberEmail(userId), role }, ownerRole);
}

const code = (prefix: string) => `${prefix}${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

async function hierarchy(ownerService: LivestockService) {
  const farm = await ownerService.createFarm({ name: "Farm", code: code("F"), status: "active" });
  const zone = await ownerService.createZone({ farmId: farm.id, name: "Zone", code: code("Z") });
  const pen = await ownerService.createPen({ zoneId: zone.id, name: "Pen", code: code("P"), species: "Chicken" });
  return { farm, zone, pen };
}

const taskInput = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: crypto.randomUUID(), farmId: "", zoneId: null, penId: null, title: "Inspect fans", instructions: "",
  taskType: "inspection", priority: "normal", dueAt: null, assignedToUserId: null, ...overrides,
});

describe("task domain + field observations (real database)", () => {
  beforeAll(async () => {
    db = process.env.TEST_DATABASE_URL ? postgresDatabase(process.env.TEST_DATABASE_URL) : embeddedDatabase();
    await migrate(db);
  });
  afterAll(async () => { await db?.close(); });

  it("owner creates a task scoped to farm/zone/pen and it is retrievable", async () => {
    const owner = await org();
    const ownerService = serviceFor({ ...owner, role: "owner" }, db);
    const { farm, zone, pen } = await hierarchy(ownerService);
    const tasks = new TaskService(db, owner.organizationId, owner.userId);
    const task = await tasks.create(taskInput({ farmId: farm.id, zoneId: zone.id, penId: pen.id }));
    expect(task.status).toBe("open");
    expect(task.created_by_user_id).toBe(owner.userId);
    const { task: detail } = await tasks.detail(task.id);
    expect(detail.id).toBe(task.id);
    expect(detail.farm_name).toBe("Farm");
  });

  it("rejects a zone that belongs to a different farm", async () => {
    const owner = await org();
    const ownerService = serviceFor({ ...owner, role: "owner" }, db);
    const { zone: zoneA } = await hierarchy(ownerService);
    const otherFarm = await ownerService.createFarm({ name: "Farm B", code: code("FB"), status: "active" });
    const tasks = new TaskService(db, owner.organizationId, owner.userId);
    await expect(tasks.create(taskInput({ farmId: otherFarm.id, zoneId: zoneA.id }))).rejects.toThrow(DomainError);
  });

  it("rejects a pen that belongs to a different zone", async () => {
    const owner = await org();
    const ownerService = serviceFor({ ...owner, role: "owner" }, db);
    const { farm, zone } = await hierarchy(ownerService);
    const otherZone = await ownerService.createZone({ farmId: farm.id, name: "Zone B", code: code("ZB") });
    const otherPen = await ownerService.createPen({ zoneId: otherZone.id, name: "Pen B", code: code("PB"), species: "Chicken" });
    const tasks = new TaskService(db, owner.organizationId, owner.userId);
    await expect(tasks.create(taskInput({ farmId: farm.id, zoneId: zone.id, penId: otherPen.id }))).rejects.toThrow(DomainError);
  });

  it("assigns only an active operational member of the same organization", async () => {
    const owner = await org();
    const ownerService = serviceFor({ ...owner, role: "owner" }, db);
    const { farm } = await hierarchy(ownerService);
    const worker = await org("Worker Org");
    await invite(ownerService, "owner", worker.userId, "field_worker");
    const tasks = new TaskService(db, owner.organizationId, owner.userId);
    const task = await tasks.create(taskInput({ farmId: farm.id, assignedToUserId: worker.userId }));
    expect(task.status).toBe("assigned");
    expect(task.assigned_to_user_id).toBe(worker.userId);
  });

  it("rejects assigning a user from a different organization", async () => {
    const owner = await org();
    const ownerService = serviceFor({ ...owner, role: "owner" }, db);
    const { farm } = await hierarchy(ownerService);
    const stranger = await org("Stranger Org");
    const tasks = new TaskService(db, owner.organizationId, owner.userId);
    await expect(tasks.create(taskInput({ farmId: farm.id, assignedToUserId: stranger.userId }))).rejects.toThrow(DomainError);
  });

  it("rejects assigning a suspended or revoked member", async () => {
    const owner = await org();
    const ownerService = serviceFor({ ...owner, role: "owner" }, db);
    const { farm } = await hierarchy(ownerService);
    const worker = await org("Susp Org");
    const membership = await invite(ownerService, "owner", worker.userId, "field_worker");
    await ownerService.updateMembership({ membershipId: membership.id, status: "suspended" }, "owner", owner.userId);
    const tasks = new TaskService(db, owner.organizationId, owner.userId);
    await expect(tasks.create(taskInput({ farmId: farm.id, assignedToUserId: worker.userId }))).rejects.toThrow(DomainError);
    await ownerService.updateMembership({ membershipId: membership.id, status: "revoked" }, "owner", owner.userId);
    await expect(tasks.create(taskInput({ farmId: farm.id, assignedToUserId: worker.userId }))).rejects.toThrow(DomainError);
  });

  it("rejects assigning a viewer (read-only members are not operational actors)", async () => {
    const owner = await org();
    const ownerService = serviceFor({ ...owner, role: "owner" }, db);
    const { farm } = await hierarchy(ownerService);
    const viewer = await org("Viewer Org");
    await invite(ownerService, "owner", viewer.userId, "viewer");
    const tasks = new TaskService(db, owner.organizationId, owner.userId);
    await expect(tasks.create(taskInput({ farmId: farm.id, assignedToUserId: viewer.userId }))).rejects.toThrow(DomainError);
  });

  it("enforces documented status transitions and rejects nonsense jumps", async () => {
    const owner = await org();
    const ownerService = serviceFor({ ...owner, role: "owner" }, db);
    const { farm } = await hierarchy(ownerService);
    const worker = await org("Trans Org");
    await invite(ownerService, "owner", worker.userId, "field_worker");
    const ownerTasks = new TaskService(db, owner.organizationId, owner.userId);
    const task = await ownerTasks.create(taskInput({ farmId: farm.id, assignedToUserId: worker.userId }));
    const workerTasks = new TaskService(db, owner.organizationId, worker.userId);

    await expect(workerTasks.transition({ id: task.id, status: "completed", note: "" })).rejects.toThrow(DomainError);
    const started = await workerTasks.transition({ id: task.id, status: "in_progress", note: "" });
    expect(started.started_at).not.toBeNull();
    const completed = await workerTasks.transition({ id: task.id, status: "completed", note: "All fans working" });
    expect(completed.status).toBe("completed");
    expect(completed.completed_by_user_id).toBe(worker.userId);
    await expect(workerTasks.transition({ id: task.id, status: "in_progress", note: "" })).rejects.toThrow(DomainError);
    await expect(ownerTasks.transition({ id: task.id, status: "cancelled", note: "too late" })).rejects.toThrow(DomainError);
  });

  it("requires a reason to block or cancel", async () => {
    const owner = await org();
    const ownerService = serviceFor({ ...owner, role: "owner" }, db);
    const { farm } = await hierarchy(ownerService);
    const tasks = new TaskService(db, owner.organizationId, owner.userId);
    const task = await tasks.create(taskInput({ farmId: farm.id, assignedToUserId: owner.userId }));
    await tasks.transition({ id: task.id, status: "in_progress", note: "" });
    await expect(tasks.transition({ id: task.id, status: "blocked", note: "" })).rejects.toThrow();
    const blocked = await tasks.transition({ id: task.id, status: "blocked", note: "Waiting on parts" });
    expect(blocked.status).toBe("blocked");
  });

  it("derives overdue from due_at and status rather than a stored flag", async () => {
    const owner = await org();
    const ownerService = serviceFor({ ...owner, role: "owner" }, db);
    const { farm } = await hierarchy(ownerService);
    const tasks = new TaskService(db, owner.organizationId, owner.userId);
    const past = new Date(Date.now() - 60_000).toISOString();
    const task = await tasks.create(taskInput({ farmId: farm.id, dueAt: past }));
    const [row] = await tasks.list({ view: "overdue" });
    expect(row?.id).toBe(task.id);
    await tasks.assign({ id: task.id, assignedToUserId: owner.userId });
    await tasks.transition({ id: task.id, status: "in_progress", note: "" });
    await tasks.transition({ id: task.id, status: "completed", note: "" });
    const overdueAfter = await tasks.list({ view: "overdue" });
    expect(overdueAfter.some(t => t.id === task.id)).toBe(false);
  });

  describe("authorization", () => {
    it("viewer cannot create a task", async () => {
      const owner = await org();
      const ownerService = serviceFor({ ...owner, role: "owner" }, db);
      const { farm } = await hierarchy(ownerService);
      const viewer = await org("Viewer Org 2");
      await invite(ownerService, "owner", viewer.userId, "viewer");
      const viewerTasks = new TaskService(db, owner.organizationId, viewer.userId);
      await expect(viewerTasks.create(taskInput({ farmId: farm.id }))).rejects.toThrow(AuthorizationError);
    });

    it("field worker cannot create or assign tasks at all", async () => {
      const owner = await org();
      const ownerService = serviceFor({ ...owner, role: "owner" }, db);
      const { farm } = await hierarchy(ownerService);
      const worker = await org("FW Org");
      const worker2 = await org("FW Org 2");
      await invite(ownerService, "owner", worker.userId, "field_worker");
      await invite(ownerService, "owner", worker2.userId, "field_worker");
      const workerTasks = new TaskService(db, owner.organizationId, worker.userId);
      await expect(workerTasks.create(taskInput({ farmId: farm.id, assignedToUserId: worker2.userId }))).rejects.toThrow(AuthorizationError);
    });

    it("supervisor can create and assign tasks", async () => {
      const owner = await org();
      const ownerService = serviceFor({ ...owner, role: "owner" }, db);
      const { farm } = await hierarchy(ownerService);
      const supervisor = await org("Sup Org");
      const worker = await org("Sup Worker Org");
      await invite(ownerService, "owner", supervisor.userId, "supervisor");
      await invite(ownerService, "owner", worker.userId, "field_worker");
      const supTasks = new TaskService(db, owner.organizationId, supervisor.userId);
      const task = await supTasks.create(taskInput({ farmId: farm.id, assignedToUserId: worker.userId }));
      expect(task.assigned_to_user_id).toBe(worker.userId);
    });

    it("a worker can start their own assigned task but not another worker's task", async () => {
      const owner = await org();
      const ownerService = serviceFor({ ...owner, role: "owner" }, db);
      const { farm } = await hierarchy(ownerService);
      const workerA = await org("A Org");
      const workerB = await org("B Org");
      await invite(ownerService, "owner", workerA.userId, "field_worker");
      await invite(ownerService, "owner", workerB.userId, "field_worker");
      const ownerTasks = new TaskService(db, owner.organizationId, owner.userId);
      const task = await ownerTasks.create(taskInput({ farmId: farm.id, assignedToUserId: workerA.userId }));
      const workerBTasks = new TaskService(db, owner.organizationId, workerB.userId);
      await expect(workerBTasks.transition({ id: task.id, status: "in_progress", note: "" })).rejects.toThrow(AuthorizationError);
      await expect(workerBTasks.detail(task.id)).rejects.toThrow(AuthorizationError);
      const workerATasks = new TaskService(db, owner.organizationId, workerA.userId);
      await expect(workerATasks.transition({ id: task.id, status: "in_progress", note: "" })).resolves.toMatchObject({ status: "in_progress" });
    });

    it("a worker can add an observation to their own assigned task", async () => {
      const owner = await org();
      const ownerService = serviceFor({ ...owner, role: "owner" }, db);
      const { farm, zone, pen } = await hierarchy(ownerService);
      const worker = await org("Obs Org");
      await invite(ownerService, "owner", worker.userId, "field_worker");
      const ownerTasks = new TaskService(db, owner.organizationId, owner.userId);
      const task = await ownerTasks.create(taskInput({ farmId: farm.id, zoneId: zone.id, penId: pen.id, assignedToUserId: worker.userId }));
      const workerTasks = new TaskService(db, owner.organizationId, worker.userId);
      await workerTasks.transition({ id: task.id, status: "in_progress", note: "" });
      const observation = await workerTasks.observe({
        id: crypto.randomUUID(), farmId: farm.id, zoneId: zone.id, penId: pen.id, taskId: task.id,
        category: "equipment", severity: "concern", note: "Fan 3 is not running", observedAt: new Date().toISOString(),
      });
      expect(observation.created_by_user_id).toBe(worker.userId);
      const { observations } = await ownerTasks.detail(task.id);
      expect(observations).toHaveLength(1);
      expect(observations[0].note).toBe("Fan 3 is not running");
    });

    it("a manager can override and complete a task not assigned to them", async () => {
      const owner = await org();
      const ownerService = serviceFor({ ...owner, role: "owner" }, db);
      const { farm } = await hierarchy(ownerService);
      const manager = await org("Mgr Org");
      const worker = await org("Mgr Worker Org");
      await invite(ownerService, "owner", manager.userId, "manager");
      await invite(ownerService, "owner", worker.userId, "field_worker");
      const managerTasks = new TaskService(db, owner.organizationId, manager.userId);
      const task = await managerTasks.create(taskInput({ farmId: farm.id, assignedToUserId: worker.userId }));
      await managerTasks.transition({ id: task.id, status: "in_progress", note: "override start" });
      const completed = await managerTasks.transition({ id: task.id, status: "completed", note: "finished for the worker" });
      expect(completed.completed_by_user_id).toBe(manager.userId);
    });

    it("a task in one organization is completely invisible to another organization", async () => {
      const owner = await org();
      const ownerService = serviceFor({ ...owner, role: "owner" }, db);
      const { farm } = await hierarchy(ownerService);
      const ownerTasks = new TaskService(db, owner.organizationId, owner.userId);
      const task = await ownerTasks.create(taskInput({ farmId: farm.id }));
      const stranger = await org("Isolated Org");
      const strangerTasks = new TaskService(db, stranger.organizationId, stranger.userId);
      await expect(strangerTasks.detail(task.id)).rejects.toThrow(DomainError);
      await expect(strangerTasks.transition({ id: task.id, status: "in_progress", note: "" })).rejects.toThrow(DomainError);
    });
  });

  describe("field observations", () => {
    it("rejects an observation whose scope does not match its linked task", async () => {
      const owner = await org();
      const ownerService = serviceFor({ ...owner, role: "owner" }, db);
      const { farm, zone, pen } = await hierarchy(ownerService);
      const otherZone = await ownerService.createZone({ farmId: farm.id, name: "Other Zone", code: code("OZ") });
      const tasks = new TaskService(db, owner.organizationId, owner.userId);
      const task = await tasks.create(taskInput({ farmId: farm.id, zoneId: zone.id, penId: pen.id, assignedToUserId: owner.userId }));
      await tasks.transition({ id: task.id, status: "in_progress", note: "" });
      await expect(tasks.observe({
        id: crypto.randomUUID(), farmId: farm.id, zoneId: otherZone.id, penId: null, taskId: task.id,
        category: "general", severity: null, note: "Mismatched scope", observedAt: new Date().toISOString(),
      })).rejects.toThrow(DomainError);
    });

    it("rejects an observation linked to a task in another organization", async () => {
      const owner = await org();
      const ownerService = serviceFor({ ...owner, role: "owner" }, db);
      const { farm } = await hierarchy(ownerService);
      const tasks = new TaskService(db, owner.organizationId, owner.userId);
      const task = await tasks.create(taskInput({ farmId: farm.id, assignedToUserId: owner.userId }));
      const stranger = await org("Cross Org");
      const strangerService = serviceFor({ ...stranger, role: "owner" }, db);
      const strangerFarm = (await hierarchy(strangerService)).farm;
      const strangerTasks = new TaskService(db, stranger.organizationId, stranger.userId);
      await expect(strangerTasks.observe({
        id: crypto.randomUUID(), farmId: strangerFarm.id, zoneId: null, penId: null, taskId: task.id,
        category: "general", severity: null, note: "Forged cross-tenant task id", observedAt: new Date().toISOString(),
      })).rejects.toThrow(DomainError);
    });

    it("preserves chronological order of multiple observations on one task", async () => {
      const owner = await org();
      const ownerService = serviceFor({ ...owner, role: "owner" }, db);
      const { farm } = await hierarchy(ownerService);
      const tasks = new TaskService(db, owner.organizationId, owner.userId);
      const task = await tasks.create(taskInput({ farmId: farm.id, assignedToUserId: owner.userId }));
      await tasks.transition({ id: task.id, status: "in_progress", note: "" });
      const t0 = Date.now() - 20_000;
      await tasks.observe({ id: crypto.randomUUID(), farmId: farm.id, zoneId: null, penId: null, taskId: task.id, category: "general", severity: null, note: "First", observedAt: new Date(t0).toISOString() });
      await tasks.observe({ id: crypto.randomUUID(), farmId: farm.id, zoneId: null, penId: null, taskId: task.id, category: "general", severity: null, note: "Second", observedAt: new Date(t0 + 5000).toISOString() });
      await tasks.observe({ id: crypto.randomUUID(), farmId: farm.id, zoneId: null, penId: null, taskId: task.id, category: "general", severity: null, note: "Third", observedAt: new Date(t0 + 10000).toISOString() });
      const { observations } = await tasks.detail(task.id);
      expect(observations.map(o => o.note)).toEqual(["First", "Second", "Third"]);
    });
  });
});
