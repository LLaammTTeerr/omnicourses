---
"@omnicourse/backend": minor
"@omnicourse/frontend": patch
---

The plan generator places the curriculum's internship course (CS404 for APCS 2024 and 2025) in the internship term of the goal (#449), with the placement reason `internship`. A term that is too early is left out as `internship_before_earliest_term` with the earliest term; a past term, one not planned or one that does not offer the course, as `internship_term_not_allowed`; a curriculum with no internship course, as `internship_not_recorded`. An internship term of "none" keeps the course out of the electives the planner picks. The left-out code `internship_rule_not_decided` is removed. The generator screen words the new reasons in Vietnamese and English.
