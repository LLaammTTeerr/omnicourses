# Retests of #101, #248, #119 and #115 on staging 6b1f11a, 30 November 2026

Tester: Dũng, with Claude Code. These are working notes and raw results, not the B2 report. Times are UTC; Vietnam time is UTC+7, so the runs were in the early hours of 1 December there. Lâm's assistant asked on 1 December 2026 for the retests of #101, #248 and #119 on `6b1f11a`, once #329, #330 and #331 were merged. #115's case was rewritten the same day (B1 cases 0.13, #333) and was run too. These are rows #101, #115 and #119 of [B2 cases §13](../../test-cases-b2.md#13-retests-of-b1-defects) (v0.20) and PERF-01c–f of the B2 cases (§9).

## Build and setup

| Item | Value |
| --- | --- |
| Server | Staging, https://stag-omnicourses.lamter.cc |
| Build | `6b1f11a` ("fix(frontend): close the open accessibility items of the b1 run (#331)"), staging deploy [run 46470518451](https://github.com/LLaammTTeerr/omnicourses/actions/runs/46470518451) at 17:11Z. It holds #329 (`330565d`) and #330 (`963f5bf`). `git ls-remote origin refs/heads/staging` gave `6b1f11a` at 17:17Z, 17:28Z, 17:34Z and after the last run. The served bundle holds the new strings ("Giả định", `wizard-body`). |
| Browser | Chrome 144.0.7559.110 through playwright-core 1.64.1: headed for PERF-01, as on 28 November; headless for the rest. Chromium 156.0.8078.4 (bundled Playwright) for PLAN-01n, as in the B1 regression. |
| axe-core | 4.10.2, installed outside git for this run. |
| Connection | `/api/health` under the PERF-01 profile: 92.6–156.3 ms (28 November: 94–111 ms). |

## Results

| Defect | Case | Result |
| --- | --- | --- |
| [#101](https://github.com/LLaammTTeerr/omnicourses/issues/101) | PLAN-01n | **passed** |
| [#248](https://github.com/LLaammTTeerr/omnicourses/issues/248) | PERF-01c–f | **c, f passed; d, e failed** (one run each); #248 reopened |
| [#119](https://github.com/LLaammTTeerr/omnicourses/issues/119) | A11Y-01b, d, e, f | **passed** |
| [#115](https://github.com/LLaammTTeerr/omnicourses/issues/115) | USER-01k (B1 cases 0.13) | **passed** |

### #101: PLAN-01n, 17:34:56–17:35:05Z

Script [`a-plan-01n-6b1f11a.mjs`](a-plan-01n-6b1f11a.mjs), a copy of `b1/p-plan-01n-01h.mjs` whose only changes are the library path and a screenshot written outside git (see "Failed first attempts"). `RUN=d01`: the account `b1-run-d01-p06@example.com`, onboarded to APCS 2024 with the completion fixture saved (45 rows; audit: graduation done, 172 accumulated). Output: [`a-plan-01n-6b1f11a-output.txt`](a-plan-01n-6b1f11a-output.txt). The fixture's SHA-256 check reads `508b3e1a…`, the file as this Windows checkout writes it (CRLF), as on 28 November; the rows read back are the fixture's.

| Expected | Observed (vi / en) |
| --- | --- |
| The strip names the six terms before HK1 2026–2027 | "6 học kỳ · HK1 2024–2025 → HK3 2025–2026" / "6 terms · Term 1 2024–2025 → Term 3 2025–2026" |
| Its figure is those terms' credits, **102** | "102 tín chỉ tích lũy" / "102 credits accumulated" (B1 and 28 Nov: 172) |
| No tag for a course of HK1 2026–2027 or later, CS468 among them | 27 tags, none from a later term (28 Nov: 45 tags, 18 from later terms) |
| A tag opens `/explorer?course=<code>` | `/explorer?course=CS160` |

PLAN-01h's status-strip checks in the same script passed too (6 of 6).

### #248: PERF-01a–f, 17:17:12–17:27:50Z

[`a-perf-01.mjs`](a-perf-01.mjs), unchanged: account Q (`b2-s7`), plan "PERF-01" with the fixture's board, the profile of 28 November (50 ms, 1.25 MB/s down, 0.25 MB/s up), 5 warm-ups and 30 measured runs per edit, at least 4 s apart. Outputs: `a-perf-01-prep-6b1f11a-output.txt`, `a-perf-01a-6b1f11a-output.txt`, `a-perf-01b-6b1f11a-output.txt`, `a-perf-01c-6b1f11a-output.txt` (V), `a-perf-01d-6b1f11a-output.txt` (P), `a-perf-01e-6b1f11a-output.txt` (C), `a-perf-01f-setup-6b1f11a-output.txt`, `a-perf-01f-6b1f11a-output.txt` (O), `a-perf-01f-cleanup-6b1f11a-output.txt`, and the 17:17–17:27Z JSONs.

| ID | Result | Median | p95 | Max | Runs ≥ 300 ms | 28 Nov, `4b038fe` |
| --- | --- | --- | --- | --- | --- | --- |
| PERF-01a | passed | V 223.8, P 235.9, C 210.3 (one run each, no profile); each drew its result and Ctrl+Z restored the board | | | | passed |
| PERF-01b | passed | `/api/health` ×10: 92.6–156.3 ms, each ≥ 50 ms | | | | passed |
| PERF-01c (V) | **passed** | 237.4 | 259.8 | 271.1 | 0 of 30 | 290.6 median, 8 of 30 |
| PERF-01d (P) | **failed** | 212.4 | 248.9 | **401.6** | **1 of 30** | 295.8 median, 12 of 30 |
| PERF-01e (C) | **failed** | 204.4 | 229.1 | **361.5** | **1 of 30** | 330.1 median, 30 of 30 |
| PERF-01f (O) | **passed** | 227.8 | 242.9 | 250.3 | 0 of 30 | 316.4 median, 29 of 30 |

Every run drew its expected result; none was void (no 429, no `issues-failed`, every undo back to the saved board). Each edit now sends one request, `PUT …/placements`, and no `GET …/issues` (#330). The two misses are single runs. P run 26: its PUT took 181 ms, a normal time (the series' PUTs: 163–203 ms), so about 220 ms more went on the client. C run 17: the PUT itself took 311.7 ms. PERF-01f's setup set CS420's offering terms to `[1, 2]` (200) and its clean-up set them back to `null` (200). #248 was reopened with these figures, since #330 had closed it on merge.

### #119: A11Y-01b, d, e, f, 17:28–17:47Z

| Case | Result | What ran and what was seen |
| --- | --- | --- |
| A11Y-01b | **passed** | [`a-a11y-119-6b1f11a.mjs`](a-a11y-119-6b1f11a.mjs), keyboard only at 1280 px ([output](a-a11y-119-6b1f11a-output.txt), 21 of 21 checks). Skip link: on `/sign-in`, `/sign-up` and `/onboarding`, the first Tab reaches it, Enter moves the focus to `#content`, and the next Tab lands on the first field (`#sign-in-email`, `#sign-up-displayName`) or the APCS card, past the theme, language, brand and **Làm sau**; on `/settings` it still goes to `#main`. Planner: Enter on CS163's add button added it (PUT 200) and left the focus on CS201's add button, in view; removing CS160, alone in HK1 2027–2028, left the focus on that term's heading, in view. Settings: after **Lưu** (PATCH 200) and **Xuất dữ liệu** (the file downloaded) the focus stayed on the button; after revoking another session (Tab to **Thu hồi** in the dialog, Enter, DELETE 204) it was on "Các thiết bị đang đăng nhập". No page error. |
| A11Y-01d | **passed** | The planner's button reads **Giả định** in Vietnamese (the same script). The language scan of the B1 sweep (below) gives the same lines as on 28 November in all 21 English states: what stays Vietnamese is data in one language. |
| A11Y-01e | **passed** | B1 screens: [`b1-regression/a11y-01-6b1f11a.mjs`](b1-regression/a11y-01-6b1f11a.mjs) ([output](a-a11y-01-b1-6b1f11a-output.txt), [results](b1-regression/r30/a11y-01-6b1f11a-2026-11-30T17-35-05-947Z/results.json)): `color-contrast` in 2 of 84 runs (28 November: 7), both the dashboard at 1280 px. Sign-up, which failed in both themes on 28 November, has none. The two hits are the dashboard's group list (`details > summary > .nm`, `.cnt`), measured during its opening animation, as on 28 November. The dashboard recheck after every animation had ended, [`a-a11y-01e-dashboard-6b1f11a.mjs`](a-a11y-01e-dashboard-6b1f11a.mjs) ([output](a-a11y-01e-dashboard-6b1f11a-output.txt)), found **0** in all four theme/width runs: the `.delta` chip, 4.39:1 in the light theme on 28 November, passes. Administration screens: [`a-a11y-01-retest-6b1f11a.mjs`](a-a11y-01-retest-6b1f11a.mjs) ([output](a-a11y-01-retest-6b1f11a-output.txt), [results](a11y-01-retest-6b1f11a-2026-11-30T17-39-25-436Z-results.json)): no `color-contrast` in any of its 46 states (`4b038fe`: 1, the hovered **Lưu**, 4.47:1). Its clean-up passed: ZZADM05S deleted, A1's grant given back, BAA00104 unchanged. |
| A11Y-01f | **passed** | The administration script's pairs, light / dark: the code box's border on the group panel's tint **3.51 / 4.14** (`778d120`: 2.79 light), the group dialog's field border 5.48 / 5.81, focus rings 5.48 / 5.81, an invalid field's border 4.58 / 3.91, every text pair 4.5:1 or more. The card separators at 760 px and below are not applicable (decided 1 December 2026). |

### #115: USER-01k as written in B1 cases 0.13, 17:47:3x–17:48:04Z

[`a-user-01k-013-6b1f11a.mjs`](a-user-01k-013-6b1f11a.mjs) ([output](a-user-01k-013-6b1f11a-output.txt), 14 of 14 checks), account `b2-r115@example.com`, signed up through the API with onboarding not finished. After sign-in, onboarding opened at the program question, with APCS as the one card and "10 chương trình khác chưa hỗ trợ trong bản này" as a collapsed list of 10 names, none of them a control; the note says "Bản này chỉ có APCS; chương trình khác sẽ có khi dữ liệu được kiểm tra xong." **Làm sau** went to `/`. The onboarding answers read `program: null`, `finished: false`. `/guides` opened (2 guides). `/dashboard` and `/audit` opened `/onboarding?redirect=…` at the program question. `/settings` said "Bạn chưa xong phần bắt đầu." with **Làm tiếp** linking `/onboarding`. The audit answered 409 `onboarding_required`. No error on screen or in the console, leaving out one that is not the app's: Cloudflare's analytics beacon, which staging's proxy injects, is refused by the page's Content-Security-Policy on every page. Signed in again in a new browser, onboarding opened.

## Failed first attempts, 17:28–17:34Z

Not committed (docs/test/README.md, #250); kept outside git in `omnicourses-b2-evidence/retest-6b1f11a/attempt-1/`.

- **`b1/p-plan-01n-01h.mjs`, unchanged (17:28Z)**, signed up `b1-run-d01-p06@example.com`, saved the onboarding and the fixture, ran the Vietnamese checks, and stopped at its screenshot: `p-lib.mjs` builds the path from a file URL, which Windows reads as `E:\E:\…`. The passing run reused the account. `a-plan-01n-6b1f11a.mjs` writes the screenshot outside git instead.
- **`b1-regression/a-user-01k.mjs`, unchanged (17:28Z)**, judged the screen against USER-01k 0.12, so its FAILs are 0.12's expectations. It also clicked **Làm sau** while the program question was still loading ("Đang tải…") and read the address before it changed. It signed up `b1-run-d01-a01@example.com` and overwrote its three committed screenshots in `b1-regression/`, which were restored from git. `a-user-01k-013-6b1f11a.mjs` checks 0.13 and waits for the question.
- **`b1-regression/a11y-01.mjs`, `b1-regression/r28/a11y-01e-dashboard-recheck-r28.mjs` and `a-a11y-01-retest.mjs`, unchanged (17:29–17:33Z)**, could not load axe: `page.addScriptTag` is refused by the site's Content-Security-Policy (since #207), so the B1 sweep measured no axe at all, and the other two stopped. The administration script had already created ZZADM05S, and its clean-up deleted it (204). The `-6b1f11a` copies differ from them only in evaluating axe through DevTools (`page.evaluate`), as `a-a11y-01-b2-screens.mjs` did on 29 November. After the run, `b1-regression/a11y-01-6b1f11a.mjs` also got a staging default for `B1_BASE` (the run set it: `B1_BASE=https://stag-omnicourses.lamter.cc`), so that it cannot reach production by mistake (review of #334).

## Test data left on staging

- `b1-run-d01-p06@example.com` (the B1 regression's password in `p-lib.mjs`): APCS 2024, the completion fixture saved; whatever plan the planner makes when it is first opened.
- `b1-run-d01-a01@example.com`: signed up, onboarding not finished.
- Deleted at the end of their scripts (202, 30-day grace): `b2-r119-u@example.com`, `b2-r119-k@example.com`, `b2-r115@example.com`.
- Q's plan "PERF-01" holds the fixture's board, as before the run. CS420's offering terms are `null` again.
