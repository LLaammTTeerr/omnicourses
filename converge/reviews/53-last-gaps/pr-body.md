## Summary

Three rules the repo states had no check. Lint now fails on an import cycle between files, and on a backend log that carries an error's message or stack. A new spec fails when an existing migration file changes. Two small code fixes came with them: the bootstrap CLI no longer prints `error.message`, and `CreditCaps` is declared once.

```
scripts/lint.mjs, lint.test.mjs, layers.mjs                 + file-cycle rule, + no-logged-error-text rule
src/backend/src/database/migration-pins.spec.ts             new: SHA-256 pin of every migration
src/backend/src/curriculum-admin/bootstrap-cli.ts           reports a failure like migrate.ts and seed.ts
src/backend/src/curriculum-admin/access-admin.service.ts    BootstrapRefused.reason, so refusals still print
src/backend/src/database/failure-report.ts                  exports the failure exit code (one copy)
src/backend/src/audit/audit.controller.ts                   409 code is the outcome status, not a retyped string
src/frontend/src/plans/api.ts                               reads CreditCaps from audit/api.ts
ADR 0020, architecture.md                                   one line per new check
.changeset/53-last-gaps.md                                  empty: nothing a user sees
```

This pull request is separate from the stack: its base is `main`. It is the last one of the convergence work: the small ownership and enforcement gaps an independent final audit listed, which the Project Lead chose to have done (answer "B", 30 November 2026).

Task: https://discord.com/channels/1556599748763320410/1576903755729739816

## Why this design (required)

- **Decision:** Each rule gets the narrowest check that has no false positive on the current tree. File cycles are read from the import graph lint already builds; the one listed exception is the three curriculum entities (ADR 0020). The log rule fails on `message` or `stack` of an error in backend logging, outside the module that owns failure logging. The pin spec holds one SHA-256 per migration, fails naming the file, and fails when a migration has no pin.
- **Alternatives considered:** Leave the rules unchecked (rejected: the audit found the bootstrap CLI already broke the log rule). Count type-only imports in the cycle rule (rejected for now, see below). Put the pins in `migrations/index.spec.ts` (rejected: `verify.sh` fails on any diff in that folder except `index.ts`).
- **Evidence:** Different from the plan:
  - Outside the admin screens the frontend compares an error code in one place only (`audit/api.ts`), already tied to the contract's enum by `audit/api.spec.ts`. No new code list was needed. The only real copy was the audit controller's retyped code.
  - The pins live in `src/backend/src/database/migration-pins.spec.ts`, outside the migrations folder.
  - The file-cycle rule does not count type-only imports. That hides two harmless cycles that ADR 0020 names (`rules/credit-caps.ts` with `rules/types.ts`, and `admin/` through shared types). A reviewer may ask for them to count; they would then join the exception list.
  - `plans -> audit` already exists in the frontend edges, so `CreditCaps` needed no new exception.

## Evidence it works

- **Before:** A byte changed in a migration, a new file cycle, or `console.error(error.message)` passed every check.
- **After:** Each new check was made to fail on purpose by the implementer and again by the independent reviewer, then restored:
  - One byte added to `1794218005469-create-plans.ts`: `migration-pins.spec.ts` fails, naming the file.
  - A two-file cycle in backend `plans/` and in frontend `plans/`: lint fails with `[file-cycle]`, naming both files.
  - `console.error(error.message)` in `database/migrate.ts`: lint fails with `[no-logged-error-text]`.
  - Tests that pin it: 6 new cases in `scripts/lint.test.mjs`; `migration-pins.spec.ts` (pin per file, no file without a pin, no pin without a file, CRLF copy hashes the same).
  - Three commits after the review: pins hash with LF line endings; the ADR sentence names what the log rule cannot catch; the failure exit code is one constant.
- **Independent review (approve, no blocking finding):**
  - `openapi.json`, existing migrations and `package-lock.json` are unchanged.
  - No folder edge was added; nothing under `rules/`, `ai/`, `advisor/` or `dashboard/` was touched.
  - Behaviour is the same, except that a bootstrap failure other than a refusal now prints the failure report.
  - No test was lost or loosened.
- **Counts:** unit-be=1385 unit-fe=1472 e2e=383 browser=76. Baseline, `main` before this pull request: unit-be=1349 unit-fe=1472 e2e=383 browser=76.

## Merge danger

- **Door:** Two-way. No migration, no contract change: `openapi.json` and every existing migration file are untouched.
- **Blast radius:** Small. Lint and CI could fail on a tree that is clean today if a rule is wrong. The bootstrap CLI output changes for non-refusal failures. The 409 body of the audit route and the `CreditCaps` type keep their shape.

## Checklist

- [x] Every commit is signed (`git log --show-signature`)
- [ ] CI is green
- [x] I can explain every line in this diff without the AI that wrote it
- [ ] Discord task moved to **Doing** and tagged with this PR number

🤖 Generated with [Claude Code](https://claude.com/claude-code)
