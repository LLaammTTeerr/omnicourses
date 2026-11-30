# Retest of #117 (PLAN-01m) on the B2 candidate, 30 November 2026

Tester: Dũng, with Claude Code. These are working notes and raw results, not the B2 report. Times are UTC; Vietnam time is UTC+7. This run is row #117 of [B2 cases §13](../../test-cases-b2.md#13-retests-of-b1-defects) (v0.18) and closes #324.

- **Defect:** [#117](https://github.com/LLaammTTeerr/omnicourses/issues/117), "The 120-a-minute rate limit lets 121 requests through (PLAN-01m)". In B1 (15 November), 121 saves to `PUT /api/plans/{id}/placements` got 200 and the 122nd got the first 429. #212 (27 November) reworded the limit as 120 a minute per route from one address, said that IPv4 and IPv6 count as two addresses, and pinned the 120/121 split for this route in an e2e test. #117 was closed after it.
- **Commit:** staging served `40d9def` ("chore(release): version packages (#314)", deploy run 46366259540) before and after the run (`git ls-remote origin refs/heads/staging`). It contains the tag `B2` (`f3479ac`).
- **Case:** PLAN-01m as written in [B1 cases](../../test-cases-b1.md) (0.12), with the B1 regression's deviation: the 120 saves are sent with `fetch` from the browser page itself, with the session the page holds, so the browser and the script surely share one address and one session.
- **Pass:** request 121 within a minute gets 429.

## Result: passed, 16:09–16:11Z

Scripts: [`p-plan-01m.mjs`](b1-regression/p-plan-01m.mjs), unchanged since 27 November, run from `b1-regression/` with `RUN=r30`, after [`r30/p-setup-r30.mjs`](b1-regression/r30/p-setup-r30.mjs) onboarded the planner account `b1-run-r30-p01@example.com` to APCS 2024 ([output](b1-regression/r30/p-setup-r30-output.txt)). Output: [`r30/p-plan-01m-output.txt`](b1-regression/r30/p-plan-01m-output.txt). Screenshots: [while the save is resent](b1-regression/r30/p-plan-01m-saving-after-429.png), [at the end](b1-regression/r30/p-plan-01m-end.png). The script writes them into `b1-regression/` under the 27 November names, so it overwrote the committed ones: they were moved into `r30/` and the 27 November files restored with `git checkout`.

| Expected (B1 cases, PLAN-01m) | Observed |
| --- | --- |
| The script prints `120 200` | 120 `PUT …/placements` of the empty board in 13.9 s, all **200**. `x-ratelimit-remaining` read 119 on the first answer and 0 on the last, so each save was counted once. |
| The browser's next save, request 121, is answered **429** | CS160 added in the browser at 16:11:08.7Z, right after the script ended. Its `PUT` got **429** at +0.1 s. |
| It is sent again after 2, 5 and 10 seconds; the board never goes back at the first 429 | 429 again at +2.2, +7.3 and +17.4 s (gaps 2.1, 5.1, 10.1 s). CS160 stayed on the board and the chip said **Đang lưu…** for 17.6 s. |
| Ending 2: if the last resend also gets 429, the board goes back with the message and **Chưa lưu** | The last resend got 429. The board went back with "Chưa lưu được thay đổi. Kế hoạch đã trở về lần lưu gần nhất." and the chip **Chưa lưu**. After a reload, CS160 is not saved (screen and API agree). |

**Passed**: 6 OK, 0 mismatches. It matches the B1 regression runs of 27 and 28 November, where #117 was not reproduced either.

## Failed first attempt, 16:08Z

The first run of `p-plan-01m.mjs` signed up `b1-run-r30-p01@example.com` and then stopped at the planner with a timeout: the new account had not finished onboarding, so `/plans` sent it to `/onboarding?redirect=/plans`. On 27 and 28 November the planner account had been onboarded by an earlier planner script of the same run. It sent no save and made no plan. Its only side effect is the account, which the passing run then used. Its output is not committed (docs/test/README.md, #250). `r30/p-setup-r30.mjs` was written to onboard the account before the second run.

## Test data left on staging

`b1-run-r30-p01@example.com` (the B1 regression's password in `p-lib.mjs`), onboarded to APCS 2024, with one empty plan "Retry 01m".
