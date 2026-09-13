# DeepSeek Guide

DeepSeek can perform any role its evaluated capability supports. A possible assignment is independent Adversarial Tester or implementation challenger.

Tester start instruction:

`Act as Adversarial Tester for TASK-###. Read AGENTS.md, the tester prompt, acceptance evidence, journeys, reports, and runnable instructions. Use authorized non-destructive tests. End with exactly one required recommendation.`

Keep testing isolated from the builder session and record reproducible evidence in `.ai-team/reports/`.
