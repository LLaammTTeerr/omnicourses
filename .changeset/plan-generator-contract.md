---
"@omnicourse/backend": minor
---

POST /plans/generate publishes the plan generator's contract: a planning goal in, an unsaved plan out, with a reason code on every placement, the rule engine's issues for the whole plan, and what was left out. It answers 501 `plan_generator_not_built` until the planner ships.
