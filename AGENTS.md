# AGENTS.md

OmniCourse helps HCMUS students (APCS first) check their degree progress and plan semesters. Frontend: `src/frontend`. REST API and rule engine: `src/backend`. People start at [README.md](README.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

## The code is the ground truth

- Learn what the app does from the code and its tests. Search `src/` and `scripts/`, not `docs/` or `report/`, and find a file, function, route, setting or rule there before you name it.
- `docs/`, `report/` and `README.md` are records for people and can be out of date. Open an ADR in `docs/analysis-and-design/adr/` only to learn why something was decided.
- When a document and the code disagree about what the app does, the code is right. Say so, and correct the document only when your task covers it. Do not write a document to explain code.
- Copy the nearest existing module, not a description of one.
- Say only what you read or ran in this session, on code that is up to date with `origin/main`. Name what you did not check.

## Hard rules: never

1. **Never let a language model decide an academic rule.** Prerequisites, offering terms, credit caps by training type, requirement coverage and graduation status come only from the rule engine (`src/backend/src/rules`) and its seeded data. A model runs only in F6's goal box and F8, where it may call the engine and explain its results, never override them. Transcripts (F2) and curriculum data (F12) are parsed or entered deterministically. Never load the 2019 summary table or the 2021 course-description booklet as rules. A new or changed academic rule needs an explicit answer from a person.
2. **Never store a school-portal password or automate a registration** on a student's behalf. OmniCourse works from links and from data the student uploads.
3. **Never put personal data into AI tools, prompts, fixtures, logs or issues**: no real transcripts, student IDs, names or secrets. Tests and seeds use synthetic data. The one exception is F8, which may send the signed-in student's pseudonymous record after consent, never identity fields.
4. **Never go around a check**: no deleted or loosened test, no `--no-gpg-sign` or changed signing config, no admin override, no commit on `main`.

## Stack (pinned exactly, do not use ranges)

PostgreSQL 18.6 · NestJS 12.1.3, Nest CLI 12.0.8, Swagger 12.0.2 · Vue 3.5.44 · OpenAPI 3.2.0 · Vitest 5.0.4 · Vite 8.3.4 · TypeScript 6.0.3 · TypeORM 1.1.2 · Node 22.22.1 · npm 11.21.1

npm 10 crashes on this tree: use `npx --yes npm@11.21.1`. Add a dependency with `npm i -E`. Review its install script, then run `npm install-scripts approve <pkg>` or `npm deny-scripts <pkg>`.

## Commands

- `npm run check` while you work: lint, types and the unit specs that import what you changed since `origin/main`. A spec that reads the changed file from disk runs only in `verify`. It prints only what failed.
- `npm run verify` before every push: what CI runs without the database and browser jobs.
- `npm run test:e2e` when you touch the backend (it needs `DATABASE_URL`) and `npm run test:browser` when you touch the frontend. CI runs both on every pull request, and a red one blocks the merge. The `System` workflow runs the system scenarios there too, but a red one does not block.
- After an API change: `npm run build && npm run openapi -w src/backend`, then commit `src/backend/openapi.json`.

## What the code does not show

- English everywhere. One job per function, named constants, no repeated logic, no needless splitting across files. No comments in code: a fact goes into a name, a constant, a test or an ADR.
- Every behaviour change ships with a Vitest test, and every bug fix with a test that failed before the fix. An e2e file seeds what it needs, so it passes alone on a fresh database.
- Every route needs a signed-in user unless it is `@Public()`. Do not add a guard. Never read or return `users.password_hash`.
- A table with a student's rows has `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`; every other key to `users` is `ON DELETE SET NULL`. Account export and deletion rely on it. A credential column's name must match `SECRET_SUFFIX` in `account-export.ts`.
- Model calls go through `LlmService`, as in `src/backend/src/advisor`. A tool handler never takes a user id from the model's arguments. Show no word the model wrote until the whole answer is checked. Never log a prompt, a reply, tool arguments or a provider error message. Every AI screen also works without AI. CI never calls a provider; `npm run test:live -w src/backend` does, and it spends credit.
- Schema changes are migrations; `synchronize` stays `false`.
- `npm run lint` enforces import directions (`scripts/layers.mjs`), plain paths in `import(`, settings through `src/backend/src/config/env.ts` and HTTP calls through `src/frontend/src/api.ts`. Change `layers.mjs` only on purpose.
- Frontend specs run in Honolulu time on purpose. Expect a time as `formatDateTime` writes it.
- In guides (F11), a person checks every portal address, label and step against the school's pages and records "Last checked".
- A decision that outlives one PR (a library, a schema change, a module boundary) gets an ADR in the format of [ADR 0002](docs/analysis-and-design/adr/0002-authentication-and-sessions.md).

## Git and GitHub

Agents may run the whole branch, PR and merge cycle. Instructions from the Project Lead (LamTer) in a session override this file.

- Branch from up-to-date `main`. Every commit is signed; if signing fails, stop and tell the human.
- A PR needs a Conventional Commits title, a changeset (`npx changeset`, or `npx changeset --empty` when nothing ships) and the template filled in, with evidence under "Why this design".
- Squash-merge only when CI is green and a human has approved. Any push dismisses the approval, so leave optional nits for a follow-up PR.
- `main` deploys to production by itself. Run `deploy.yml` by hand only when a human asks for a build tag or the automatic run was dropped. The workflow refuses a manual production run unless a CI run on `main` passed on that commit (a push or a manual CI run, not a pull request run). If it refuses and no CI run is in progress (`gh run list --workflow ci.yml --branch main --limit 3`), run `gh workflow run ci.yml --ref main`, wait for it to pass, then run the deploy again.
- `gh issue edit` and `gh pr edit` fail here. The calls that work are in [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

## Words

The app's own terms are in [GLOSSARY.md](GLOSSARY.md): search it for a word instead of reading it whole.

- **Backlog**, **queue**: the open GitHub issues. **Ignore**: act as if it were not there. **Hold**: wait for the user's word.
- **Adopt**: give the issue a full spec and the label `ready-for-agent` or `ready-for-human`.
- **Block**: add the issue dependency, or a `Blocked by:` line at the top of the issue for a condition.
- **Park**: `gh issue close <n> --reason "not planned" --comment "PARKED: <why, and what would reopen it>"`. **Archive**: the same without a comment.
