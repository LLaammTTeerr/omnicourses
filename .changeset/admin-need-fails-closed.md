---
"@omnicourse/backend": patch
---

An admin read or write whose route names no permission is now refused with 403, where it was allowed. No route does this today, so the check fails closed instead of open.
