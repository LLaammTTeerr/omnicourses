---
"@omnicourse/backend": minor
---

Every 4xx answer of the API now carries a stable `code` (for example `invalid_credentials`, `email_taken`, `session_expired`, `wrong_password`, `not_found`, `validation_failed`, `too_many_requests`) in the body `{ statusCode, code, message }`, and no longer Nest's `error` field. Status codes and messages are unchanged. This includes the 413 for a JSON body over the size limit, which is `payload_too_large`.
