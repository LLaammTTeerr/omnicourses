---
"@omnicourse/backend": patch
---

A number setting with an invalid value still uses its default, and now logs a warning that names the setting (never its value). `AI_DAILY_CALLS_PER_USER=0` switches AI off: every AI request answers 503 `ai_unavailable` before reaching the provider, and nothing is counted.
