import { z } from "zod";
import { roleHasCapability, type Capability, type Role } from "../domain/auth";
import { assignmentSchema, canTransition, observationSchema, scopeSchema, taskFilterSchema, taskSchema, taskUpdateSchema, transitionSchema, type TaskStatus } from "../domain/tasks";
import type { Database, Sql } from "./database";
import { AuthorizationError, DomainError, type Farm, type Zone, type Pen } from "./livestock";

export type Task = {
  id: string; organization_id: string; farm_id: string; zone_id: string | null; pen_id: string | null;
  title: string; instructions: string; task_type: string; priority: string; status: TaskStatus;
  assigned_to_user_id: string | null; created_by_user_id: string; completed_by_user_id: string | null;
  started_at: Date | null; completed_at: Date | null; cancelled_at: Date | null; due_at: Date | null;
  cancellation_reason: string | null; created_at: Date; updated_at: Date;
};
export type TaskView = Task & { farm_name: string; zone_name: string | null; pen_name: string | null; assignee: string | null; creator: string; completer: string | null };
export type Observation = { id: string; task_id: string | null; farm_id: string; zone_id: string | null; pen_id: string | null; category: string; severity: string | null; note: string; observed_at: Date; recorded_at: Date; created_by_user_id: string; author: string };
export type TaskEvent = { id: string; event_type: string; from_status: string | null; to_status: string; note: string; recorded_at: Date; author: string; assignee: string | null; created_by_user_id: string };
const taskSelect = `SELECT t.*, f.name AS farm_name,z.name AS zone_name,p.name AS pen_name,a.email AS assignee,c.email AS creator,d.email AS completer
  FROM tasks t JOIN farms f ON f.id=t.farm_id LEFT JOIN zones z ON z.id=t.zone_id LEFT JOIN pens p ON p.id=t.pen_id
  LEFT JOIN users a ON a.id=t.assigned_to_user_id JOIN users c ON c.id=t.created_by_user_id LEFT JOIN users d ON d.id=t.completed_by_user_id`;

