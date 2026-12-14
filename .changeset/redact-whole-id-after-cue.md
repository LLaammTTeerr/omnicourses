---
"@omnicourse/backend": patch
---

The advisor's redaction now removes every digit of a student ID typed right after "của": "MSSV của 99999001" used to reach the model as "MSSV của 999[student ID removed]". It also removes a number of 13 digits or more after a student-ID or citizen-ID cue, which used to reach the model whole or with its first digits.
