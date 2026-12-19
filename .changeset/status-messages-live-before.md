---
"@omnicourse/frontend": patch
---

Status messages that follow an action (no search match, all courses placed, planning, copy notice, program not listed, no plan left, file read, admin notices, course form brought up to date) now appear inside a `role="status"` region that is on the page before the message, so screen readers announce them (WCAG 2.2 SC 4.1.3, technique ARIA22).
