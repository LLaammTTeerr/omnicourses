---
"@omnicourse/backend": patch
"@omnicourse/frontend": patch
---

The import routes look up a session for their larger body limit only when the body may be over 100 KiB, so a flood of small requests with made-up tokens no longer costs a database lookup each after the per-address limit answers 429.
