# ADR 0002: Authentication and sessions

- Status: accepted
- Date: 2026-10-23
- Deciders: Lâm (owner of `auth`, `users`)
- Reviewer: Triết (Backend Lead)

## Context

F1 (Vision §5) needs sign-up and sign-in. The security NFR (Vision §6) requires "passwords hashed with a modern algorithm" and "sessions that rotate, expire and can be revoked". Every other module needs to know who is calling by 29 Oct (Work Breakdown, Handoffs).

## Decisions

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **Opaque random token (32 bytes, base64url), stored only as SHA-256** in a `sessions` row | JWT (`@nestjs/jwt`) | Revocation needs a server-side row either way, so a JWT adds a library and a signing key without removing the lookup. A leaked database exposes no usable token, only hashes. `auth.service.spec.ts` asserts the stored hash is the token's SHA-256. |
| **Rotation on `POST /auth/refresh`**: new token, same session row, expiry restarts, old token dead at once | Fixed-lifetime tokens | Meets "rotate" and "expire". The e2e test checks that the old token returns 401 right after a refresh. |
| **Expiry 7 days** (`SESSION_TTL_DAYS`) | Short access token + refresh token pair | One token type is simpler for a student project. The client refreshes on start-up, so an active user never sees the expiry. |
| **Revocation**: `POST /auth/sign-out` (this device), `DELETE /auth/sessions/:id` (any of my devices) | Sign-out only | "Can be revoked" covers a lost phone. `revoke()` is scoped by `user_id`, so nobody can revoke someone else's session (unit test). |
| **Bearer header**, not cookies | httpOnly cookie | CORS is origin-only today. Cookies would need `credentials: true`, SameSite policy and CSRF protection. Bearer works the same from Swagger UI, tests and the SPA. Trade-off: the SPA must keep the token out of reach of XSS (memory or sessionStorage, strict CSP). Revisit if we serve the SPA and API from one origin. |
| **argon2id via `@node-rs/argon2` 2.2.2**, library defaults | `argon2` (node-gyp postinstall), bcrypt | argon2id is the OWASP Password Storage Cheat Sheet first choice. `@node-rs/argon2` ships prebuilt binaries as optional platform packages with no install script, so it installs under npm 11's install-scripts allowlist and in CI without a compiler. A unit test hashes and verifies for real, so a missing binding fails CI. |
| **Same error and timing for unknown email and wrong password** | Separate messages | Unknown emails are verified against a dummy hash, so response time does not reveal whether an account exists. Sign-up still returns 409 on a taken email; that is accepted because the sign-up form has to say so anyway. |
| **Default-deny global `AuthGuard`** with `@Public()` opt-out | Per-controller `@UseGuards` | A new route is protected even if its author forgets. `health` and the two password endpoints are the only public routes (widened by ADR 0010). |
| **Rate limit**: `@nestjs/throttler` 6.7.1, 10 requests/min per IP on sign-up and sign-in, 120/min elsewhere | None until the Sprint 5 security pass | Password endpoints are brute-force targets from day one. The throttler peer range includes Nest 12. |
| **`users` table holds identity only**: email (lowercase, CHECK), nullable `password_hash` and `google_sub` (CHECK: at least one), `email_verified_at`, `consent_at` | Adding program, cohort and roles now | Onboarding columns reference Triết's curriculum tables (28 Oct). Admin roles belong to F12 (Thắng). `consent_at` meets the privacy NFR (Luật 91/2025/QH15). |
| **Migrations as imported classes**, run by `npm run db:migrate` and by the e2e setup | TypeORM CLI with a glob path | Globs differ between `.ts` (tests) and `.js` (dist). An imported class that is missing fails typecheck. |

- 2026-11-26: The single-page app keeps the token in memory and in `sessionStorage`, never in `localStorage`. The token survives a reload but not the closing of the tab, and other tabs do not get it. The app exchanges a saved token for a new one once per page load. A 401 ends the session; any other failure keeps the saved token for the next load, but leaves the student signed out until then.
- 2026-11-28, **accepted by Lâm on 28 November 2026** (#255, #257): a **refresh grace window**. A reload while `POST /auth/refresh` is in flight aborts the request after the server has rotated the token, so the reloaded page sends a token that is already dead and the student is signed out. The client cannot avoid this: it keeps the saved token until an answer arrives, and the answer never arrives. So the session row also keeps `previous_token_hash` (the token the last rotation replaced), and `POST /auth/refresh` alone, marked `@AcceptsPreviousToken()`, accepts that token for `REFRESH_GRACE_MS` (30 s) after `rotated_at`.
  - **Single successor**: a refresh with the previous token mints a new token on the same row and replaces the one whose answer was lost, so one token at most is live. It moves neither `previous_token_hash` nor `rotated_at`, so repeated use never extends the window.
  - **Never past revocation**: both tokens point at one row, so sign-out, `DELETE /auth/sessions/:id`, an account deletion request (which revokes every session) and the expiry and 30-day caps end both at once. There is no password-change endpoint yet; one must revoke through `revokeAllWithin` to keep this true.
  - **Every other route** still answers 401 to the previous token right after a refresh.
  - **Trade-off**: for 30 s after a rotation, someone holding the previous token can take over the session, and the last refresher wins: the other side's token stops working and it gets a 401. Before, the window was zero. The code has no refresh-token reuse detection (an old token simply gets 401), so nothing is lost there. Outside the window that behaviour is unchanged.
  - **Rejected**: refreshing only near expiry (the race stays for that refresh, and ADR 0002's "the client refreshes on start-up" goes); keeping the successor token in plain text to replay it (breaks "stored only as SHA-256"); a window on every route (widens the trade-off with no gain for the reload).
- 2026-11-29: the hourly job of `account` (`AccountPurgeService`) also asks `AuthService.deleteDeadSessions` to delete every session row that can no longer sign anyone in: expired, older than the 30-day maximum lifetime, or revoked (no read path uses a revoked row, and the refresh grace refuses it). Before, a user's expired rows were removed only at their next sign-in, which stays as it is.
- 2026-12-05 (#28, finding 4): `POST /auth/refresh` rotates the row only while it still holds the token hash the request read and is not revoked (`WHERE id AND token_hash AND revoked_at IS NULL`). When no row changes, it answers 401. Before, two refreshes that both read the row before either wrote both got 200. The last write won, so one of the two tokens was dead on arrival, and a refresh racing a sign-out returned a token for a revoked session. A refresh that arrives after another one has written still goes through the grace window as above. Only a true overlap gets a 401. The client ends the session on that 401, as the 2026-11-26 note says; whether it should retry once inside the grace instead is open (#28 status, decision 2).

## Deferred

- **Google OAuth**: needs an OAuth client ID and secret from Google Cloud. `google_sub` is already in the table.
- **Email verification**: needs a mail sender. `email_verified_at` is already in the table.
- **Trust proxy**: the rate limit keys on `req.ip`. Behind the staging host's proxy every request shares one IP, so set Express `trust proxy` when the host is chosen, or one person's typos lock everyone out of sign-in.
- **Account export and delete**: Sprint 3. Deleting a user cascades to their sessions.
