import Link from "next/link";
import { resolveTaskContext } from "../../server/context";
import { roleHasCapability } from "../../domain/auth";
import { Empty, Heading } from "../view-components";
import { TaskCard } from "./task-card";
import { TaskFilters } from "./task-filters";

export const dynamic = "force-dynamic";

type SearchParams = { view?: string; status?: string; assignee?: string; farm?: string; priority?: string; page?: string; saved?: string };

function pagerHref(sp: SearchParams, page: number) {
  const params = new URLSearchParams();
  for (const key of ["view", "status", "assignee", "farm", "priority"] as const) if (sp[key]) params.set(key, sp[key]!);
  params.set("page", String(page));
  return `/tasks?${params.toString()}`;
}

export default async function TasksPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { service, membership } = await resolveTaskContext();
  const canSeeAll = roleHasCapability(membership.role, "task.read_all");
  const canCreate = roleHasCapability(membership.role, "task.create");
  const view = sp.view ?? "today";
  const page = sp.page ? Number(sp.page) || 1 : 1;
  const rows = await service.list({ view, status: sp.status || undefined, assignee: sp.assignee || undefined, farm: sp.farm || undefined, priority: sp.priority || undefined, page });
  const hasMore = rows.length > 30;
  const items = rows.slice(0, 30);
  const options = canSeeAll ? await service.options() : null;
  const returnTo = pagerHref(sp, page);
  const emptyCopy: Record<string, string> = {
    today: "Nothing due today. Check Upcoming for what's next, or Overdue if something slipped.",
    overdue: "Nothing overdue — good place to be.",
    upcoming: "No upcoming tasks scheduled yet.",
    completed: "No completed tasks in this range yet.",
  };

  return <>
    {sp.saved === "1" && <p role="status" className="success">Task saved.</p>}
    <Heading eyebrow="FIELD OPERATIONS" title={canSeeAll ? "Tasks" : "My tasks"}
      detail="Assign farm work, track status on the way to completion, and see field evidence as it is recorded." />
    <div className="task-toolbar">
      {canCreate && <Link className="button-link" href="/tasks/new">+ New task</Link>}
    </div>
    <TaskFilters view={view} status={sp.status} assignee={sp.assignee} farm={sp.farm} priority={sp.priority}
      canSeeAll={canSeeAll} farms={options?.farms ?? []} members={options?.members ?? []} />
    <div className="task-list">
      {items.map(task => <TaskCard key={task.id} task={task} returnTo={returnTo} />)}
      {!items.length && <Empty>{emptyCopy[view] ?? "No tasks match this view."}</Empty>}
    </div>
    {(page > 1 || hasMore) && <nav className="pager">
      {page > 1 && <Link href={pagerHref(sp, page - 1)}>← Newer</Link>}
      {hasMore && <Link href={pagerHref(sp, page + 1)}>Older →</Link>}
    </nav>}
  </>;
}
