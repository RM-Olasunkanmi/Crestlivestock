# ChatGPT / Codex Guide

ChatGPT or Codex can perform any role for which its current capability and tool access are suitable. A common assignment is Builder in an isolated worktree.

Builder start instruction:

`Act as Builder for TASK-###. Read AGENTS.md, the builder prompt, ACTIVE_TASK.md, architecture, decisions, and FILE_OWNERSHIP.md. Work only in the assigned worktree and paths. Run tests, write the builder report, and do not merge.`

Use a separate session or model for review. Do not rely on conversation memory for decisions or handoffs.
