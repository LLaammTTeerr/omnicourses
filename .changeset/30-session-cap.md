---
"@omnicourse/backend": patch
---

A session now ends 30 days after sign-in even when SESSION_TTL_DAYS is set above 30; sign-in and refresh never give an expiry later than that.
