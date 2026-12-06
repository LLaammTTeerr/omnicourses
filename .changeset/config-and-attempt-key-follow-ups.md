---
"@omnicourse/backend": patch
---

A bad `SESSION_TTL_DAYS` now warns once at start-up instead of at every sign-in. Number settings take plain digits only, so `-0`, `0.0` or `1e3` is a bad value that keeps the default. The advisor's 503 documentation lists AI being switched off.
