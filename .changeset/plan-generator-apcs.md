---
"@omnicourse/backend": minor
---

POST /plans/generate builds a plan for an APCS student: compulsory courses first, then the electives the rule engine reports close a gap (courses to avoid last, marked `avoided_but_needed`), within the credits per term and the credit cap, each placement with its reason, and the engine's check of the whole plan. It also reports the estimated graduation term, the parts of the goal it cannot meet and what it left out, takes an optional internship term, and answers 409 `program_not_supported` for other programs.
