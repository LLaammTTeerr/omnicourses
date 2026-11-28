# Review round 2: cvb/26-env-facts (commits 2e8961d, 10338c3)

Verdict: approve.

## Round 1 fixes
1. Restore health port: fixed. ENVIRONMENTS[prod].restoreHealthPattern /^curl -fsS http:\/\/127\.0\.0\.1:(\d+)\/api\/health/ joins the production port group, labelled "restore health check" so the key does not overwrite README#1 of the "(port N)" pattern. Mutation 3101->3999 on deploy/README.md:95 fails "states one port for production" naming "deploy/README.md#1 restore health check". Staging has no such line; undefined there is honest.
2. Trigger branches: fixed. triggerBranchPattern per environment (workflow_run block, lazy over 4-space lines, cannot run into push:; push block). Mutations [staging]->[stage] and [main]->[master] each fail the branch test with a key labelled "deploy.yml#1 trigger".

## Checks
- Mutations (each restored with git checkout, git status clean): setup.sh port, deploy.yml push/workflow_run/dispatch branch, deploy.yml host, README host, README curl port, omnicourse-deploy port and branch: all fail one test, diff names the files.
- Vacuity: renamed ENVS, prod), workflow_run:, push:, production:refs, the == 'production' && and || host anchors, README table label, README "(port N)", the curl line: each throws "<file> does not state the version matched by <pattern>".
- vitest repo-config.spec.ts: 18 pass. Backend typecheck passes.
- No diff under deploy/, .github/, openapi.json, migrations, package-lock.json. One empty changeset. Both commits signed (G), Conventional subjects. No comments, no new dependency, no off-limits files.

## Non-blocking
- The root README.md (lines 11-12) and docs/analysis-and-design/architecture.md (297-298) repeat the hosts and branches and are not compared; outside the four files named in the brief (implementer lists as follow-up).
- Staging host pattern anchors on "|| 'https://", which is looser than the production anchor; fine while url: has one ternary.
- The second commit's trailer says Claude Sonnet 5.5; the session attribution is Opus 5.5 (cosmetic).
