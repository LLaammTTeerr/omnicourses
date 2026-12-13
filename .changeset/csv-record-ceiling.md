---
"@omnicourse/backend": patch
---

A CSV import with more than 2,000 records, empty ones included, is refused with 413 at once, instead of holding the server for up to half a minute.
