---
"@omnicourse/backend": patch
---

The planner's checks, the drag preview and the plan generator build only the requirement coverage they read, not the whole degree audit with its term summaries. A drag preview over a full board (30 terms, 300 placements, 300 transcript rows) takes about half the CPU it took. Every answer is unchanged.
