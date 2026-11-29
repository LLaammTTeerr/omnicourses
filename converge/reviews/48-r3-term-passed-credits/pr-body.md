## Summary

This PR changes an academic rule on purpose. It is not a refactor. Dũng decided it on 29 November 2026, at the Project Lead's delegation (R3, option B). A term's passed credits now count only passing courses that the curriculum counts, each at the smaller of its transcript and curriculum credits, as the accumulated credits do. A passed course outside the curriculum adds 0.

```
src/backend/src/rules/audit.ts                  + countedTermCredits; termSummary uses it for passedCredits
src/backend/src/audit/audit.dto.ts              passedCredits gets a description
src/backend/openapi.json                        that one description, regenerated
src/frontend/src/audit/AuditView.vue            title hint on the Passed header
src/frontend/src/audit/messages.ts              passedHint in vi and en
docs/analysis-and-design/adr/0013-...md         amendment: R3 and the reading chosen on #310
.changeset/48-r3-term-passed-credits.md         backend minor, frontend patch
tests (audit.spec, audit.e2e-spec, AuditView.spec)   new tests; one e2e figure changed
```

This pull request carries a rule decision, not a refactor. It sits on top of the convergence stack only so that one chain of pull requests reaches `main`. It stays a draft until the PR below it has merged. Its base is `refactor/cv-46-r2-exempt-term-load`, so the diff shows only this PR.

Task: https://discord.com/channels/1556599748763320410/1576556559708725248

Closes #310.

## Why this design (required)

- **Decision:** `countedTermCredits` sums the term's passing rows whose course the curriculum places in a group, each at `creditsOf(place.course, e.credits)`, the same figure the accumulated credits use. Thể dục counts. A failed improvement adds 0, so the figure is never negative.
- **Alternatives considered:** Leave it: the column keeps counting courses the accumulated total ignores (rejected by the decision). Reading (i) of the spec (not taken). A cap (not taken). The open points took the least-change option: reading (ii), counted against accumulated, no cap.
- **Evidence:** Dũng's note: the count follows the curriculum's own rules, for example the APCS overflow from Computer Science (A) to (C). Issue #310 holds the spec and the answers, #240 the record. The implementer found no open point.

## Evidence it works

- **Before:** A passed course outside the curriculum added its credits to the term's Passed column (e2e term 2024-1: 19).
- **After:**
  - The one assertion that changed: `audit.e2e-spec` term 2024-1 passedCredits 19 to 16, because ZZ101 is outside the curriculum. No other assertion held the old answer.
  - New tests in `audit.spec.ts` (R3 describe): course outside the curriculum; transcript gives more; transcript gives fewer; exempt, pass and Thể dục; (A) tự chọn with and without its overflow target; passed and failed improvement; terms add up to `credits.accumulated`. In `AuditView.spec.ts`: the header hint in both languages.
  - Independent reviewer, high effort: ran the engine at the base and at HEAD over 27 named cases and 400 random transcripts. Every difference was in `terms[].passedCredits` only and matched reading (ii).
  - Round 1 found that only one direction of "the smaller of transcript and curriculum credits" was tested (a mutation to `place.course.credits` passed). A second commit added the other direction. Six mutations of the helper each fail a test.
  - To be read by a person: the header hint, VI 'Tín chỉ đạt trong học kỳ, chỉ tính học phần thuộc chương trình đào tạo.' and EN 'Credits passed this term that count toward your curriculum.' It is a tooltip, so it does not show on touch screens or in the mobile card layout.
  - Counts on the integrated branch, against the layer below (not main): unit-be=1334 unit-fe=1465 e2e=383 browser=76. For reference, main has backend 1132 unit and 364 e2e, frontend 1246 unit and 68 browser.

## Merge danger

- **Door:** one-way for what students see: a term with a course outside the curriculum shows fewer passed credits. The contract changes one description and removes nothing. No migration. No rule reads this column.
- **Blast radius:** small. The Passed column of the term table on the audit page, the `passedCredits` field of the audit API, and the e2e figure for 2024-1.

## Checklist

- [x] Every commit is signed (`git log --show-signature`)
- [ ] CI is green
- [x] I can explain every line in this diff without the AI that wrote it
- [ ] Discord task moved to **Doing** and tagged with this PR number

🤖 Generated with [Claude Code](https://claude.com/claude-code)
