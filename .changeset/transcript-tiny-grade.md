---
"@omnicourse/backend": patch
---

A transcript grade too small to write without an exponent, such as 1e-7, now gets the same 400 as any grade with more than one decimal. It was a 500.
