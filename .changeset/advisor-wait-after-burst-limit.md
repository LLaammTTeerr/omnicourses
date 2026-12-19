---
"@omnicourse/backend": patch
"@omnicourse/frontend": patch
---

A student who asks the advisor more than 5 questions in 15 seconds now sees how many seconds to wait, read from the server's `Retry-After`, instead of "The answer could not be completed". The API lets the allowed origin read `Retry-After`, so a screen served from another origin can read it too.
