---
"@omnicourse/backend": patch
"@omnicourse/frontend": patch
---

Deleting a catalog course or a requirement group no longer slips past a plan that is being saved or created with it at the same moment: the delete waits for the save and answers that the item is still in use. A saved plan never names a course the catalog no longer has, and a save naming a group no longer fails with a server error.
