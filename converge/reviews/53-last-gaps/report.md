'# 53-last-gaps report

## Commits (branch cvb/53-last-gaps, base 880886f4)
1. 405f7cd6 refactor(audit): the audit controller answers a 409 with outcome.status as its code instead of typing the two codes again. The constant AUDIT_UNAVAILABLE_CODES (rules/types.ts, built into the DTO enum and openapi.json) is the one definition.
2. 1fa649b0 refactor(plans): plans/api.ts imports CreditCaps from audit/api.ts and re-exports it (sharing and the plans spec read it from plans). The edge plans -> audit already existed, so no layers.mjs change.
3. cba9b52d test(repo): rule no-logged-error-text in scripts/lint.mjs (failureLogHomes in layers.mjs, 2 spec cases). bootstrap-cli.ts now reports via failureReport (as migrate and seed do). Its own refusals (usage line, BootstrapRefused, now with a readonly reason field) are printed as authored operator text.
4. 85b6fcb8 + c17d661d test(database): pins of the SHA-256 of every migration file, in src/backend/src/database/migration-pins.spec.ts.
5. 3455503c test(repo): rule file-cycle (fileCycleExceptions in layers.mjs, starts with the three curriculum entities; 4 spec cases).
6. b720d548 docs: one line each in ADR 0020 and architecture.md; plus the empty .changeset/53-last-gaps.md.

## Left out or changed from the brief
- Item 1: the audit'\''s premise is mostly wrong. Outside admin/ the frontend compares an error code in ONE place: audit/api.ts (AUDIT_UNAVAILABLE_CODES, already compared with the openapi.json enum by audit/api.spec.ts, and the backend list is the source of that enum). Auth, account, plans, sharing, onboarding, transcript, notifications and guides branch on status (FailureKind) only. So I made no new constants file and no new spec: it would be a second definition or a redundant tie. dashboard/ was not touched and holds no code comparison of an error.
- Item 4: the pin spec is NOT in migrations/index.spec.ts. verify.sh'\''s contract step fails on any diff under the migrations folder except index.ts, so a spec there cannot pass. It sits in database/migration-pins.spec.ts; index.spec.ts is unchanged.
- Item 5: type-only imports (import type / export type statements) are not counted for cycles. The existing folder rules count them, but doing so finds two more cycles (rules/credit-caps.ts with rules/types.ts, and all of frontend admin/ through shared types), harmless at run time, one in rules/ which I may not touch. This matches the depgraph numbers in the brief (one backend cycle, none in the frontend). import { type X } still counts.

## What the new checks cannot catch
- no-logged-error-text: a message copied into a variable or built in a helper before the log call; a log helper not named console.* or *logger.*; template literals with nested backticks inside the call.
- file-cycle: cycles made only of type-only statements; imports that do not resolve to a file (packages, json); spec and testing files are skipped.
- pins: a migration that is deleted shows as a pin for a missing file (caught); a changed migration whose pin is changed in the same commit is a review matter.

## Bite evidence (each made, failed, restored)
- Log text: the old bootstrap-cli.ts back in place -> bootstrap-cli.ts:14: [no-logged-error-text] ...
- Cycle: two temp files in health/ importing each other -> [file-cycle] Import cycle between files: .../zz-a.ts <-> .../zz-b.ts
- Pin: one space appended to 1795700000000-...student-id-and-class-name.ts -> FAIL ...is the file that was pinned; deleting a pin line -> FAIL ...has a pin.
- Code rename: not run separately; a renamed AUDIT_UNAVAILABLE_CODES value changes the DTO enum and fails openapi-document.spec.ts and audit/api.spec.ts against the contract.

## Look twice
- BootstrapRefused now exports a reason field (same text as message); the CLI prints it. Behaviour of the operator output is unchanged.
- Error messages of the lint rule name layers.mjs; failureLogHomes is never ratcheted (no failure-kind.ts log call carries a message).
- The e2e step took 22 minutes because of load, not the change.

## Verify
COUNTS unit-be=1384 unit-fe=1472 e2e=383 browser=76   (baseline 3c4da22: 1132 1246 364 68)
RESULT: ALL PASS (typecheck lint unit-be unit-fe build e2e openapi contract browser)
'
