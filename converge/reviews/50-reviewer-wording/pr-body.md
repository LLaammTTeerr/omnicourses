## Summary

Thắng read the Vietnamese admin wording when approving #290 and pre-reviewing #293. He gave four optional improvements and, when asked, his sentence for a fifth. They are applied exactly as he wrote them: `arrayMaxSize`, `isCalendarDate`, `isIn` (each form), `isUrl` and `prerequisiteRepeated`. The old `prerequisiteRepeated` sentence said one course even when several codes were listed. English is untouched. One code change: a wording function now also receives whether the rule applies to each value.

```
src/frontend/src/admin/messages/shared.ts   5 Vietnamese sentences; RuleWording gets an `each` parameter
src/frontend/src/admin/problem.ts           passes error.each to the wording function
src/frontend/src/admin/problem.spec.ts      5 expected sentences updated to the new text
.changeset/50-reviewer-wording.md           patch note for @omnicourse/frontend
```

This is a PR of round 3 of the codebase-convergence work, stacked on the one below. It stays a draft until the PR below it has merged. Its base is `refactor/cv-48-r1-past-term-plan-course`, so the diff shows only this PR.

Task: https://discord.com/channels/1556599748763320410/1576629546659225772

Part of #154.

## Why this design (required)

- **Decision:** Use the sentences as the reviewer wrote them. `isIn` is the only rule whose "each" form differs from its plain form ("Mỗi giá trị của <field> phải thuộc: 1, 2, 3" against "<field> phải là một trong các giá trị: ..."), so the wording function takes `each` as a third argument and `problem.ts` passes `error.each`.
- **Alternatives considered:** Leave it (rejected: a reviewer asked, and "giá trị" and "liên kết" were repeated in two sentences). Show option labels instead of raw codes in the "must be one of" sentence (not taken: the forms use radios and selects, so an administrator can hardly reach it). Change the two DTOs that extend `ValidationFailedDto` and key `PATTERN_FIELDS` differently (not taken: other non-blocking notes of the review, unchanged).
- **Evidence:** `shared.ts` lines for `isIn`, `arrayMaxSize`, `isUrl`, `isCalendarDate`, `prerequisiteRepeated`; `wordedFieldError` in `problem.ts`; the table in `problem.spec.ts`.

## Evidence it works

- **Before:** The specs expected the old sentences, for example "Học kỳ mở có tối đa 50 mục".
- **After:**
  - `describeProblem: each reason in words, in both languages` in `problem.spec.ts` pins the five sentences, including the each form of `isIn` ("Mỗi giá trị của Học kỳ mở phải thuộc: 1, 2, 3") and `prerequisiteRepeated` with two codes.
  - There was no separate independent review by an agent. The sentences are a person's, and the diff is 5 strings, one parameter and the specs that pin them. The full check ran on the stack.
  - Verification on the integrated branch: unit-be=1345, unit-fe=1467, e2e=383, browser=76.
  - On the layer below this one (#313): unit-be=1345 unit-fe=1467 e2e=383 browser=76.

## Merge danger

- **Door:** two-way. No migration, no contract change.
- **Blast radius:** low. Only Vietnamese text on admin screens, plus the wording function signature in `shared.ts` and its one caller.

## Checklist

- [x] Every commit is signed (`git log --show-signature`)
- [ ] CI is green
- [x] I can explain every line in this diff without the AI that wrote it
- [ ] Discord task moved to **Doing** and tagged with this PR number

🤖 Generated with [Claude Code](https://claude.com/claude-code)
