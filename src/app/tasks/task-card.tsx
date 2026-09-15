import Link from "next/link";
import { isOverdue, label, type TaskStatus } from "../../domain/tasks";
import { formatDate } from "../view-components";
import { quickTransitionAction } from "../task-actions";

type Row = {
  id: string; title: string; task_type: string; priority: string; status: TaskStatus;
  farm_name: string; zone_name: string | null; pen_name: string | null;
  assignee: string | null; due_at: Date | string | null; updated_at: Date | string;
};

export function TaskCard({ task, returnTo }: { task: Row; returnTo?: string }) {
  const overdue = isOverdue(task);
  const location = [task.farm_name, task.zone_name, task.pen_name].filter(Boolean).join(" / ");
  const quickNext: { status: string; label: string } | null =
    task.status === "in_progress" ? { status: "completed", label: "Mark complete" }
    : task.status === "assigned" || task.status === "open" ? { status: "in_progress", label: "Start" }
    : null;
  return <article className={`card task-card priority-${task.priority}${overdue ? " overdue" : ""}`}>
    <Link href={`/tasks/${task.id}`} className="task-card-link">
      <div className="task-card-top">
        <span className={`badge status-${task.status}`}>{label(task.status)}</span>
        <span className={`badge priority-badge priority-${task.priority}`}>{label(task.priority)}</span>
        {overdue && <span className="badge overdue-badge">Overdue</span>}
      </div>
      <h3>{task.title}</h3>
      <p className="muted">{label(task.task_type)} · {location}</p>
      <p className="muted">{task.assignee ? `Assigned to ${task.assignee}` : "Unassigned"}</p>
      {task.due_at && <p className="muted">Due {formatDate(task.due_at)}</p>}
    </Link>
    {quickNext && <form action={quickTransitionAction} className="task-card-quick-action">
      <input type="hidden" name="id" value={task.id} />
      <input type="hidden" name="status" value={quickNext.status} />
      <input type="hidden" name="returnTo" value={returnTo ?? "/tasks"} />
      <button type="submit" className={quickNext.status === "completed" ? "button-success" : undefined}>{quickNext.label}</button>
    </form>}
  </article>;
}
