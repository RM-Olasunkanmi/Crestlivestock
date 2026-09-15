import Link from "next/link";
import { priorities, taskStatuses, label } from "../../domain/tasks";

type Props = {
  view: string; status?: string; assignee?: string; farm?: string; priority?: string;
  canSeeAll: boolean; farms: { id: string; name: string }[]; members: { user_id: string; email: string }[];
};

const tabs = [
  { value: "today", label: "Today" },
  { value: "overdue", label: "Overdue" },
  { value: "upcoming", label: "Upcoming" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All" },
] as const;

function tabHref(view: string, status?: string, assignee?: string, farm?: string, priority?: string) {
  const params = new URLSearchParams();
  params.set("view", view);
  if (status) params.set("status", status);
  if (assignee) params.set("assignee", assignee);
  if (farm) params.set("farm", farm);
  if (priority) params.set("priority", priority);
  return `/tasks?${params.toString()}`;
}

export function TaskFilters({ view, status, assignee, farm, priority, canSeeAll, farms, members }: Props) {
  return <>
    <nav className="task-view-tabs" aria-label="Task views">
      {tabs.map(t => <Link key={t.value} href={tabHref(t.value, status, assignee, farm, priority)}
        className={view === t.value ? "active" : ""} aria-current={view === t.value ? "page" : undefined}>{t.label}</Link>)}
      {canSeeAll && <Link href={tabHref("mine", status, assignee, farm, priority)} className={view === "mine" ? "active" : ""}>Assigned to me</Link>}
    </nav>
    <details className="task-filters-more">
      <summary>More filters{(status || priority || farm || assignee) ? " · active" : ""}</summary>
      <form method="get" action="/tasks" className="task-filters">
        <input type="hidden" name="view" value={view} />
        <label>Status
          <select name="status" defaultValue={status ?? ""}>
            <option value="">Any</option>
            {taskStatuses.map(s => <option key={s} value={s}>{label(s)}</option>)}
          </select>
        </label>
        <label>Priority
          <select name="priority" defaultValue={priority ?? ""}>
            <option value="">Any</option>
            {priorities.map(p => <option key={p} value={p}>{label(p)}</option>)}
          </select>
        </label>
        {canSeeAll && <>
          <label>Farm
            <select name="farm" defaultValue={farm ?? ""}>
              <option value="">All farms</option>
              {farms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <label>Assignee
            <select name="assignee" defaultValue={assignee ?? ""}>
              <option value="">Anyone</option>
              {members.map(m => <option key={m.user_id} value={m.user_id}>{m.email}</option>)}
            </select>
          </label>
        </>}
        <button type="submit">Apply filters</button>
      </form>
    </details>
  </>;
}
