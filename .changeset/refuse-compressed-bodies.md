---
"@omnicourse/backend": patch
"@omnicourse/frontend": patch
---

Every API route now refuses a request body sent with a `Content-Encoding` other than `identity`: 415 with code `unsupported_content_encoding`, before the body is read. Only the four CSV import routes did before; the others inflated gzip, deflate and br bodies. Uncompressed requests are unchanged.
