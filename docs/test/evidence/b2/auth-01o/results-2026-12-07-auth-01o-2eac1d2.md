# AUTH-01o on staging: results, 7 December 2026, account lock after #392

Tester: Dũng, with Claude Code running the script. This reruns TC-B0-AUTH-01o as version 0.4 of [the B0 cases](../../../test-cases-b0.md) words it, after #392 changed its last step: ten wrong passwords now lock the account for 15 minutes ([ADR 0002](../../../../analysis-and-design/adr/0002-authentication-and-sessions.md), note of 2026-12-06; #28, item 2). The run of 30 November ([`results-b1-regression-2026-11-30.md`](../results-b1-regression-2026-11-30.md), staging `40d9def`) predates the lock. Working notes and raw results, not a build report. Times are UTC; Vietnam time is UTC+7.

## Build and setup

| Item | Value |
| --- | --- |
| Server | Staging, https://stag-omnicourses.lamter.cc/api |
| Build | Staging `2eac1d20`. `git ls-remote origin refs/heads/staging` gave `2eac1d20` before and after the run; its deploy is [run 47690602012](https://github.com/LLaammTTeerr/omnicourses/actions/runs/47690602012) (6 December, 19:18Z, success). Staging was last reset to `main` at `75829869` (scheduled reset, 6 December, 00:46Z); `2eac1d20` is that plus merges of `feat/advisor-chat-screen` (F8 screen, PR #419) and the `main` commits it carries. It contains #392 (`4594614e`). No staging deploy was started for this run. |
| Code under test | `auth/account-lockout.ts` is identical on staging `2eac1d20` and `main` `7ff592d`. `auth/auth.service.ts` differs only by #437 and #435, which change how a session is issued after a sign-in passes the lock check, not the check itself. |
| Script | [`auth-01o-lock-staging.sh`](auth-01o-lock-staging.sh) with `STAGING_COMMIT=2eac1d20`, as merged in #445 (`c278c07`): it waited 60 s after the sign-up and after the wrong passwords, and built the JSON with `printf`. It now waits 65 s and builds the JSON with Node (cases 0.5); a rerun names the step `right-after-65-s` instead of `right-after-1-min`. Output: [`auth-01o-2eac1d2-output.txt`](auth-01o-2eac1d2-output.txt). The password is sent, never printed. |
| Account | A fresh synthetic account, `auth01o-202612071528@example.com`, signed up by the script (no shared B2 account). It stays on staging; it holds no data. |
| Client | curl from one address (Dũng's machine). |
| Run | 15:28:13–15:44:27Z. |

## Steps and results

| Step (case 0.4) | Expected | Observed | Result |
| --- | --- | --- | --- |
| Sign up, then wait a minute | **201** | **201** at 15:28:14 | Pass |
| 11 sign-ins with a wrong password within one minute | 1–10: **401**; 11: **429** `too_many_requests` | 1–10: **401** `invalid_credentials` (15:29:14.98–15:29:20.67); 11: **429** `too_many_requests` (15:29:21.20) | Pass |
| Wait a minute, sign in correctly | **429** `too_many_sign_in_attempts` | **429** `too_many_sign_in_attempts` at 15:30:21.79 | Pass |
| 15 minutes after the tenth wrong password, sign in correctly | **200** | **200** at 15:44:26.71 (15 min 6 s after the tenth) | Pass |

**AUTH-01o: passed** on staging `2eac1d20`, as version 0.4 words it.

## Notes

- The run waited for no scheduled reset: staging already ran #392 through the advisor branch's merge, and the lock code matches `main`. Tonight's scheduled reset (19:00Z) will put staging on `main` itself; the case needs no rerun for it unless `auth/` changes.
- The sign-in a minute after the wrong passwords is the step #392 changed: up to version 0.3 it expected **200**.
