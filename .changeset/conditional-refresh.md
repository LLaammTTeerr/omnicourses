---
"@omnicourse/backend": patch
---

Two token refreshes sent at the same moment no longer both succeed: one gets the new token and the other is refused, so no answer carries a token that is already dead. A refresh that races a sign-out is refused too.
