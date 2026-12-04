---
"@omnicourse/backend": patch
---

The API contract no longer lists the 401 `session_expired` code for `POST /api/auth/refresh`: no client could ever receive it. A session past its 30-day maximum lifetime gets 401 `unauthorized`, as before.
