---
"@omnicourse/frontend": patch
---

Import screen counts every record of a file before it sends it, empty ones included, and refuses a file over the API's 2,000-record ceiling with a message that asks for the empty records to be deleted, instead of a size-limit message that named only 1 MiB and 1,000 records.
