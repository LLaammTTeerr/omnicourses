---
"@omnicourse/backend": patch
---

The API's JSON parser now takes its 100 KiB limit from the constant the CSV import gate compares a body with, so the two can't drift apart. No limit changes.
