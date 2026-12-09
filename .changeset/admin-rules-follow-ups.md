---
"@omnicourse/backend": patch
"@omnicourse/frontend": patch
---

Follow-ups of #452 in course administration: an option of a requirement group lists at most 50 courses (`400 arrayMaxSize` on that option), ADR 0022 records that a registration rule saved with nothing in it clears the rule, an e2e step covers that case on a real database, and the registration rule and group options dialogs carry shorter helper text.
