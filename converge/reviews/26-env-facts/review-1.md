# Review of 26-env-facts, round 1

Branch cvb/26-env-facts, one commit 2e8961d (G, "test(config): compare the ports, hosts and branches of both environments"). Diff: .changeset/26-env-facts.md (empty changeset) and 35 added lines in src/backend/src/repo-config.spec.ts.

Verdict: changes requested (two coverage gaps, both small to fix).

## Blocking

1. src/backend/src/repo-config.spec.ts:145-151 (port group). deploy/README.md:95 has a hard-coded production port in the restore runbook: `curl -fsS http://127.0.0.1:3101/api/health`. The survey lists deploy/README.md:95 as one of the port facts. No pattern reads it. Proof: changing it to 3999 leaves all 18 tests passing. A port move would leave the runbook's health check on the old port, which is the drift this test exists to catch.
   Fix: add `versionsIn(DEPLOY_README, /^curl -fsS http:\/\/127\.0\.0\.1:(\d+)\/api\/health/)` to the production port comparison (the snippet sets `env=prod`). Or, if it is left out on purpose, add a named constant that says why.

2. src/backend/src/repo-config.spec.ts:161-167 (branch group). deploy.yml's triggers decide which branch deploys each environment: `workflow_run: ... branches: [main]` (production) and `push: branches: [staging]` (staging). The test reads only the workflow_dispatch guard line `production:refs/heads/main | staging:refs/heads/staging`. Proof: changing `push: branches: [staging]` to `[stage]` leaves all tests passing, even though deploy.yml then disagrees with omnicourse-deploy and the README about the staging branch.
   Fix: also read the trigger branches, anchored on the trigger key. For example, use /^  push:\n    branches: \[([\w-]+)\]/ for staging and /^  workflow_run:\n(?:    .*\n)*?    branches: \[([\w-]+)\]/ for production, and add them to the per-environment branch comparison (store each pattern in ENVIRONMENTS, as hostPattern is stored).

## Non-blocking

- spec:140. The staging host pattern `/\|\| 'https:\/\/([^']+)'/` anchors on the `||` operator, not on the word staging. It is stable today because only one `||` URL exists. Anchoring on `'production' && '...' || 'https://...'` as one expression would tie both hosts to the same line.
- expectOneVersion takes the first file as the reference. When the first file is the mutated one (port in omnicourse-deploy), the diff shows README and setup.sh as the files that differ. The message still names all the files, but it points at the wrong side. This comes from the existing helper, so it is acceptable.
- The root README.md:11-12 also states both hosts and the staging branch. It is outside the four files the brief names, but it is the same fact. It could be added in a follow-up.

## Checked

1. Behaviour: no production code moved. The added describe block reuses the existing versionsIn/expectOneVersion/read helpers unchanged.
2. Contract: `git diff --stat` touches only the changeset and the spec. Nothing changed in openapi.json, the migrations or package-lock.json.
3. Tests: only additions (6 tests via it.each). No it/expect was removed. The suite passes 18/18 on the branch.
4. Completeness: nothing was retired.
5. Structure: no new imports. The block is small and uses the existing style.
6. Repo rules: no comments, no magic numbers (paths are named constants), no dependency. The commit is signed (G) with a Conventional subject. There is exactly one new .changeset file (empty, per CONTRIBUTING for test-only work). Typecheck passes (exit 0) and lint passes.
7. Scope: no off-limits files touched. `git diff --stat -- deploy .github` is empty.
8. The four mutations from the brief each failed exactly one test, and the diff named the file key (setup.sh port 3101->3201, deploy.yml staging branch, README production host, omnicourse-deploy staging port 3102->3202).
9. Vacuity: each anchor was broken in turn (omnicourse-deploy `port`, setup.sh `ENVS=`, deploy.yml `== 'production'`, `|| '`, `production:refs/heads`, README `(port N)`, `| staging |` and the backticked branch cell). Each failed with "<file> does not state the version matched by <pattern>". None passed on an empty match.
10. `git status --short` in cv-build-be is empty after all temporary edits.

The implementer's report.md was not present at scratchpad/batches/26-env-facts/report.md, so its stated omissions could not be checked against these gaps.
