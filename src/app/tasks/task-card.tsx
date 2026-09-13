import Link from "next/link";
import { isOverdue, label, type TaskStatus } from "../../domain/tasks";
import { formatDate } from "../view-components";

type Row = {
  id: string; title: string; task_type: string; priority: string; status: TaskStatus;
  farm_name: string; zone_name: string | null; pen_name: string | null;
  assignee: string | null; due_at: Date | string | null; updated_at: Date | string;
};

export function TaskCard({ task }: { task: Row }) {
  const overdue = isOverdue(task);
  const location = [task.farm_name, task.zone_name, task.pen_name].filter(Boolean).join(" / ");
  return <Link href={`/tasks/${task.id}`} className={`card task-card priority-${task.priority}${overdue ? " overdue" : ""}`}>
    <div className="task-card-top">
      <span className={`badge status-${task.status}`}>{label(task.status)}</span>
      <span className={`badge priority-badge priority-${task.priority}`}>{label(task.priority)}</span>
      {overdue && <span className="badge overdue-badge">Overdue</span>}
    </div>
    <h3>{task.title}</h3>
    <p className="muted">{label(task.task_type)} · {location}</p>
    <p className="muted">{task.assignee ? `Assigned to ${task.assignee}` : "Unassigned"}</p>
    {task.due_at && <p className="muted">Due {formatDate(task.due_at)}</p>}
  </Link>;
}
