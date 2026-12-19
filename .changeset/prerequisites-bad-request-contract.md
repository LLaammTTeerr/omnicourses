---
"@omnicourse/backend": patch
---

The contract of `PUT …/courses/{courseCode}/prerequisites` now lists the 400 that a body which is not JSON gets (`bad_request`), next to `prerequisite_cycle` and `validation_failed`. Before, that answer matched neither branch of the documented 400.
