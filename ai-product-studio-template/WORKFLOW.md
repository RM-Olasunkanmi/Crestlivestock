# Product Studio Workflow

## 1. Intake

Capture rough ideas in `.ai-team/IDEA_INBOX.md`. The Product Lead assigns an idea ID and treats it as a learning request. Agents may add opportunities to `.ai-team/OPPORTUNITIES.md` but may not expand an active task silently.

## 2. Team Formation

The Product Lead reads shared memory, identifies missing evidence, chooses the smallest sufficient team, defines parallel work, and prevents overlap. Activate geospatial roles only when location, time, spatial relationships, scale, measurement, or spatial uncertainty materially affects a decision.

If expertise is missing, use `.ai-team/prompts/specialist-role-template.md`. Record the temporary role in the active task. Promote it to a reusable prompt only after repeated value.

## 3. Discovery And Research

Confirm the problem, affected users, severity, frequency, current alternatives, competitors, unmet need, reuse options, return and payment hypotheses, defensibility, risks, disconfirming evidence, and expansion paths. Research records source, URL or stable identifier, publication date when known, date checked, relevance, confidence, and limitation.

Findings use exactly one label:

- FACT: directly supported by cited evidence
- INFERENCE: reasoned conclusion from identified evidence
- ASSUMPTION: unverified proposition currently treated as true
- RECOMMENDATION: proposed action and rationale
- UNKNOWN: important unresolved question

## 4. Product Decision Gate

Substantial engineering starts only when the gate report shows:

- PROBLEM CONFIRMED
- USER IDENTIFIED
- RESEARCH SUFFICIENT
- COMPETITORS CHECKED
- VALUE EXPLAINED
- SCOPE DEFINED
- UX FLOW DEFINED
- DOMAIN REVIEW COMPLETE WHERE NEEDED
- ARCHITECTURE IMPACT REVIEWED

Each item is `PASS`, `FAIL`, or `NOT REQUIRED` with evidence. The Product Lead explains why a light gate is sufficient for a small fix. Failed items return to discovery or require explicit owner risk acceptance.

## 5. Strategy, UX, And Design

The strategist defines who, problem, job, current workaround, better approach, core workflow, smallest worthwhile release, exclusions, return value, payment hypothesis, differentiation, assumptions, disproof signals, and failure risks. UX and information architecture precede visual polish. Significant features must identify the user and decision or task improved.

## 6. Architecture And Adoption

The architect inspects existing code before proposing change. For substantial infrastructure, classify the approach as `BUILD`, `ADOPT`, `ADAPT`, `BUY`, or `DEFER`, considering license, maintenance, security, community, lock-in, documentation, cost, scale, and integration effort. Record major decisions in `.ai-team/DECISIONS.md`.

## 7. Isolated Implementation

The Product Lead creates a task, ownership lease, branch, and worktree. Builders modify only leased paths. Shared files require Product Lead approval. Parallel builders must have non-overlapping paths and explicit interface contracts. Builders write and run tests but never merge their own work.

## 8. Independent Verification

The Reviewer is read-only for production code. The Adversarial Tester tries to break behavior. Security, privacy, scientific, legal, accessibility, financial, or geospatial review activates according to risk. Findings are resolved by a builder in the builder worktree and rechecked independently.

## 9. Engineering Merge Gate

Important code receives `READY TO MERGE` only when:

- BUILDER COMPLETE
- TESTS PASS
- REVIEW COMPLETE
- BLOCKERS RESOLVED
- TESTER COMPLETE
- SECURITY REVIEW IF REQUIRED
- DOMAIN REVIEW IF REQUIRED
- BUILD PASSES
- DIFF REVIEWED
- DOCUMENTATION ACCURATE

The Integrator verifies evidence and reports unresolved risk. Only a human or explicitly authorized integration process performs the merge.

## 10. Launch Gate

The Product Lead selects relevant checks: deployment, monitoring, error handling, analytics, privacy, security, performance, accessibility, mobile, support, rollback, backup, licensing, attribution, cost, onboarding, terms, and documentation. Every excluded check needs a reason. A merge does not pass this gate automatically.

## 11. Learn And Mature

After launch, collect behavior, feedback, reliability, support, commercial, and market evidence. Distinguish observation from interpretation. Feed validated learning into the idea inbox, opportunities, strategy, scorecard, and task queue. Do not promote maturity based only on passing tests.

## Work Classes

- Trivial: copy or documentation correction with no behavioral or policy effect
- Small fix: narrow defect with known expected behavior and low blast radius
- Substantial: new capability, workflow, data model, dependency, user promise, or material architecture change
- High risk: security, privacy, money, regulated activity, safety, scientific claims, destructive operations, or consequential decisions

The Product Lead records the class and required gates in `.ai-team/ACTIVE_TASK.md`.

## Owner Report Header

Every major report begins, in this order:

```text
WHAT CHANGED?
WHY DOES IT MATTER?
WHAT CAN THE PRODUCT DO NOW?
WHAT STILL DOES NOT WORK?
WHAT DID WE LEARN?
WHAT SHOULD WE DO NEXT?
WHAT NEEDS MY DECISION?
```
