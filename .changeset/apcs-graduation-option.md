---
"@omnicourse/backend": minor
"@omnicourse/frontend": patch
---

The degree audit reads the APCS graduation options (#449): "Kiến thức tốt nghiệp" is met only when an option is fully passed (CS468, or CS469 and CS470), each group lists its options with `passed` and `started`, a course of an option counts only while every course of that option is passed or in progress (CS469 alone earns no credit), and the plan generator completes a started capstone with CS470.
