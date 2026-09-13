import { priorities, taskStatuses, label } from "../../domain/tasks";

type Props = {
  view: string; status?: string; assignee?: string; farm?: string; priority?: string;
  canSeeAll: boolean; farms: { id: string; name: string }[]; members: { user_id: string; email: string }[];
};

export function TaskFilters({ view, status, assignee, farm, priority, canSeeAll, farms, members }: Props) {
  return <form method="get" action="/tasks" className="task-filters">
    <label>View
      <select name="view" defaultValue={view}>
        <option value="active">Active</option>
        {canSeeAll && <option value="mine">Assigned to me</option>}
        <option value="open">Open</option>
        <option value="in_progress">In progress</option>
        <option value="overdue">Overdue</option>
        <option value="completed">Completed</option>
        <option value="all">All</option>
      </select>
    </label>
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
  </form>;
}
