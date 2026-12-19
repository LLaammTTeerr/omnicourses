---
"@omnicourse/frontend": patch
---

While a student is over the planner's drag-preview limit, the planner waits for the time the server's `Retry-After` names instead of asking again on every hover. Rows no longer turn to "No preview. Point at this row to try again.", nothing is logged to the console, and the next hover after the wait asks again.
