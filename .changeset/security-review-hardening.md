---
'@omnicourse/backend': patch
---

Harden the API after a security review: patched body-parser, multer and csv-parse, and an admin request without the grant is refused before it takes the shared admin-write lock.
