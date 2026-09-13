# CL-ROF-001 Team Execution Plan

Work class: substantial and security-sensitive
Milestone candidate: Real Operations Foundation Pilot

## Stage Gates

1. Current truth: complete when one shared `docs/CURRENT_STATE.md` reconciles repository and memory.
2. Specialist review: complete when each activated role answers only its assigned questions and hands off evidence.
3. Synthesis: complete when disagreements, architecture, scope, dependencies, risks, and Definition of Done are decided.
4. Foundation architecture: shared schemas, contracts, identity model, and test plan land before parallel feature work.
5. Implementation: builders receive non-overlapping path ownership and explicit interfaces.
6. Independent review: QA, Security, Geospatial, Livestock, UX, and Product review work they did not implement.
7. Journey verification: scenarios A through F are exercised at UI and database-policy layers where applicable.
8. Final handoff: current docs, ADRs, limitations, deployment state, and studio retrospective are updated.

## Activated Roles

### Product Strategy Lead

MISSION: Define the first pilot customer, smallest worthwhile operational release, exclusions, adoption value, and product gate.
WHY NOW: Infrastructure is justified only if it enables a real operator workflow.
INPUTS: Founder brief, `CURRENT_STATE.md`, prototype workflows, commercial constraints.
QUESTIONS: What must one broiler farm operate for a full cycle? What can wait? What would disprove pilot value?
EXPECTED OUTPUT: Pilot scope, user and value hypothesis, exclusions, product gate.
HANDOFF TO: Orchestrator, Platform Architect, UX.

### Livestock Operations Specialist

MISSION: Protect operational truth in population, cycle, task, observation, and terminology models without inventing science.
WHY NOW: Current physical counts overwrite history and cycle-close evidence can be stale.
INPUTS: Current state, prototype domain logic, proposed schema.
QUESTIONS: Which records and invariants are operationally defensible? Which terms require a real livestock expert?
EXPECTED OUTPUT: Domain invariants, unsupported assumptions, human-validation list.
HANDOFF TO: Data Engineer, QA, Product.

### Geospatial Product Lead

MISSION: Define the minimum operational meaning of spatial identity and real-farm onboarding.
WHY NOW: Existing geometry is synthetic while tasks depend on exact location.
INPUTS: Current state, hierarchy workflow, pilot use case.
QUESTIONS: Which location precision creates field value? Which map behavior is unnecessary?
EXPECTED OUTPUT: Pilot spatial outcome and honest UX requirements.
HANDOFF TO: Spatial Data Engineer, UX, Frontend.

### GIS / Spatial Data Engineer

MISSION: Define GeoJSON, CRS, provenance, versioning, validation, identity, and future PostGIS triggers.
WHY NOW: Fabricated coordinates cannot enter a real-farm database.
INPUTS: Spatial audit, proposed PostgreSQL model.
QUESTIONS: Can JSONB safely serve the pilot? What validation and re-import rules are required?
EXPECTED OUTPUT: Spatial storage/import contract and geometry test cases.
HANDOFF TO: Database Engineer, Frontend, QA.

### Backend / Platform Architect

MISSION: Select the smallest deployable backend and application architecture.
WHY NOW: No application or backend foundation exists.
INPUTS: Current state, target workflows, Supabase candidate, security needs.
QUESTIONS: Is Supabase appropriate? What belongs in PostgreSQL/RLS versus the client? What can run locally in tests?
EXPECTED OUTPUT: Architecture decision, module boundaries, deployment and failure model.
HANDOFF TO: Database Engineer, Frontend Engineer, Security, QA.

### Database / Data Engineer

MISSION: Design durable, historically reconstructable, tenant-scoped records and migrations.
WHY NOW: Every operational record is ephemeral and some historical evidence is overwritten.
INPUTS: Domain invariants, platform decision, spatial contract, QA cases.
QUESTIONS: What is append-only? What is derived? How are cycles and evidence bounded and referenced?
EXPECTED OUTPUT: Schema, constraints, RLS-supporting scope, seed/demo separation, migration tests.
HANDOFF TO: Backend/Frontend builders, QA, Security.

