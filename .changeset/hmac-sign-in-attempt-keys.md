---
"@omnicourse/backend": patch
---

Sign-in attempts are now keyed on an HMAC of the email instead of its plain SHA-256, so the attempt rows in a database backup cannot be matched to emails. No new setting is needed.
