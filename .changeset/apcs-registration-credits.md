---
"@omnicourse/backend": minor
"@omnicourse/frontend": patch
---

The plan check and the plan generator apply the 140 accumulated credits needed to register CS468, CS469 or CS470 (#449), from term 1 of 2026–2027 for every cohort. A course is registered in the term before the one it is placed in, and only the courses finished by then count: passed courses of the curriculum that count toward the total, so not physical or defence education, not courses outside the curriculum, and not CS469 before CS470 is passed. Below the minimum is the violation `registration_credits_below_minimum`, with `credits` and `limit`; a shared plan withholds it. The generator waits with such a course until the plan reaches the minimum. The degree audit gives each registration rule's `creditMinimum`, `creditMinimumFrom`, `credits` and `creditStatus`. The planner screen words the new issue in Vietnamese and English.