### Frontend Engineer

MISSION: Build the conventional application shell and integrate persistent workflows while preserving useful visual language.
WHY NOW: The generated runtime is not productionizable and phone workflows fail.
INPUTS: Architecture, schemas, UX flow, prototype reference.
QUESTIONS: How can the smallest vertical slices preserve manager and worker value without copying the monolith?
EXPECTED OUTPUT: Tested application UI, data client, demo/real distinction, build.
HANDOFF TO: UX, QA, Product.

### UX / Product Designer and Field-Workflow Specialist

MISSION: Specify and review owner/manager/worker information needs, with a phone-first worker flow.
WHY NOW: Current desktop task screen exposes manager controls and hides instructions.
INPUTS: Current state, product scope, task/observation contract.
QUESTIONS: What must a worker see and do offline? What language avoids GIS terminology?
EXPECTED OUTPUT: Critical flow, responsive acceptance criteria, sync/error states.
HANDOFF TO: Frontend, QA.

### Security Engineer

MISSION: Threat-model identity, RLS, tenant/farm isolation, secrets, deployment, and offline data exposure.
WHY NOW: There is no security boundary and the milestone introduces real farm data.
INPUTS: Architecture and migrations.
QUESTIONS: Can Farm A read or mutate Farm B? Can roles exceed intended actions? Are policies fail-closed?
EXPECTED OUTPUT: Security requirements, adversarial policy tests, independent review.
HANDOFF TO: Platform/Data builders, QA, Orchestrator.

### QA / Reliability Engineer

MISSION: Define the regression suite before implementation and independently verify features and journeys.
WHY NOW: No reproducible application tests exist.
INPUTS: Current defects, domain invariants, architecture, UX flow.
QUESTIONS: What fails at boundaries, reload, reconnect, migration, and cross-tenant access?
EXPECTED OUTPUT: Test architecture, acceptance matrix, independent gate report.
HANDOFF TO: All builders and Orchestrator.

### Commercial / Market Analyst

MISSION: Test whether the milestone improves pilotability without adding commercial-product scope.
WHY NOW: A technically sound foundation may still fail to create adoption value.
INPUTS: Product scope and first customer hypothesis.
QUESTIONS: What evidence would justify a pilot and what onboarding burden is acceptable?
EXPECTED OUTPUT: Commercial-readiness criteria and exclusions.
HANDOFF TO: Product Strategy Lead.

### IoT / Sensor Systems Specialist

MISSION: Perform one bounded compatibility review of observation/source architecture.
WHY NOW: Manual operation is primary, but the schema must not make later sensor ingestion destructive.
INPUTS: Manual environmental observation and provenance schema.
QUESTIONS: Can later devices submit timestamped idempotent observations without changing core records?
EXPECTED OUTPUT: Compatibility findings only. No IoT implementation.
HANDOFF TO: Platform/Data Architect.

## Roles Not Separately Activated

- A separate general Geospatial Researcher is unnecessary; no external spatial source has been supplied.
- A separate visual designer is unnecessary; the prototype already establishes a visual language and aesthetics are not the milestone problem.
- A separate accessibility specialist is not activated initially; QA and UX own baseline accessibility, with escalation if review finds complex barriers.
- ML, veterinary diagnosis, accounting, CRM, hardware control, drone, satellite, and universal-ontology specialists are explicitly unnecessary for this milestone.

## Initial Ownership And Dependencies

- Shared architecture and schema files are sequential: Orchestrator integrates specialist decisions first.
- Database work owns `supabase/` after synthesis.
- Application foundation owns root package/build files and `src/lib/` before feature UI branches begin.
- Frontend feature work can split only after generated database types and service interfaces stabilize.
- QA owns `tests/` and policy verification independently; builders may add focused unit tests beside code but cannot approve their own work.
- Documentation under `docs/` is integrated by the Orchestrator from specialist handoffs.
- The legacy handoff bundle is read-only reference and will not be silently modified.
