# Review round 1: cvb/31-purged-accounts (4c1cb91 on 9a65989)

Verdict: approve. No blocking findings.

## Outcome the batch chose
No production code changed. Its claim is that an account past its purge date whose row is still there already behaves exactly like a missing account in sign-in, sharing and notifications. The claim holds. The reason is the check constraint `ck_users_deletion_pending` (user.entity.ts:14 and migration 1792886400000): `(deletion_requested_at IS NULL) = (purge_after IS NULL)`. So every account in state 3 also has `deletion_requested_at` set, and every `noDeletionWaitingSql` / `isWaitingForDeletion` check already covers it. The batch adds two e2e tests, one ADR 0004 amendment and an empty changeset.

## Table of states (checked against the code)
| | 1 active | 2 deletion requested, purge date not reached | 3 purge date passed, row still there |
|---|---|---|---|
| Sign-in (auth.service.ts signIn) | issues session | issues session, cancels deletion, `accountRestored: true` | `cancelDeletion` matches no row (purge_after > now fails), so 401 "Invalid email or password", same as unknown email (account.e2e "refuses a sign-in once the stored deadline has passed") |
| Session check (authenticate) | ok | null, so 401 (sessions also revoked at request) | null, so 401 (deletion_requested_at is set) |
| Sharing, owner routes (shareOf/share/stop) | work | unreachable: 401 from the guard; `share` also locks with activeOnly and returns 404 | same as 2 |
| Sharing, public read by any viewer (read) | 200 | 404 NOT_SHARED (JOIN filter `noDeletionWaitingSql('u')`; links are also deleted at request) | 404 NOT_SHARED, same filter; pinned by new test |
| Notifications create (createDue INSERT ... SELECT) | rows made | none (filter) | none (same filter); pinned by new test |
| Notifications list / unread count | work | 401 from the guard | 401 from the guard |
| Missing account, for comparison | | | sign-in 401 same body; share rows cascaded away so 404; no recipient row so no notifications; no session so 401 |

There is no viewer account involved in sharing: the read route is public, so "a share it views" has no account-state branch.

## Checks run
1. Behaviour: no production file changed (`git diff --name-only` limited to src/ outside test/ is empty). Nothing moved or was rewritten.
2. Contract: the diff of openapi.json, migrations and package-lock.json is empty.
3. Tests: two tests added, none removed or changed. They seed state 3 with a direct UPDATE that keeps the plan_shares row and the users row, and assert that both rows exist, so the filter is really what they exercise. The notifications test has a positive control: the other student does get `registration_soon`.
4. Completeness: nothing was retired.
5. Structure: no new import. The smallest change that meets the brief.
6. Repo rules: one commit, signed (G), Conventional subject. No comments. Exactly one new .changeset file, empty (`---\n---`), like the merged doc-only changesets. `node scripts/lint.mjs` passes. `tsc --noEmit` passes in src/backend.
7. Scope: only the two e2e specs, ADR 0004 and the changeset. No off-limits file touched. Sign-in and the purge job are untouched.
8. Table: built myself, above. No implementer table was available to compare (report.md does not exist at the stated path).
10. Mutation: the e2e tests ran against the local PostgreSQL (`-t "purge date|waiting for deletion"`). All 4 passed on HEAD. I then made one temporary mutation in both features: the filter became `(noDeletionWaitingSql('u') OR u."purge_after" <= now())` in sharing.service.ts read and in notifications.service.ts INSERT_FOR_EVENT, so both ignore the state for overdue accounts. Both new tests failed and the two "waiting for deletion" tests still passed. I reverted the mutation and the tree is clean.
ADR check: ADR 0004 line 24 (the window after the purge date: sign-in 401, sign-up 409) is still true. ADR 0018 decision 6 ("without the accounts waiting for deletion", filter on deletion_requested_at) is still true because of the constraint. The new ADR 0004 amendment is accurate and written in the document's dated-amendment style.

## Non-blocking
- The ADR amendment says "the session check refuses it", but no state-3 test pins that, and none pins list or count for notifications. It is true by the constraint, and account.e2e already checks that no unrevoked session is left after a real request. Optional: in the new notifications test, keep `gone`'s session (the direct UPDATE does not revoke it) and assert that `GET /api/notifications` and the unread count answer 401.
- ADR 0018 decision 6 lists its tests. Optional: add the new "makes nothing for an account past its purge date that the purge has not removed yet" to that list.
- The implementer's report.md was not found at /tmp/claude-1000/-home-lamter-omnicourses/ee2891ec-152a-4592-ad64-6ac8f4460668/scratchpad/batches/31-purged-accounts/report.md, so I could not check any stated omissions.
