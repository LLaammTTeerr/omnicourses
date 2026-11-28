# ADR 0004: Account export and deletion

- Status: accepted
- Date: 2026-10-24
- Deciders: Lâm (owner of `auth`, `users`, `account`)

## Context

The privacy NFR (Vision §6) requires "export and deletion of a whole account", under Luật 91/2025/QH15. Every module will add tables holding a student's data (plans, transcripts, advisor usage), written by five different people.

## Decisions

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **`GET /users/me/export` reads every table whose `user_id` references `users(id)` from the PostgreSQL catalog, and only the rows the student owns** (`user_id` = them; a row that merely references them, such as `viewer_id`, belongs to someone else and is not exported), in one read-only `REPEATABLE READ` snapshot, and never selects columns named like credentials (suffix `_hash`, `_token`, `_secret`, `_key`, `_password`, `_sub`, `_salt`, `_seed`, in snake_case or camelCase) | Each module registers its own export section | A forgotten section leaves data out of the export without anyone noticing. With the catalog, completeness follows from the existing rule that every user table references `users(id)`. The e2e test checks that every such table appears and that no secret-named key does. |
| **`DELETE /users/me` asks for the password again**; 403 on a wrong one, 10/min rate limit | Bearer token alone | A stolen token alone cannot wipe an account. 403, not 401, because the client treats 401 as "signed out". |
| **30-day grace period** (`ACCOUNT_DELETION_GRACE_DAYS`): every session is revoked at once, and **signing in again before the deadline cancels the deletion**. The deadline is stored on the row (`users.purge_after`) when the student asks. *Since 25 November 2026 a deletion request also deletes the links of the account's shared plans, in the same transaction ([ADR 0010](0010-public-pages-and-guide-content.md), amendment of 25 November 2026).* | Immediate hard delete; locked account restored by an admin; deadline computed from the current setting | Lets a student undo a mistake without email (none is sent yet) or staff. Sign-in returns `accountRestored: true` so the UI can say so. A stored deadline is the one the student was shown: changing the setting later doesn't move it, and a sign-in after it is refused like an unknown email even if the hourly purge hasn't run yet. |
| **Purge is a hard `DELETE FROM users`**, one account at a time, cascading to every user table, run at start-up and hourly by a plain interval | `@nestjs/schedule`; soft delete kept forever; one `DELETE` for every due account | One idempotent statement per account needs no scheduler dependency, and an account whose rows can't be deleted doesn't hold back the others. E2e tests read the catalog and fail if a `user_id` key to `users` lacks `ON DELETE CASCADE`, if a key to `users` in another column (`reviewed_by`) is neither `SET NULL` nor `CASCADE` (`SET NULL` keeps the other student's row when this one is purged), if any key into a user table (grandchild, composite, self-reference, `SET NULL` on a `NOT NULL` column) would block the delete, or if a table the purge deletes from has no `user_id` of its own and so would be missing from the export. |

## Consequences

- A new table with a `user_id` that references `users` is exported and purged automatically. A credential column must be named with one of the secret suffixes.
- An email stays taken during the grace period: sign-up answers 409, and signing in restores the account.
- The purge runs hourly, so an account can outlive its deadline by up to an hour. In that window sign-in answers the generic 401 `Invalid email or password` (it doesn't reveal that the account existed) and sign-up still answers 409. Accepted by the Project Lead; there is no inline purge.
- Google-only accounts (no password) cannot confirm deletion yet. Handle this with Google OAuth.
- Nightly backups (`omnicourse-backup.timer`, 7 days kept) and pre-deploy dumps (14 kept) hold purged accounts until they rotate out; the backup retention is stated in the privacy notice (`/privacy`).
- 2026-11-26: The secret-name rule matches a suffix only, so a plural such as `input_tokens` is exported: it is the student's usage data. The e2e test flags any other column that looks like a credential.
- 2026-11-26: The export skips the copy of a foreign key that PostgreSQL makes on a partition, because the SELECT on the parent table already reads the partition's rows. It also skips a key from `users` to `users`, because those rows are other accounts.
- 2026-11-26: The export writes a `date` column as the `YYYY-MM-DD` text it holds (architecture.md, section 6, Dates).
- 2026-11-26: Two sign-ins at the same time to an account that waits for deletion (a double-click, two tabs) both succeed. The second one finds the deletion already cancelled and still treats the account as restored.
- 2026-11-26: Every sentence of the privacy notice (`src/frontend/src/privacy/messages.ts`) states what the code on `main` does. A PR that changes that behaviour also changes the sentence. The sources are the migrations of the user tables (what is stored), this ADR and `ACCOUNT_DELETION_GRACE_DAYS` (deletion), `deploy/server/omnicourse-root` and the architecture document's "Backups" row (backups), and ADR 0003 (AI).
- 2026-11-28: An account past its purge date whose row the hourly purge has not removed yet is gone everywhere, not only at sign-in (Project Lead, 28 November 2026). No second condition is needed: `purge_after` is set and cleared together with `deletion_requested_at` (constraint `ck_users_deletion_pending`), so `noDeletionWaitingSql` already hides such an account from the shared-plan read and from the notification recipients, and the session check refuses it. E2e tests "opens nothing for an account past its purge date that the purge has not removed yet" (`plan-sharing.e2e-spec.ts`) and "makes nothing for an account past its purge date that the purge has not removed yet" (`notifications.e2e-spec.ts`) pin it.
- 2026-11-28: Whether an account waits for deletion, and the lock on its `users` row that a per-student write takes so a deletion request cannot fall between the check and the write, come from `src/backend/src/users/account-state.ts`: `isWaitingForDeletion`, `noDeletionWaitingSql`, `lockAccountRow`, `lockAccountStates` and `deletionStateOf`. Each caller still chooses its lock mode (`ROW_LOCK`). The lint rule `identifier-home` keeps the column name inside `users/` and the migrations.
