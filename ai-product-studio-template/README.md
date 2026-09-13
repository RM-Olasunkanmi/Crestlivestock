# AI Product Studio

A model-independent operating system for a founder-led product organization. It turns rough ideas into evidence, deliberate product decisions, isolated implementation, independent review, launch learning, and product maturity.

The studio is not a group of models editing one repository. Agents have explicit roles, activate only when needed, communicate through `.ai-team/`, claim file ownership, and pass defined gates. The human owner retains major product, financial, legal, market, scientific, security, and architecture decisions.

## Start

1. Copy this template into the root of a product repository, or run `scripts/setup.ps1 -TargetPath <repo>`.
2. Edit `.ai-team/PROJECT_BRIEF.md`, `.ai-team/PRODUCT_VISION.md`, and `.ai-team/MODEL_ROUTING.md`.
3. Put an idea in `.ai-team/IDEA_INBOX.md` with `scripts/new-idea.ps1`.
4. Ask the Product Lead to investigate it.
5. Create an approved task with `scripts/new-task.ps1` only after the appropriate decision gate.

Read `SETUP.md`, `WORKFLOW.md`, and `AGENTS.md` before first use.

## Operating Principles

- Ideas begin as questions, not feature requests.
- Evidence is labeled as fact, inference, assumption, recommendation, or unknown.
- Research prefers primary sources and records dates, confidence, relevance, and limitations.
- Work is proportional. Small fixes use a light gate. Substantial work uses the full product gate.
- Specialists are activated by the problem, not by a fixed organization chart.
- Builders use isolated branches and worktrees and never merge their own work.
- Reviewers do not edit production code.
- Shared memory replaces dependence on chat history.
- No important work reaches the main branch without required gates.
- A merged feature is not automatically ready for users.
- Learning continues after launch.

## Directory Map

- `.ai-team/`: live product memory, prompts, evidence, and reports
- `.ai-team/prompts/`: core and specialist role prompts
- `.ai-team/research/`: dated research notes and source records
- `.ai-team/reports/`: builder, review, test, security, domain, gate, and owner reports
- `scripts/`: safe Windows PowerShell operations
- `examples/`: workflow simulations, not product implementations
- `guides/`: optional model-specific usage, with no model dependency

## Core Lifecycle

`IDEA -> DISCOVERY -> RESEARCH -> STRATEGY -> UX -> DESIGN -> DOMAIN VALIDATION -> ARCHITECTURE -> BUILD -> REVIEW -> TEST -> SECURITY -> LAUNCH -> DEPLOY -> LEARN -> ITERATE -> MATURE`

At any stage the responsible gate can send work backward, defer it, or reject it.

## Success Test

The studio succeeds when it helps a small team find worthwhile problems, learn before building, form the right temporary team, ship responsibly, and improve from real evidence. Code volume is not a success measure.
