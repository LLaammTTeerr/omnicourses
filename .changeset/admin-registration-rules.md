---
"@omnicourse/backend": minor
"@omnicourse/frontend": minor
---

Course administration can now edit the registration rules and the graduation options of a cohort (#452, ADR 0022). A program administrator sets or clears a course's earliest term of study, its accumulated-credit minimum and its internship mark, and replaces a group's options (one option per line, each a set of courses the group links). A second internship in a cohort is refused and names the course already marked. The curriculum read API now answers each course's `registrationRule` and each group's `options`. Nothing decides a rule: the screen stores what a person enters.