// Only server-verified identity reaches this constructor. No actor-less task write path.
// Membership is checked again and held FOR SHARE in EACH transaction, including reads.
export class TaskService {
  constructor(private db: Database, private organizationId: string, private userId: string) {
    z.uuid().parse(organizationId); z.uuid().parse(userId);
  }
  private async scoped<T>(capability: Capability | null, work: (tx: Sql, role: Role) => Promise<T>): Promise<T> {
    return this.db.transaction(async tx => {
      await tx.query("SET LOCAL ROLE crest_app");
      await tx.query("SELECT set_config('crest.organization_id',$1,true)", [this.organizationId]);
      await tx.query("SELECT set_config('crest.user_id',$1,true)", [this.userId]);
      const [member] = await tx.query<{ role: Role }>("SELECT role FROM organization_memberships WHERE organization_id=$1 AND user_id=$2 AND status='active' FOR SHARE", [this.organizationId, this.userId]);
      if (!member || (capability && !roleHasCapability(member.role, capability))) throw new AuthorizationError("Your active membership does not permit this action");
      return work(tx, member.role);
    });
  }
  private access(task: Task, role: Role, write = false) {
    if (task.assigned_to_user_id !== this.userId && !roleHasCapability(role, write ? "task.override" : "task.read_all")) throw new AuthorizationError("This task is not assigned to you");
  }
  private async locked(tx: Sql, id: string) {
    const [task] = await tx.query<Task>("SELECT * FROM tasks WHERE id=$1 FOR UPDATE", [id]);
    if (!task) throw new DomainError("Task not found in this organization");
    return task;
  }
  private async scope(tx: Sql, value: z.infer<typeof scopeSchema>) {
    const [farm] = await tx.query("SELECT id FROM farms WHERE id=$1", [value.farmId]);
    if (!farm) throw new DomainError("Farm not found in this organization");
    if (value.zoneId && !(await tx.query("SELECT id FROM zones WHERE id=$1 AND farm_id=$2", [value.zoneId, value.farmId])).length) throw new DomainError("Zone must belong to the selected farm");
    if (value.penId && (!value.zoneId || !(await tx.query("SELECT id FROM pens WHERE id=$1 AND zone_id=$2", [value.penId, value.zoneId])).length)) throw new DomainError("Pen must belong to the selected zone");
  }
  private async assignee(tx: Sql, id: string | null) {
    if (id && !(await tx.query("SELECT id FROM organization_memberships WHERE organization_id=$1 AND user_id=$2 AND status='active' AND role<>'viewer' FOR SHARE", [this.organizationId, id])).length) throw new DomainError("Assignee must be an active operational member of this organization");
  }
  private async event(tx: Sql, task: Task, type: string, from: TaskStatus | null, note = "") {
    await tx.query("INSERT INTO task_events(organization_id,task_id,event_type,from_status,to_status,assigned_to_user_id,note,created_by_user_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)", [this.organizationId, task.id, type, from, task.status, task.assigned_to_user_id, note, this.userId]);
  }
  async options() {
    return this.scoped(null, async (tx, role) => ({
      farms: await tx.query<Farm>("SELECT * FROM farms ORDER BY name LIMIT 500"),
      zones: await tx.query<Zone>("SELECT * FROM zones ORDER BY name LIMIT 2000"),
      pens: await tx.query<Pen>("SELECT * FROM pens ORDER BY name LIMIT 5000"),
      members: roleHasCapability(role, "task.read_all") ? await tx.query<{ user_id: string; email: string }>("SELECT m.user_id,u.email FROM organization_memberships m JOIN users u ON u.id=m.user_id WHERE m.status='active' AND m.role<>'viewer' ORDER BY u.email LIMIT 500") : [],
    }));
  }
  // Organization-wide counts for the operational dashboard. Restricted to roles with
  // task.read_all so a field worker's home page cannot see aggregate/other-pen information
  // beyond what /tasks already scopes them to.
  async summary() {
    return this.scoped(null, async (tx, role) => {
      if (!roleHasCapability(role, "task.read_all")) return null;
      const [row] = await tx.query<{ open: string; due_today: string; overdue: string; completed_recent: string }>(`SELECT
        count(*) FILTER (WHERE status NOT IN ('completed','cancelled')) AS open,
        count(*) FILTER (WHERE due_at IS NOT NULL AND due_at::date=clock_timestamp()::date AND status NOT IN ('completed','cancelled')) AS due_today,
        count(*) FILTER (WHERE due_at IS NOT NULL AND due_at<clock_timestamp() AND status NOT IN ('completed','cancelled')) AS overdue,
        count(*) FILTER (WHERE status='completed' AND completed_at>clock_timestamp()-interval '7 days') AS completed_recent
        FROM tasks`);
      const recentObservations = await tx.query<{ id: string; note: string; category: string; observed_at: Date; author: string }>(
        "SELECT o.id,o.note,o.category,o.observed_at,u.email AS author FROM field_observations o JOIN users u ON u.id=o.created_by_user_id ORDER BY o.recorded_at DESC LIMIT 5");
      return { open: Number(row.open), dueToday: Number(row.due_today), overdue: Number(row.overdue), completedRecent: Number(row.completed_recent), recentObservations };
    });
  }
  async list(input: unknown = {}) {
    const v = taskFilterSchema.parse(input);
    return this.scoped(null, (tx, role) => {
      const params: unknown[] = []; const clauses: string[] = [];
      const where = (sql: string, value: unknown) => { params.push(value); clauses.push(sql.replace("?", `$${params.length}`)); };
      if (!roleHasCapability(role, "task.read_all") || v.view === "mine") where("t.assigned_to_user_id=?", this.userId);
      if (["active", "mine", "overdue", "today", "upcoming"].includes(v.view)) clauses.push("t.status NOT IN ('completed','cancelled')");
      if (v.view === "overdue") clauses.push("t.due_at<clock_timestamp()");
      if (v.view === "today") clauses.push("(t.due_at IS NULL OR t.due_at::date=clock_timestamp()::date)");
      if (v.view === "upcoming") clauses.push("t.due_at>clock_timestamp() AND t.due_at::date<>clock_timestamp()::date");
      if (["open", "in_progress", "completed"].includes(v.view)) where("t.status=?", v.view);
      if (v.status) where("t.status=?", v.status);
      if (v.assignee) where("t.assigned_to_user_id=?", v.assignee);
      if (v.farm) where("t.farm_id=?", v.farm);
      if (v.priority) where("t.priority=?", v.priority);
      params.push((v.page - 1) * 30);
      return tx.query<TaskView>(`${taskSelect} ${clauses.length ? "WHERE " + clauses.join(" AND ") : ""} ORDER BY t.updated_at DESC,t.id LIMIT 31 OFFSET $${params.length}`, params);
    });
  }
  async detail(id: string, historyPage = 1) {
    z.uuid().parse(id); z.number().int().min(1).max(10000).parse(historyPage);
    return this.scoped(null, async (tx, role) => {
      // Lock prevents completion/reassignment interleaving with this consistent detail read.
      const task = await this.locked(tx, id); this.access(task, role);
      const [view] = await tx.query<TaskView>(`${taskSelect} WHERE t.id=$1`, [id]);
      const observations = await tx.query<Observation>("SELECT o.*,u.email AS author FROM field_observations o JOIN users u ON u.id=o.created_by_user_id WHERE task_id=$1 ORDER BY observed_at,recorded_at,o.id LIMIT 51 OFFSET $2", [id, (historyPage - 1) * 50]);
      const events = await tx.query<TaskEvent>("SELECT e.*,u.email AS author,a.email AS assignee FROM task_events e JOIN users u ON u.id=e.created_by_user_id LEFT JOIN users a ON a.id=e.assigned_to_user_id WHERE task_id=$1 ORDER BY e.id DESC LIMIT 100", [id]);
      const sensors = await tx.query<{id:string;name:string;pen_id:string|null}>("SELECT s.id,s.name,s.pen_id FROM task_sensor_links l JOIN sensor_devices s ON s.id=l.sensor_id WHERE l.task_id=$1",[id]);
      return { task: view, observations, events: events.reverse(), sensors };
    });
  }
  async create(input: unknown) {
    const v = taskSchema.parse(input);
    return this.scoped("task.create", async (tx, role) => {
      if (v.assignedToUserId && !roleHasCapability(role, "task.assign")) throw new AuthorizationError("Assignment not permitted");
      await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,1))", [v.id]);
      const [existing] = await tx.query<Task>("SELECT * FROM tasks WHERE id=$1", [v.id]);
      if (existing) throw new DomainError("This task request was already saved. Open the task list before creating another.");
      await this.scope(tx, v); await this.assignee(tx, v.assignedToUserId);
      const [task] = await tx.query<Task>("INSERT INTO tasks(id,organization_id,farm_id,zone_id,pen_id,title,instructions,task_type,priority,status,assigned_to_user_id,created_by_user_id,due_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *", [v.id,this.organizationId,v.farmId,v.zoneId,v.penId,v.title,v.instructions,v.taskType,v.priority,v.assignedToUserId ? "assigned" : "open",v.assignedToUserId,this.userId,v.dueAt]);
      if (v.sensorId) await tx.query("INSERT INTO task_sensor_links(organization_id,task_id,sensor_id) VALUES($1,$2,$3)",[this.organizationId,task.id,v.sensorId]);
      await this.event(tx, task, "created", null); return task;
    });
  }
  async assign(input: unknown) {
    const v = assignmentSchema.parse(input);
    return this.scoped("task.assign", async tx => {
      const task = await this.locked(tx, v.id);
      if (!["open", "assigned", "blocked"].includes(task.status)) throw new DomainError("Only open, assigned or blocked tasks can be reassigned");
      if (task.status === "blocked" && !v.assignedToUserId) throw new DomainError("Blocked work must retain an assignee");
      await this.assignee(tx, v.assignedToUserId);
      if (task.assigned_to_user_id === v.assignedToUserId) return task;
      const [updated] = await tx.query<Task>("UPDATE tasks SET assigned_to_user_id=$1,status=$2 WHERE id=$3 RETURNING *", [v.assignedToUserId, task.status === "blocked" ? "blocked" : v.assignedToUserId ? "assigned" : "open", v.id]);
      await this.event(tx, updated, "assigned", task.status); return updated;
    });
  }
  async update(input: unknown) {
    const v = taskUpdateSchema.parse(input);
    return this.scoped("task.update", async tx => {
      const task = await this.locked(tx, v.id);
      if (["completed", "cancelled"].includes(task.status)) throw new DomainError("Terminal tasks cannot be edited");
      const [updated] = await tx.query<Task>("UPDATE tasks SET title=$1,instructions=$2,task_type=$3,priority=$4,due_at=$5 WHERE id=$6 RETURNING *", [v.title,v.instructions,v.taskType,v.priority,v.dueAt,v.id]);
      await this.event(tx, updated, "updated", task.status, JSON.stringify({ previous: { title: task.title, instructions: task.instructions, taskType: task.task_type, priority: task.priority, dueAt: task.due_at }, current: v }));
      return updated;
    });
  }
  async transition(input: unknown) {
    const v = transitionSchema.parse(input);
    return this.scoped(v.status === "cancelled" ? "task.update" : "task.perform", async (tx, role) => {
      const task = await this.locked(tx, v.id); this.access(task, role, true);
      if (!canTransition(task.status, v.status) || ["assigned", "open"].includes(v.status)) throw new DomainError(`Cannot transition ${task.status} to ${v.status}`);
      const [updated] = await tx.query<Task>(`UPDATE tasks SET status=$1,
        started_at=CASE WHEN $1='in_progress' THEN COALESCE(started_at,clock_timestamp()) ELSE started_at END,
        completed_at=CASE WHEN $1='completed' THEN clock_timestamp() ELSE completed_at END,
        completed_by_user_id=CASE WHEN $1='completed' THEN $2::uuid ELSE completed_by_user_id END,
        cancelled_at=CASE WHEN $1='cancelled' THEN clock_timestamp() ELSE cancelled_at END,
        cancellation_reason=CASE WHEN $1='cancelled' THEN $3 ELSE cancellation_reason END WHERE id=$4 RETURNING *`, [v.status,this.userId,v.note,v.id]);
      await this.event(tx, updated, v.status, task.status, v.note); return updated;
    });
  }
  async observe(input: unknown) {
    const v = observationSchema.parse(input);
    return this.scoped("observation.write", async (tx, role) => {
      if (v.taskId) {
        const task = await this.locked(tx, v.taskId); this.access(task, role, true);
        if (task.status !== "in_progress" && task.status !== "blocked") throw new DomainError("Start the task before recording observations; terminal tasks retain their evidence unchanged");
        if (task.farm_id !== v.farmId || task.zone_id !== v.zoneId || task.pen_id !== v.penId) throw new DomainError("Observation location must match its task");
      }
      await this.scope(tx, v);
      await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,2))", [v.id]);
      const [prior] = await tx.query<Observation>("SELECT * FROM field_observations WHERE id=$1", [v.id]);
      if (prior) {
        if (prior.created_by_user_id !== this.userId || prior.task_id !== v.taskId || prior.farm_id !== v.farmId || prior.zone_id !== v.zoneId || prior.pen_id !== v.penId || prior.note !== v.note || prior.category !== v.category || prior.severity !== v.severity || new Date(prior.observed_at).toISOString() !== v.observedAt) throw new DomainError("Request ID already used for different evidence");
        return prior;
      }
      const [observation] = await tx.query<Observation>("INSERT INTO field_observations(id,organization_id,farm_id,zone_id,pen_id,task_id,category,severity,note,observed_at,created_by_user_id,source_type) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'manual_crest') RETURNING *", [v.id,this.organizationId,v.farmId,v.zoneId,v.penId,v.taskId,v.category,v.severity,v.note,v.observedAt,this.userId]);
      if (v.taskId) await tx.query("UPDATE tasks SET updated_at=clock_timestamp() WHERE id=$1", [v.taskId]);
      return observation;
    });
  }
  async areaObservations(penId:string) {
    z.uuid().parse(penId);
    return this.scoped(null,async tx=>{
      if(!(await tx.query("SELECT id FROM pens WHERE id=$1",[penId])).length)throw new DomainError("Area not found");
      return tx.query<Observation>("SELECT o.*,u.email author FROM field_observations o JOIN users u ON u.id=o.created_by_user_id WHERE pen_id=$1 ORDER BY observed_at DESC,recorded_at DESC LIMIT 50",[penId]);
    });
  }
}
