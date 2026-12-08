---
"@omnicourse/backend": minor
---

An invalid number setting (`PORT`, `SESSION_TTL_DAYS`, `AI_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`, `AI_DAILY_CALLS_PER_USER`) now stops the backend at start-up with an error that names the setting, never its value, instead of silently using the default (#28 item 8). A blank value still means the default, and `AI_DAILY_CALLS_PER_USER=0` still switches AI off.
