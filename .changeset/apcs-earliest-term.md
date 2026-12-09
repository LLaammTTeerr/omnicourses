---
"@omnicourse/backend": minor
"@omnicourse/frontend": minor
---

The plan check and the plan generator follow the APCS registration rules (#449). A course placed before its earliest term in the cohort's calendar is the violation `before_earliest_term` (CS404 from year 3 term 3, CS468 and CS469 from year 4 term 2, for APCS 2024 and 2025), and CS470 outside the term right after CS469 is the violation `not_directly_after`; each issue names the `requiredTerm`, and the second its `afterCourseCode`. The generator places these courses only where they are allowed. The degree audit lists the curriculum's registration rules (`registration`). A shared plan shows the earliest-term check and withholds the other, which may read the transcript. The planner screen words both issues in Vietnamese and English. Course administration reads and edits the course a course is registered right after (`directlyAfter` in the registration rule), so editing CS470's rule keeps its CS469.
