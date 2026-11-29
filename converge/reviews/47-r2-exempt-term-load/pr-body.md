## Summary

This is not a refactor: it changes an academic rule on purpose. Dũng decided it on 29 November 2026, at the Project Lead's delegation (issue #309 holds the spec and his answers, #240 the record). A course the transcript marks exempt no longer counts toward a term's load, in the audit and in a plan term.

```
src/backend/src/rules/            countsInTermLoad; termSummary adds loadCredits; planner skips exempt courses
src/backend/src/{audit,plans,sharing}/*.dto.ts, openapi.json   loadCredits added, descriptions changed
src/frontend/src/audit/           Load column shows loadCredits, with a note
docs, GLOSSARY.md, ADR 0012, ADR 0013   rule recorded
.changeset/                       backend minor, frontend patch
tests                             new and changed (below)
```

This pull request carries a rule decision, not a refactor. It sits on top of the convergence stack only so that one chain of pull requests reaches `main`. It stays a draft until the PR below it has merged. Its base is `refactor/cv-45-admin-parts-nits`, so the diff shows only this PR.

Task: https://discord.com/channels/1556599748763320410/1576552307745619988

Closes #309.

## Why this design (required)

- **Decision:** Điều 7.1.b counts new, retaken and improvement courses, so exempt rows leave the load. Dũng's three answers: (1) the audit Load column and the load checks drop exempt courses, the dashboard keeps showing every course; (2) both caps (maximum and minimum) use the same load without exempt courses; (3) a plan term leaves out a course the transcript records as exempt. `TermSummary.credits` still sums every row; the new `loadCredits` is what the caps check.
- **Alternatives considered:** Leave it (rejected: the audit flagged 2024-1 as above maximum because of 4 exempt credits). Change `credits` itself (rejected: the dashboard and the attempt list add up to it). Apply the audit's row deduplication in the planner (rejected after review: the decision does not say it). Apply the exemption to the maximum cap only (rejected: answer 2 says both).
- **Evidence:** Issue #309 (spec and answers), #240; Điều 7.1.b; `rules/credit-caps.ts` (`countsInTermLoad`), `rules/audit.ts` (`termSummary`), `rules/plan-issues.ts` (`exemptSittings`: a course is left out only when every row of it in that term is exempt); ADR 0012 and 0013, dated 29 November 2026.

## Evidence it works

- **Before:** The audit counted exempt courses in the load.
- **After:**
  - Changed assertions, old to new:
    - `audit.e2e-spec.ts` "summarises each term, with the APCS caps": 2024-1 gains `loadCredits` 19 (credits stay 23); violations `['above_maximum 23/22']` to `[]`; the citation check moves from `terms[0]` to `terms[2]`.
    - `AuditView.spec.ts`: '9 TC, dưới mức tối thiểu 10 TC' to '5 TC, ...'; term credits '9' to '5' (fixture `loadCredits` is 5).
    - `plan-issues.spec.ts`: "counts it when the term keeps a graded row of it too, as the audit does" replaced by "counts it when the term holds another row of it beside the exempt one, in either order" (graded, in_progress and pass beside exempt).
    - `openapi.json` drift test: file regenerated.
  - New tests: 6 in `audit.spec.ts`, 1 in `credit-caps.spec.ts`, plan-issues cases, 1 in `AuditView.spec.ts`; all use synthetic codes.
  - Independent review: three rounds at high effort. It ran synthetic inputs at the base and at HEAD (18 audit and 22 plan cases); every difference is covered by the answers. It changed the rule's code with three mutations, each failed a test. Round 1 found that the planner had reused the audit's row deduplication, which the decision does not say; it now leaves a course out only when every row of it in that term is exempt (last commit ab3a64c7 made two contract descriptions say so exactly).
  - To be read by a person: the note under the load column, VI 'Không tính học phần được miễn (Điều 7.1.b).' and EN 'Exempt courses are not counted (Điều 7.1.b).'
  - Counts on the integrated branch: unit-be=1326 unit-fe=1464 e2e=383 browser=76. The layer below is the comparison, not main. For reference, main has backend 1132 unit and 364 e2e, frontend 1246 unit and 68 browser.

## Open points kept as they are today

1. Planner, mixed rows: a plan term with an exempt row and another row of the same course still counts the course; the audit may leave it out (in_progress plus exempt: audit load 8 with below_minimum 8/10, planner 12).
2. Audit tie: a pass row and an exempt row of one course in one term tie, so row order decides the load (pass first 12, exempt first 8 and flagged).
3. Shared plan with transcript checks off passes no transcript, so it counts a course the owner's planner leaves out (`sharing.dto.ts:95` reads as if it applied to every shared plan).
4. An exempt course with unknown credits now gives `load_below_minimum` instead of `load_not_checked`; `credits_not_recorded` is still reported.
5. An exempt row in a different term than the plan placement: the placement still counts.

None of them is decided here; each needs a person.

## Merge danger

- **Door:** One-way for what students see: a term can lose an above-maximum flag or gain a below-minimum one, and the planner's term load can drop. The contract gains `loadCredits` and four descriptions change; nothing is removed. No migration.
- **Blast radius:** Medium. The audit term table and flags, the planner's load issues, shared plans, and the OpenAPI contract. The dashboard does not change.

## Checklist

- [x] Every commit is signed (`git log --show-signature`)
- [ ] CI is green
- [x] I can explain every line in this diff without the AI that wrote it
- [ ] Discord task moved to **Doing** and tagged with this PR number

🤖 Generated with [Claude Code](https://claude.com/claude-code)
