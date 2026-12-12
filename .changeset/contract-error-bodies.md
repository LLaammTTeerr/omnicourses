---
"@omnicourse/backend": patch
---

The API contract now matches what the server sends. An error's `message` is a string or a list of strings; it said object. Sign-in, sign-up and account deletion document their 400. The prerequisites route documents both of its 400 bodies. `user-agent` is optional. Every path parameter the server parses as a UUID is documented as one.
