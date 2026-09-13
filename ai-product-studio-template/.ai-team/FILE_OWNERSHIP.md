# File Ownership

Path access is denied unless the active task or this file grants it. A lease applies to one task, agent, branch, and worktree. The Product Lead checks overlap before activation.

## Protected Shared Paths

- `.ai-team/ACTIVE_TASK.md`
- `.ai-team/FILE_OWNERSHIP.md`
- `.ai-team/STATUS.md`
- `.ai-team/DECISIONS.md`
- dependency lock files
- central schemas, migrations, routing, deployment, and CI configuration identified by the Repository Auditor

Shared paths require explicit Product Lead approval. Builders do not edit this ownership file.

## Active Leases

| Lease | Task | Agent | Allowed Paths | Forbidden Paths | Branch | Worktree | Interface Contract | Expires Or Release Condition | Approved By |
|---|---|---|---|---|---|---|---|---|---|
| NONE | NONE | NONE | NONE | all paths | NONE | NONE | NONE | NONE | NONE |

## Collision Rules

- Paths must be repository-relative and as narrow as practical.
- Directory leases include descendants.
- Two active write leases must not overlap.
- Read access does not grant write access.
- Generated files and lock files need declared ownership.
- Cross-module changes use sequential work or explicit interface and integration ownership.
- Agents stop if actual required edits exceed the lease.
- The Product Lead releases a lease after handoff or cancellation.
