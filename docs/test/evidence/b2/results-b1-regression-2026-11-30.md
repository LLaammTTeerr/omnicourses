# B1 regression on B2, last leftovers: DEP-01e and GUIDE-01o's second reader, 30 November 2026

Tester X: Dũng, with Claude Code. Tester Y: Thắng, on another network. These are working notes and raw results, not the B2 report. Times are UTC; Vietnam time is UTC+7. They finish row B1REG-§8 (DEP-01e) and row B1REG-§3 (GUIDE-01o) of [B2 cases §12](../../test-cases-b2.md#12-b1-regression-on-b2), which [results-b1-regression-2026-11-29.md](results-b1-regression-2026-11-29.md#dep-01e-and-guide-01os-second-reader) left open.

- **Commit:** staging served `40d9def` ("chore(release): version packages (#314)", deploy run 46366259540, 30 November 06:25Z) for the whole run (`git ls-remote origin refs/heads/staging`). It is newer than the tag `B2` (`f3479ac`). `git diff --stat 40d9def origin/main` (main at `afe388f`) lists no change under `src/backend/src/auth`, `src/backend/src/guides`, `main.ts` or `app.module.ts`, so the limits tested here are the ones `main` holds.
- **Limits (`src/backend/src/auth/rate-limits.ts`):** 120 requests a minute per address and route for the guide list, and 10 sign-ins a minute per address. The sign-in limiter also counts per address and email (`sign-in-limiter.ts`).
- **Order:** DEP-01e first, then GUIDE-01o. The plan suggested guides first. The two use different limits, so the 429 of one does not affect the other, and the guide burst started 4 minutes after the last sign-in.

## DEP-01e: tester Y signs in while tester X is refused, 15:36Z

B0 cases' DEP-01e: tester X runs AUTH-01o on staging; within the same minute tester Y, on another network, signs in and must get in.

| Who | What | Result |
| --- | --- | --- |
| X (Dũng) | `auth-01o-staging.sh`: 11 wrong-password sign-ins one at a time for `b2-s14@example.com` ([output](b1-regression/r30/auth-01o-staging-output.txt)) | Requests 1–10: **401** `invalid_credentials` (15:36:17.2–15:36:22.7Z). Request 11: **429** `too_many_requests` at 15:36:23.2Z, the limit at the expected request. |
| X (Dũng) | The same script then tried again every 5 s for a minute | **429** on every try from 15:36:28.9Z to 15:37:18.7Z; **401** again from 15:37:24.3Z, once the minute had passed. |
| Y (Thắng) | Signed in on `https://stag-omnicourses.lamter.cc` in a private window with his own staging test account, from his own network | **Signed in** at **15:36:51Z** (22:36:51 Vietnam time). His report in the team's Discord: "Passed, T2 2026-11-30 15 36 51 UTC … Login test passed". X was refused at 15:36:50.9Z and 15:36:56.5Z, either side of it. |

**Passed.** The sign-in limit counts each reader, not staging's proxy. Y's evidence is his report in the team's Discord, posted at 22:37 Vietnam time, within about a minute of signing in. Y took no screenshot of the app. The Discord thread is kept as an image outside git, because it shows the team's channel: `E:\Project\omnicourses-b2-evidence\b1-regression\` (`dep-01e-discord-thread-2026-11-30-1536Z.png`).

## GUIDE-01o's second reader: tester Y loads the guides while tester X is refused, 15:40Z

B1 cases' GUIDE-01o: request 121 within a minute gets 429, and a second reader on another network still gets the guides.

| Who | What | Result |
| --- | --- | --- |
| X (Dũng) | `guide-01o-parallel.sh` (unchanged since 27 November): 121 guide-list requests, 12 at a time ([output](b1-regression/r30/guide-01o-parallel-output.txt), [each request](b1-regression/r30/guide-01o-burst-parallel.txt)) | 4,774 ms, finished 15:40:34Z: **120 × 200** and **1 × 429** (request 121 in sending order, 15:40:33.7Z). After a minute, at 15:41:39Z: **200**. |
| X (Dũng) | `guide-01o-x-probe.sh`: the guide list every 5 s for a minute, right after the burst ([output](b1-regression/r30/guide-01o-x-probe-output.txt)) | **429** on every request from 15:40:38Z to 15:41:32Z; **200** at 15:41:38Z. |
| Y (Thắng) | From his own network, `curl` of `/api/guides` 6 times, 5 s apart (`date -u`), and the **Guides** page in his browser ([his 6 lines](b1-regression/r30/guide-01o-tester-y.txt), copied as he sent them) | **200** on all 6, from 15:41:01Z to 15:41:27Z, all inside X's refused window. He also reported in the team's Discord that the **Guides** page still loaded in his browser ("6 cái 200, Guides bên t vẫn load", that is, six 200s and Guides still loads on his side), and gave 15:41:54Z as the time he passed. That is after X's window had ended (X got 200 at 15:41:38Z), so the 6 `curl` lines are what show the overlap. He took no screenshot of the page. |

**Passed.** Y got the guides while X's address was over the limit. Y's evidence is his 6 lines and his report in the team's Discord, kept as an image outside git: `E:\Project\omnicourses-b2-evidence\b1-regression\` (`guide-01o-discord-thread-2026-11-30-1541Z.png`).

## Before the run

At 15:24Z, a dry run of an earlier script (a 3-minute flood of both limits, in the shape of `phone-flood.sh` of 27 November) checked that this address gets 429: one round against `nobody-dry-run@example.com`, an address with no account, gave 119 × 200 then 6 × 429 on the guide list, and 10 × 401 then 1 × 429 on sign-in. It was not an attempt at either case, Y was not taking part, and its output is not committed. The run then followed the plan agreed with Thắng in the team's Discord (AUTH-01o, then the guide burst), so that script was dropped in favour of `auth-01o-staging.sh` and `guide-01o-x-probe.sh`. The limits were clear again before 15:36Z: request 1 of AUTH-01o got 401.

## Files

| File | What |
| --- | --- |
| [`auth-01o-staging.sh`](b1-regression/r30/auth-01o-staging.sh), [output](b1-regression/r30/auth-01o-staging-output.txt) | DEP-01e, X's half: AUTH-01o on staging and the minute of retries after it |
| [`guide-01o-parallel.sh`](b1-regression/guide-01o-parallel.sh), [output](b1-regression/r30/guide-01o-parallel-output.txt), [each request](b1-regression/r30/guide-01o-burst-parallel.txt) | GUIDE-01o, X's burst and the check a minute later |
| [`guide-01o-x-probe.sh`](b1-regression/r30/guide-01o-x-probe.sh), [output](b1-regression/r30/guide-01o-x-probe-output.txt) | GUIDE-01o, X's address during Y's check |
| [`guide-01o-tester-y.txt`](b1-regression/r30/guide-01o-tester-y.txt) | GUIDE-01o, Y's 6 requests |
