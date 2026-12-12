---
"@omnicourse/frontend": patch
---

Paste table takes its delimiter from the first line shaped like a table row, so a caption with a stray tab, `|` or `;` no longer breaks the rows under it.
