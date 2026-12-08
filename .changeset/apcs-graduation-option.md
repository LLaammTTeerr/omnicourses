---
"@omnicourse/backend": minor
"@omnicourse/frontend": patch
---

The degree audit reads the APCS graduation options (#449): "Kiến thức tốt nghiệp" is met only when an option is fully passed (CS468, or CS469 and CS470), and each group lists its options with `passed` and `started`. A passed CS469 earns no credit and no grade until CS470 is passed: while CS470 is in progress it counts as in progress, otherwise nowhere. Once CS470 is passed, CS469's grade and credits appear in CS469's own term summary. When both options are passed, all their credits count. The plan generator picks an option as a whole, so a goal that avoids the thesis gets the capstone, and it completes a started capstone with CS470.
