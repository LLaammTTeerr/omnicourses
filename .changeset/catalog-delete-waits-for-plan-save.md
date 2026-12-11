---
"@omnicourse/backend": patch
"@omnicourse/frontend": patch
---

Deleting a catalog course no longer slips past a plan that is being saved with it at the same moment: the delete waits for the save and answers that the course is still in use, so a saved plan never names a course the catalog no longer has.
