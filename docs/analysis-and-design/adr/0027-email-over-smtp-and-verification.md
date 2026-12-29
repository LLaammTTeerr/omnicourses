# ADR 0027: Email over SMTP, and email verification

- Status: proposed
- Date: 2026-12-29
- Deciders: Thắng (owner of email sending), Lâm (mail service and DNS)

## Context

[ADR 0002](0002-authentication-and-sessions.md) deferred email verification because the app could not send mail. Password reset (#869) needs an address that is known to belong to the student. No mail service has been picked yet.

## Decisions

| Decision | Alternatives rejected | Evidence |
| --- | --- | --- |
| **SMTP, through `nodemailer` 11.4.1**, set by `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USER`, `SMTP_PASSWORD` and `MAIL_FROM` | The web API of one mail service; writing an SMTP client | Almost every mail service accepts SMTP, so changing service changes settings, not code. `nodemailer` has no runtime dependencies, no install script and its own types. |
| **An empty `SMTP_HOST` switches mail off**: nothing is sent and the notice is hidden. With a host, a wrong setting stops the backend at start-up. | Failing later, at the first email | The code can ship before the mail service exists. `env.spec.ts` covers each refusal. |
| **No silent fallback to plain text**: `starttls` does not send when the server offers no encryption, and `none` is refused in production. | Encrypting only when offered | The mail carries a link that proves who owns an address. `mail.service.spec.ts` checks it against a server without encryption. |
| **A random link of 32 bytes, stored only as SHA-256** in `email_links`, one row per student and purpose. It lasts 24 hours and works once, and a newer link replaces it. | A 6-digit code; a signed link with no row | A code needs its own limits on guessing. A signed link is hard to make single-use. One row per purpose lets password reset add a purpose to the same table. |
| **A button press uses the link, not opening it**, and no sign-in is needed. The token sits after `#`. | Confirming on load; a token in the query | Mail scanners open links by themselves. A browser never sends the part after `#`, so it stays out of the nginx and Cloudflare logs. |
| **An unverified email blocks nothing.** Sign-up does not wait for the mail, and a failed send never fails the sign-up. | Requiring verification to sign in | Every existing account is unverified, and the demo accounts use `@example.com`, which receives no mail. |
| **One email a minute and five a day for each account**, counted in the same statement that replaces the link. Failed sends count too. | A limit per address of the caller only | A student who signs up with someone else's address could otherwise fill that mailbox. One statement leaves no gap between two requests. |
| **The mail holds no name**, only fixed text in Vietnamese and English and the link. | Greeting the student by display name | Whoever signs up picks the display name, so it could carry a message to a stranger's mailbox. |

## Consequences

- No queue and no retry: when a send fails, the student asks for a new link.
- A log line for a failed send holds the error code and the SMTP status only. The server's own words often repeat the address.
- Links open the first `CORS_ORIGIN`, which is already the public address of each environment.
- `user_id` cascades, so the account export and deletion of [ADR 0004](0004-account-export-and-deletion.md) cover the table. The export leaves out `token_hash`.
- The mail service sees the student's address and the text of the mail. The privacy notice says so.
