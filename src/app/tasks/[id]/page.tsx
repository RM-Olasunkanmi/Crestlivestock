import { notFound } from "next/navigation";
import Link from "next/link";
import { ZodError } from "zod";
import { resolveTaskContext } from "../../../server/context";
import { AuthorizationError, DomainError } from "../../../server/livestock";
import { roleHasCapability } from "../../../domain/auth";
import { isOverdue, label } from "../../../domain/tasks";
import { Breadcrumb, Empty, Heading, formatDate } from "../../view-components";
import { TransitionForm } from "./transition-form";
import { ReassignForm } from "./reassign-form";
import { ObservationForm } from "./observation-form";
import { EditTaskForm } from "./edit-form";

export const dynamic = "force-dynamic";

async function load<T>(work: Promise<T>): Promise<T> {
  try { return await work; }
  catch (error) {
    if (error instanceof DomainError || error instanceof AuthorizationError || error instanceof ZodError) notFound();
    throw error;
  }
}

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
};

export default async function TaskDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { saved } = await searchParams;
  const { service, membership } = await resolveTaskContext();
  const { task, observations, events, sensors } = await load(service.detail(id));
  const role = membership.role;
  const isAssignee = task.assigned_to_user_id === membership.userId;
  const canOverride = roleHasCapability(role, "task.override");
  const canPerform = isAssignee || canOverride;
  const canAssign = roleHasCapability(role, "task.assign");
  const terminal = ["completed", "cancelled"].includes(task.status);
  const canUpdate = roleHasCapability(role, "task.update") && !terminal;
  const now = new Date().toISOString().slice(0, 19);
  const options = canAssign && !terminal ? await service.options() : null;

  return <>
    {saved === "1" && <p role="status" className="success">Saved.</p>}
    <Breadcrumb items={[{ href: "/tasks", name: "Tasks" }]} />
    <Heading eyebrow={`${label(task.task_type)} · ${label(task.priority)} priority`} title={task.title}
      detail={[task.farm_name, task.zone_name, task.pen_name].filter(Boolean).join(" / ")} />

    <div className="metrics">
      <section className="metric">
        <h2>Status</h2><strong className={`badge status-${task.status}`}>{label(task.status)}</strong>
        {isOverdue(task) && <p className="hint">Overdue</p>}
      </section>
      <section className="metric"><h2>Assigned to</h2><strong className="metric-value">{task.assignee ?? "Unassigned"}</strong></section>
      <section className="metric"><h2>Due</h2><strong className="metric-value">{task.due_at ? formatDate(task.due_at) : "No due time"}</strong></section>
    </div>

    {task.instructions && <p className="hint">{task.instructions}</p>}
    {sensors.map(sensor=><section className="panel" key={sensor.id}><h2>Find {sensor.name}</h2><Link href={sensor.pen_id?`/pens/${sensor.pen_id}/location?sensor=${sensor.id}`:`/environment/${sensor.id}`}>Open sensor location →</Link><p>Inspect the highlighted device, return here, and record your field observation before completing the task.</p></section>)}
    <p className="muted">
      Created by {task.creator} · {formatDate(task.created_at)}
      {task.started_at && <> · Started {formatDate(task.started_at)}</>}
      {task.completed_at && <> · Completed by {task.completer} at {formatDate(task.completed_at)}</>}
      {task.cancelled_at && <> · Cancelled: {task.cancellation_reason}</>}
    </p>

    {(canAssign || canUpdate) && !terminal && <div className="forms-grid">
      {canAssign && <section className="panel"><h2>Assignment</h2>
        <ReassignForm taskId={task.id} currentAssignee={task.assigned_to_user_id} members={options!.members} />
      </section>}
      {canUpdate && <section className="panel"><h2>Edit task</h2><EditTaskForm task={task} /></section>}
    </div>}

    <div className="task-actions">
      {task.status === "assigned" && canPerform &&
        <TransitionForm taskId={task.id} status="in_progress" buttonLabel="Start task" />}
      {task.status === "blocked" && canPerform &&
        <TransitionForm taskId={task.id} status="in_progress" buttonLabel="Resume task" />}
      {task.status === "in_progress" && canPerform && <>
        <TransitionForm taskId={task.id} status="blocked" buttonLabel="Report blocker" requireNote />
        <TransitionForm taskId={task.id} status="completed" buttonLabel="Complete task" />
      </>}
      {["open", "assigned", "in_progress", "blocked"].includes(task.status) && canUpdate &&
        <TransitionForm taskId={task.id} status="cancelled" buttonLabel="Cancel task" requireNote variant="danger" />}
    </div>

    {["in_progress", "blocked"].includes(task.status) && canPerform && <section className="panel">
      <h2>Add observation</h2>
      <ObservationForm taskId={task.id} farmId={task.farm_id} zoneId={task.zone_id} penId={task.pen_id} now={now} />
    </section>}

    <section>
      <h2>Field observations <span className="muted">{observations.length}</span></h2>
      {observations.map(o => <article className="evidence" key={o.id}>
        <div className="row"><h3>{label(o.category)}</h3>{o.severity && <span className={`badge severity-${o.severity}`}>{label(o.severity)}</span>}</div>
        <p>{o.note}</p>
        <small>Observed {formatDate(o.observed_at)} · Recorded {formatDate(o.recorded_at)} · {o.author}</small>
      </article>)}
      {!observations.length && <Empty>No observations recorded yet.</Empty>}
    </section>

    <section>
      <h2>Activity</h2>
      {events.map(e => <article className="evidence" key={e.id}>
        <p>{label(e.event_type)}{e.from_status ? ` (from ${label(e.from_status)})` : ""} · {e.author}{e.assignee ? ` → ${e.assignee}` : ""}</p>
        {e.note && <p className="muted">{e.note}</p>}
        <small>{formatDate(e.recorded_at)}</small>
      </article>)}
    </section>
  </>;
}
