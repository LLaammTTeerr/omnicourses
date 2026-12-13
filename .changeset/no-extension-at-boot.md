---
"@omnicourse/backend": patch
---

The API no longer creates the `uuid-ossp` extension when it starts. Every id default uses the built-in `gen_random_uuid()`, so only the migrations change the schema, and a database role without the right to create extensions no longer gets a warning at every start.
