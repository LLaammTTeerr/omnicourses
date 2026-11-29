---
"@omnicourse/backend": minor
"@omnicourse/frontend": patch
---

A validation error of an administration route (and of PATCH /api/users/me) now also lists `fieldErrors`: for each problem the field, the rule that failed and the values it names, beside the unchanged English `message` list. The admin screens use it to show each field error in the page language.
