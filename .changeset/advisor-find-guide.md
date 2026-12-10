---
"@omnicourse/backend": minor
"@omnicourse/frontend": minor
---

The advisor can link a published OmniCourse guide when a student asks how to do a school task. The model finds guides with a read-only `find_guide` tool and picks one by id; the server shows the guide's own title and the screen links its page, so no link text comes from the model. When no checked guide covers the task yet, the answer says so.
