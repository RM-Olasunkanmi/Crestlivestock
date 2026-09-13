# Setup

## Requirements

- Windows PowerShell 5.1 or PowerShell 7+
- Git when using branches or worktrees
- A product repository, new or existing
- At least one model assigned to needed capability classes

## Install Into A Product Repository

From this template directory:

```powershell
.\scripts\setup.ps1 -TargetPath C:\path\to\product
```

The script refuses to overwrite existing files unless `-AllowExisting` is supplied. Even with that switch, it preserves existing files and reports conflicts. It does not initialize Git, commit, merge, or alter product code.

For a manual install, copy `.ai-team/`, `scripts/`, `AGENTS.md`, and `WORKFLOW.md` into the product repository.

## Configure

1. Describe the current product in `.ai-team/PROJECT_BRIEF.md`.
2. Set outcomes and boundaries in `.ai-team/PRODUCT_VISION.md`.
3. Map available models by capability in `.ai-team/MODEL_ROUTING.md`.
4. Confirm protected branches and path rules in `.ai-team/FILE_OWNERSHIP.md`.
5. Run `scripts/status.ps1`.
6. Run `scripts/validate-studio.ps1`.

## Existing Repositories

Activate the Repository Auditor before product work. It records actual behavior, commands, maturity, risks, contradictions, and Git state. Repository evidence overrides stale documentation. The auditor is read-only.

## New Repositories

Begin at maturity Level 0. Do not scaffold an application until the Product Decision Gate has passed, unless the owner explicitly authorizes a disposable learning prototype. Label disposable prototypes and keep them out of production paths.

## Owner Decisions

Agents should investigate answerable technical questions themselves. Owner escalation uses this structure:

```text
WHAT NEEDS DECIDING
WHY IT MATTERS
OPTIONS
TRADEOFFS
RECOMMENDATION
WHAT HAPPENS IF WE DELAY THE DECISION
```

The decision and owner response are recorded in `.ai-team/DECISIONS.md`.
