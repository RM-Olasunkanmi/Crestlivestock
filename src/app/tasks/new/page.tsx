import { redirect } from "next/navigation";
import { resolveTaskContext } from "../../../server/context";
import { roleHasCapability } from "../../../domain/auth";
import { Heading } from "../../view-components";
import { TaskForm } from "./task-form";

export const dynamic = "force-dynamic";

export default async function NewTaskPage() {
  const { service, membership } = await resolveTaskContext();
  if (!roleHasCapability(membership.role, "task.create")) redirect("/tasks");
  const options = await service.options();
  const canAssign = roleHasCapability(membership.role, "task.assign");

  return <>
    <Heading eyebrow="FIELD OPERATIONS" title="New task"
      detail="Choose where the work happens, what kind of check it is, and who should do it." />
    <div className="workspace single">
      <section className="panel">
        <TaskForm farms={options.farms} zones={options.zones} pens={options.pens} members={options.members} canAssign={canAssign} />
      </section>
    </div>
  </>;
}
