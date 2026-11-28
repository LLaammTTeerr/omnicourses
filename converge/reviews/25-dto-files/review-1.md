# Review round 1: 25-dto-files (cvb/25-dto-files, commit 47d4829)

Verdict: approve. No blocking findings.

## What I checked
1. Behaviour / move check: compared every non-import line of the base curriculum-admin.dto.ts with the three DTO files as a multiset. The only difference is `const StorableInteger` becoming `export const StorableInteger` in catalog-admin.dto.ts, which step 4 of the brief requires (curriculum-admin.dto.ts now imports it). Class order inside each file and property/decorator order are unchanged. Exports: the base had 22 exported names; the three files now hold exactly those 22, each once, plus `StorableInteger` (newly exported, see above).
2. Contract: `git diff base..HEAD -- src/backend/openapi.json src/backend/src/database/migrations package-lock.json` is empty. Rebuilt myself (`npm run build && npm run openapi -w src/backend`): `git status --short` clean, openapi.json byte-identical.
3. Tests: base curriculum-admin.dto.spec.ts had 5 it( / 17 expect(; now curriculum-admin.dto.spec.ts (3 it / ... ) + catalog-admin.dto.spec.ts (2 it) = 5 it / 17 expect. Every describe/it/expect line of the base appears verbatim, none extra. The other spec changes (csv-import.service.spec.ts, program-admin.dto.spec.ts) are one import line each. No grant DTO tests existed, so no access-admin.dto.spec.ts (correct). Full `npm test`: backend 80 files / 1234 tests, frontend 94 files / 1407 tests, all pass. Typecheck passes. `npm run lint` passes (43/43); scripts/layers.mjs names no moved symbol, so no table change was needed.
4. Completeness: no `curriculum-admin.dto` import remains for a moved name in src/, test/, scripts/, deploy/, .github/, src/frontend. Docs: design-differences.md line 165 corrected to catalog-admin.dto.ts; ADR 0011 line 33 still says requirement groups live in curriculum-admin.dto.ts, which stays true. Other doc mentions (UserGrantsDto, StorableInteger, CreateCourseDto) name no file. No re-export lines.
5. Structure: depgraph before (base extracted with git archive) and after: same fileCycles and folderCycles, same folder edges; only curriculum-admin -> common rose 30 -> 32 (the two new files importing common). New intra-folder edge curriculum-admin.dto.ts -> catalog-admin.dto.ts (for MAX_INTEGER, StorableInteger); no cycle among the DTO files.
6. Repo rules: no comments in new files, .js suffixes, no new dependency, commit signed (G), Conventional subject, exactly one new .changeset file (empty, correct for a refactor).
7. Scope: off-limits files touched: csv-import.service.ts line 23 and csv-import.service.spec.ts line 5, one import-path line each, which the brief allows. Nothing under advisor/ or ai/, ADR 0011 or test-cases-b2.md.

## Shared names (where they went)
- MAX_INTEGER, StorableInteger: catalog-admin.dto.ts (10 course fields use them; CreditTotalField in curriculum-admin.dto.ts imports them). program-admin.dto.spec.ts and csv-import.service.spec.ts import MAX_INTEGER from there.
- CreditTotalField, OFFICIAL_NOTES_MAX_LENGTH: stay in curriculum-admin.dto.ts (program-admin.dto.ts imports CreditTotalField from there, as before).
- CONFIRM_IMPACT_MAX_LENGTH: catalog-admin.dto.ts (only UpdateCourseDto uses it).
- NAME_MAX_LENGTH: unchanged home common/column-limits.ts.

## Non-blocking
- The implementer's report.md lacks what the brief asked for: where each shared name went and why, the per-file it/expect count table, and the list of the two one-line edits in off-limits files (csv-import.service.ts:23, csv-import.service.spec.ts:5). The commit body does not carry them either. Add them to the report / PR body.
- MAX_INTEGER / StorableInteger describe an int4 column bound, not a course. Housing them in catalog-admin.dto.ts makes the requirement-group and cohort DTOs (curriculum-admin.dto.ts, and program-admin.dto.ts through CreditTotalField) depend on the course DTO file. This follows the brief's "describes most" rule; a later follow-up could move them to common/column-limits.ts next to NAME_MAX_LENGTH.
- CONFIRM_IMPACT_MAX_LENGTH is still exported but nothing imports it (it was like that at the base too).
- `const INT4_MAX = 2_147_483_647` is now declared in both curriculum-admin.dto.spec.ts and catalog-admin.dto.spec.ts. That follows from keeping test text the same; the specs could import MAX_INTEGER later.
