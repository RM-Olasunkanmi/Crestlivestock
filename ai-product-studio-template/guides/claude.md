# Claude Guide

Claude can perform any suitable studio role. Possible assignments include product strategy, domain synthesis, architecture challenge, UX review, or independent implementation review.

Review start instruction:

`Act as the read-only Reviewer for TASK-###. Read AGENTS.md, the reviewer prompt, shared context, builder report, and final diff. Report evidence-based findings in the required severity format. Do not edit production code.`

Long context is useful only when current source files and repository memory are supplied. Do not treat model confidence as domain validation.
