---
"@omnicourse/frontend": patch
---

The top bar writes its measured height one frame after it resizes, so WebKit no longer reports a ResizeObserver loop error on every screen.
