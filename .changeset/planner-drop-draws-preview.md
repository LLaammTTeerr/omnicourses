---
"@omnicourse/frontend": patch
---

A drop in the planner draws its result at once from the drag preview's report, which the server already computed for that board, instead of waiting for the save to answer. The save's check replaces it when it arrives (#248).
