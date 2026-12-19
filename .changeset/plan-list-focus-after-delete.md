---
"@omnicourse/frontend": patch
---

After a plan is deleted from the plan list, keyboard focus moves to the next plan, or to the one before it if the deleted plan was the last one. With no plan left it moves to "New plan", or to the page heading if a new plan can't be made. Before, focus fell back to the top of the page.
