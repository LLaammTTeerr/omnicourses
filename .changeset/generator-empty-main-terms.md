---
"@omnicourse/backend": patch
"@omnicourse/frontend": patch
---

The plan generator shows a main term it leaves empty, such as year 4 term 1 of the default APCS 2024 and 2025 plans, with its 0 credits and the rule engine's minimum-load flag, instead of skipping it silently (#739).
