# B2 test report

- **Status: complete. B2 is accepted with exceptions** (Dũng, at Lâm's delegation, 1 December 2026; §8). This report collects the B2 staging runs recorded on 21–30 November 2026, the last at 17:17–17:48Z on 30 November (1 December in Vietnam), and the case inventory as of **1 December 2026**. Every open item of §6 has run or has a recorded decision. #326 (Thắng: the calendar screens on real data) ran on 1 December, after the decision, as B3 tidy-up (§6 item 3); the A11Y-01 state of §1's known gaps stays as recorded. The decisions of 1 December 2026 on #114, #115 and the card separators of #119, made by Lâm's assistant, are confirmed by Dũng at Lâm's delegation (§8).
- Owner: Dũng. Drafted with Claude Code from Dũng's staging runs of 21–28 November 2026. The raw results and notes of each run are in its results file under [`evidence/b2/`](evidence/b2/) (§2); this report summarises them and does not repeat them.
- Build: B2 is due on 29 November 2026 ([test plan §8](test-plan.md#8-schedule-and-remaining-work)) and is tagged at `f3479ac` (deploy run 46151940618, 28 November, 13:54Z). Every manual/scripted run on the app so far was on staging, on the commit staging served that day (§2). The 28 November runs were on staging `778d120` (#214), which holds every B2 feature and the fixes of #137, #138, #170, #174 and #163. After it, `main` took #220–#227, code clean-ups with no new feature (Lâm, 28 November), so the 28 November runs count toward the B2 candidate. Staging then moved to `4b038fe` (#246, at 07:37Z), with #245 and the clean-ups #228–#232: ADM-03g ran there, and the 28 November cases whose screens or routes changed were rerun there with the same results (§6 item 1); PERF-01 was rerun there at 10:16–11:10Z (#259). Staging then moved to `7e56426` (13:06Z), with #257 and #258: the retests of #254, #255 and #261 and B1 PERF-01b–h ran there. OPS-01a and b ran on the host at 13:53Z after `setup.sh`, and OPS-01c in a local harness on `f3479ac` ([`results-2026-11-28-ops.md`](evidence/b2/results-2026-11-28-ops.md)). The B1 regression on B2 also ran on `4b038fe`. On 29 November staging moved to `27803eb` (#301), with the fixes of #247, #249, #296 and #297; their retests ran there ([`results-2026-11-29-27803eb.md`](evidence/b2/results-2026-11-29-27803eb.md)).
- Cases: [B2 test cases](test-cases-b2.md) v0.20. Parent checks: [test plan §5](test-plan.md#5-required-checks).
- Decision: **B2 is accepted with exceptions** (Dũng, at Lâm's delegation, 1 December 2026). The exceptions and the figures are in §8.

## 1. Summary

122 detailed cases are written (`PLAN-01a–f` and `OPS-01a–c` added in v0.14). The B1 regression run (cases §12) and the retests of B1 defects (cases §13) are tracked separately in §6.

| Result | Cases |
| --- | --- |
| Passed | 117. OPS-01a–c, TRN-01a–g, TRN-02a–h, PLAN-01a–f, PLAN-02a–e, ADM-01a–e, ADM-02a–l, ADM-03a–g, ADM-04a–f, ADM-05a–g, ADM-06a–g, ADM-07a–j, SHARE-01a–l, NOTIF-01a–j, PERF-01a, b, c, f, A11Y-01a–h |
| Failed | 2. PERF-01d and e on staging `6b1f11a` (30 Nov, after #330): one run of 30 each at or over 300 ms, 401.6 ms (P) and 361.5 ms (C); medians 212.4 and 204.4 ms ([#248](https://github.com/LLaammTTeerr/omnicourses/issues/248), reopened). On `778d120` and `4b038fe` (28 Nov) PERF-01c–f had failed (medians 291–330 ms), and A11Y-01e and f on #119's colours; PERF-01c, f and A11Y-01e, f pass on `6b1f11a` ([`results-2026-11-30-retest-6b1f11a.md`](evidence/b2/results-2026-11-30-retest-6b1f11a.md)). |
| Blocked | 1. Streamed advisor updates (B3): A11Y-01i (dragging and Print/PDF layout are built; streamed updates wait for F8) |
| Not applicable | 2. ADM-04g, ADM-07k (Lâm, 28 Nov: no total check; [ADR 0011, amendment of 28 November 2026](../analysis-and-design/adr/0011-curriculum-administration.md#amendment-28-november-2026-credit-totals-entered-through-f12)) |
| **Total** | **122** |

What matters so far:

- **30 November, staging `6b1f11a`: the B1 defects' fixes pass their retests, and the planner edit is faster but not yet always under 300 ms.** #101 (PLAN-01n: 102 credits and only the six named terms' courses), #119 (A11Y-01b, d, e, f, on the B1 and administration screens) and #115 (USER-01k as rewritten in B1 cases 0.13) passed. With #330, a planner edit sends one request instead of two, and the medians fell from 291–330 ms to 204–237 ms; PERF-01c and f passed, while d and e each had one run of 30 over 300 ms, so [#248](https://github.com/LLaammTTeerr/omnicourses/issues/248) is reopened ([`results-2026-11-30-retest-6b1f11a.md`](evidence/b2/results-2026-11-30-retest-6b1f11a.md)).
- **28 November, staging `778d120`: the newly built screens pass, and the earlier B2 defects are fixed.** NOTIF-01d(2), NOTIF-01j, SHARE-01l (signed-out read-only page, A4 PDF), TRN-01f–g (paste with tabs, `|` or `;`, the change summary, **Cancel changes**) and PLAN-01a, c–f passed. The retests of #137 (PLAN-02a), #138 (PLAN-02c), #170 (A11Y-01d), #174 (export dates) and #163 (null characters and lengths counted in characters) passed.
- **28 November, staging `778d120` and `4b038fe`: new defects, and #119 still open at the time.** The planner misses the 300 ms limit by a little in every edit type (PERF-01c–f, [#248](https://github.com/LLaammTTeerr/omnicourses/issues/248)): an edit sends the save and then the check one after the other, two network round trips in a row; their request times, network included, add up to 255–275 ms at the median, and `/api/health` alone takes about 115 ms under the same profile. A screen-reader user does not hear which term a keyboard lift points at (PLAN-01b, [#247](https://github.com/LLaammTTeerr/omnicourses/issues/247)). The transcript's summary buttons cover the result counts at 1280 px ([#249](https://github.com/LLaammTTeerr/omnicourses/issues/249), seen in the TRN-01 screenshots; TRN-01 still passes). #119 still had two colour pairs under their ratios (A11Y-01e, f); both pass on `6b1f11a` (30 November), and the third, the card separators, is not applicable. #247 and #249 were fixed on 29 November; #248 is faster on `6b1f11a` but reopened (above).
- **No ADM, TRN-02 or SHARE-01 API case failed.** Every permission boundary, impact review, cohort, removal, CSV import and grant case that could run passed, through the API and on the administration screens. No case found one student's data reaching another, or a write that a refused request left half done.
- **28 November, staging `f3479ac`: the CSV import and calendar screens.** Nothing overflows at 360 or 1280 px, Tab reaches every control in order, and the error messages are readable and in the page's language. Two small defects at 360 px: the event kind chip runs into the term column, and Tab can leave a control behind the phone tab bar. No case fails on them. A11Y-01 took both screens in on 29 November (§6 item 7); its calendar state "APCS's events" could not be reached on staging (known gaps, below).
- **29 November, staging `27803eb`: the four fixes pass their retests.** PLAN-01b now passes: an arrow key during a keyboard lift says the target term and then the row's warning ([#247](https://github.com/LLaammTTeerr/omnicourses/issues/247)). The transcript's buttons no longer cover the counts ([#249](https://github.com/LLaammTTeerr/omnicourses/issues/249)). In the paste dialog at 360 px, the error list and the preview take focus and scroll ([#296](https://github.com/LLaammTTeerr/omnicourses/issues/296)). The lifted planner tile's note reads 4.81:1 light ([#297](https://github.com/LLaammTTeerr/omnicourses/issues/297)). axe finds nothing on the B2 screens.
- **29 November, staging `f3479ac` (tag `B2`): ADM-07j passes, and the CSV import keeps blank periods blank.** With staging's proxy at 8 MB, the two oversized bodies get the app's JSON 413, not nginx's HTML page. After #166, ADM-07a–i pass again: a blank period cell reads back `null`.
- **Known gaps, deferred to B3 (decided 1 December 2026, confirmed by Dũng at Lâm's delegation).** The guides G02 (course registration) and G06 (tuition) stay drafts, so GUIDE-01 covers only G01 and G07 ([#114](https://github.com/LLaammTTeerr/omnicourses/issues/114), open). A team member must follow each on the real portal before it is published: G02 can be followed only in the course-registration window, late December 2026, and G06 only with an account that owes tuition. A "my program isn't listed" choice in onboarding is for B3 too ([#115](https://github.com/LLaammTTeerr/omnicourses/issues/115), open): for B2, USER-01k and UC-01 A7 now describe the app as built (B1 cases 0.13). One A11Y-01 screen state was not reached: `/admin/calendar` with **APCS's events** (cases §10). APCS has no calendar event on staging, and adding one would notify every APCS student there, so on 29 November A11Y-01 checked the list empty ([`results-2026-11-29-a11y.md`](evidence/b2/results-2026-11-29-a11y.md)); Thắng checked a synthetic list on 28 November (#272). The check on real data is [#326](https://github.com/LLaammTTeerr/omnicourses/issues/326) (Thắng). The case counts do not change: A11Y-01b–h passed in every state they reached.
By parent check. A parent passes only when all its required detailed outcomes pass ([test plan §5](test-plan.md#5-required-checks)).

| Parent check | Result so far | Why |
| --- | --- | --- |
| TC-B2-PLAN-01 | passed | `a, c–f` passed on `778d120`. `b` failed there on one point, the keyboard lift's target term ([#247](https://github.com/LLaammTTeerr/omnicourses/issues/247)), and passed on retest on `27803eb` (29 Nov). |
| TC-B2-PLAN-02 | passed | `b, d, e` passed on `086d49c`; the retests of `a` (#137) and `c` (#138) passed on `778d120`. |
| TC-B2-TRN-01 | passed | `f, g` passed and `a–e` passed again on `778d120`. |
| TC-B2-TRN-02 | passed | `a–h` passed. |
| TC-B2-ADM-01 | passed | `a–e` passed. |
| TC-B2-ADM-02 | passed | `a–l` passed. |
| TC-B2-ADM-03 | passed | `a–f` passed (`e7bd617`); `g`, and the reruns of `c` (5) and `d` (3) with #245's bodies, passed on `4b038fe`. |
| TC-B2-ADM-04 | passed | `a–f` passed. `g` not applicable (Lâm, 28 Nov: no total check), so not required. |
| TC-B2-ADM-05 | passed | `a–g` passed. |
| TC-B2-ADM-06 | passed | `a–g` passed. |
| TC-B2-ADM-07 | **passed** | `a–j` passed; `a–i` again on `f3479ac` after #166 (29 Nov, blank periods read back `null`), and `j` on `f3479ac` with the app's JSON 413 for (4) and (5). `k` not applicable (Lâm, 28 Nov: no total check). |
| TC-B2-SHARE-01 | passed | `a–k` passed through the API (`e7bd617`); `l` passed on `778d120`. |
| TC-B2-NOTIF-01 | passed | `a–c, e–i` and `d(1)` passed (`e7bd617`); `d(2)` and `j` passed on `778d120`. |
| TC-B2-PERF-01 | **failed** | `a, b` passed. `c–f` failed on `778d120` and `4b038fe` (two requests per edit, [#248](https://github.com/LLaammTTeerr/omnicourses/issues/248)). On `6b1f11a`, after #330 (one request per edit): `c` and `f` passed; `d` and `e` failed on one run of 30 each (401.6 and 361.5 ms), with medians of 212.4 and 204.4 ms. #248 is reopened. |
| TC-B2-A11Y-01 | **passed**, apart from `i` (blocked, B3) | Administration screens: `a, b, c, g, h` passed (`5a5b9d5`); `d` passed on retest (`778d120`, #170 fixed); `e, f` failed on `778d120` and `4b038fe` (#119) and passed on `6b1f11a` after #331 (30 Nov: no `color-contrast` in 46 states, the code box's border 3.51:1 light; the card separators are not applicable, decided 1 December). `i` blocked on F8 streamed updates. The `/admin/calendar` state "APCS's events" was not reached (§1, known gaps; #326). B2 screens (planner, transcript, sharing, notifications, `/admin/calendar`, `/admin/import`; added by `a` on `f3479ac`, 29 Nov): `b, c, d, g, h` passed; `e` found two new defects ([#296](https://github.com/LLaammTTeerr/omnicourses/issues/296), [#297](https://github.com/LLaammTTeerr/omnicourses/issues/297)), and `f` passed apart from #297. Both passed on retest on `27803eb` (29 Nov), where `e` and `f` pass on the B2 screens. |
| TC-B2-OPS-01 | passed | `a, b` passed on the host after `setup.sh` (28 Nov, 13:53Z); `c` passed in a disposable harness on `f3479ac`. `/privacy` retention (USER-01p) not rechecked; the finding [#267](https://github.com/LLaammTTeerr/omnicourses/issues/267) is outside the case. |

## 2. Runs and environment

Every run recorded so far was on staging, https://stag-omnicourses.lamter.cc, except OPS-01a and b (the host) and OPS-01c (a local harness). Staging serves no version, so each run's build was read from the staging deploy runs; each results file gives the deploy run and its time. Note: on this branch `HealthController` now returns HTTP **200** `{"status":"ok","database":"up"}` when PostgreSQL is reachable and HTTP **503** `{"status":"degraded","database":"down"}` when unreachable (`OPS-01c`).

| Run (UTC) | Staging build | Cases | Results | Pull request |
| --- | --- | --- | --- | --- |
| 21 Nov, 09:33–09:44 | `c804c3f` | ADM-02a–h | [`results-2026-11-21.md`](evidence/b2/results-2026-11-21.md) | #133 |
| 21 Nov 17:16 – 22 Nov 01:44 | `086d49c` | TRN-02a–h, PLAN-02a–e | [`results-2026-11-22.md`](evidence/b2/results-2026-11-22.md) | #135 |
| 22 Nov, 02:31–04:52 | `7f7974f` | ADM-01a–c, ADM-05a–d, ADM-06a–f | [`results-2026-11-22-adm.md`](evidence/b2/results-2026-11-22-adm.md) | #139 |
| 25 Nov, 06:02–06:35 | `5a5b9d5` | ADM-01d–e, ADM-02i–l, ADM-05e–g, ADM-06g, ADM-07a–k, TRN-01a–g, A11Y-01a–i (administration) | [`results-2026-11-25.md`](evidence/b2/results-2026-11-25.md) | #167 |
| 25 Nov, 13:17–13:51 | `e7bd617` | NOTIF-01a–j, SHARE-01a–l, ADM-04a–g | [`results-2026-11-25-notif-share-adm04.md`](evidence/b2/results-2026-11-25-notif-share-adm04.md) | #173 |
| 25 Nov, 14:35 | `e7bd617` | ADM-03a–f | the same file, ADM-03 section | #176 |
| 28 Nov, 05:51–06:30 | `778d120` | NOTIF-01d(2), NOTIF-01j, SHARE-01l, TRN-01a–g, PLAN-01a–f, PLAN-02a and c (retests), A11Y-01d–f (retests), export and text-limit retests (#174, #163), PERF-01a–f | [`results-2026-11-28.md`](evidence/b2/results-2026-11-28.md) | #246 |
| 28 Nov, 07:44–09:20 | `4b038fe` | ADM-03g, ADM-03c (5) and ADM-03d (3) (reruns); carry-over of TRN-01a–g, PLAN-01a–f, PLAN-02a and c, SHARE-01l, NOTIF-01j, A11Y-01d–f and the text-limit retest (#163) | [`results-2026-11-28-4b038fe.md`](evidence/b2/results-2026-11-28-4b038fe.md) | #251 |
| 28 Nov, 07:43–09:18 | `4b038fe` | B1 regression on B2 (cases §12) | [`results-b1-regression-2026-11-28.md`](evidence/b2/results-b1-regression-2026-11-28.md) | #251 |
| 28 Nov, 10:16–11:10 | `4b038fe` | PERF-01a–f of B2, and PERF-01b–h of B1 | [`results-2026-11-28-perf.md`](evidence/b2/results-2026-11-28-perf.md) | #259 |
| 28 Nov, 13:08–13:26 | `7e56426` | Retests of #254, #255 and #261; PERF-01b–h of B1 | [`results-2026-11-28-7e56426.md`](evidence/b2/results-2026-11-28-7e56426.md) | #262 |
| 28 Nov, 13:53 (host) | host, after `setup.sh`; build `f3479ac` (tag B2) | OPS-01a, OPS-01b | [`results-2026-11-28-ops.md`](evidence/b2/results-2026-11-28-ops.md) | this one |
| 28 Nov, 14:00 (harness) | local, `f3479ac` | OPS-01c | the same file | this one |
| 28 Nov, 15:37–15:58 | `f3479ac` | `/admin/import` and `/admin/calendar`: overflow, Tab order and error messages at 360 and 1280 px (§6 item 3) | [`results-2026-11-28-admin-screens.md`](evidence/b2/results-2026-11-28-admin-screens.md) | #271 |
| 29 Nov, 02:31–02:35 | `f3479ac` (tag `B2`) | ADM-07a–i (#166), ADM-07j | [`results-2026-11-29-f3479ac.md`](evidence/b2/results-2026-11-29-f3479ac.md) | #294 |
| 29 Nov, 03:12 | `f3479ac` (tag `B2`) | DEP-01f of the B1 regression (cases §12) | [`results-b1-regression-2026-11-29.md`](evidence/b2/results-b1-regression-2026-11-29.md) | #298 |
| 29 Nov, 03:30–03:38 | `f3479ac` (tag `B2`) | A11Y-01a; A11Y-01b–h on the B2 screens | [`results-2026-11-29-a11y.md`](evidence/b2/results-2026-11-29-a11y.md) | #298 |
| 29 Nov, 08:42–08:52 | `27803eb` | Retests of #247 (PLAN-01b), #249, #296 and #297; A11Y-01b–h on the B2 screens again | [`results-2026-11-29-27803eb.md`](evidence/b2/results-2026-11-29-27803eb.md) | #305 |
| 30 Nov, 15:36–15:41 | `40d9def` | DEP-01e and GUIDE-01o's second reader of the B1 regression (cases §12), with Thắng as tester Y | [`results-b1-regression-2026-11-30.md`](evidence/b2/results-b1-regression-2026-11-30.md) | #321 |
| 30 Nov, 16:09–16:11 | `40d9def` | Retest of #117 (PLAN-01m, cases §13) | [`results-2026-11-30-retest-117.md`](evidence/b2/results-2026-11-30-retest-117.md) | #327 |
| 30 Nov, 17:17–17:48 | `6b1f11a` | PERF-01a–f (#248); retests of #101 (PLAN-01n), #119 (A11Y-01b, d, e, f) and #115 (USER-01k, B1 cases 0.13), cases §13 | [`results-2026-11-30-retest-6b1f11a.md`](evidence/b2/results-2026-11-30-retest-6b1f11a.md) | this one |

| Item | Used |
| --- | --- |
| API client | Node `fetch` scripts with no dependencies, in place of the Swagger page: the same requests and bodies as the cases. Each prints `OK` / `ok` or `MISMATCH` / `FAIL` per expected result, and no token. Each output is next to its results file. |
| Browser | Chrome 144 on Windows 10. Headed through Claude in Chrome for TRN-02 and PLAN-02 (22 November); headless through playwright-core 1.64.1 for the 25 and 28 November screens; headed through playwright-core for PERF-01 (28 November). axe-core 4.10.2 for A11Y-01e. Chrome 158 on Linux, headed and slowed, for the administration screens of 28 November (15:48Z). |
| Server steps | ADM-06b, ADM-06e–f, TRN-02f and NOTIF-01i(4) need the staging host or its database. Lâm's bot ran them on request; its output is copied into the results files. |
| Test data | Synthetic `example.com` accounts `b2-s1` to `b2-s15` and `b2-a1` to `b2-a6`, the §1 password; synthetic `ZZ` courses and test groups, removed after each run. No real name, student ID, transcript or secret. |
| Model calls | None. |

Rate limits: sign-in allows 10 requests a minute from one address (and per `(IP, email)` pair on the current branch). The first attempts at ADM-05b–d (22 November) and ADM-07c–i (25 November) were refused with 429 because the test client sent sign-ins too fast; they were run again, and each results file explains what the refused attempt wrote. Two other first attempts stopped on a fault in the script (TRN-01b, SHARE-01a–j) and are recorded in the results files.

## 3. Automated checks

[CI run 46150225509](https://github.com/LLaammTTeerr/omnicourses/actions/runs/46150225509) ran on `f3479ac` (push to `main`, 28 November 2026, 13:33Z), the commit tagged `B2`, and is green. It counts as the B2 commit's automated results.

| CI job | What it ran | Result on `f3479ac` |
| --- | --- | --- |
| `backend` | typecheck, 1,234 unit tests in 80 files with coverage, build, 372 e2e tests in 25 files on PostgreSQL 18.6 (service container `postgres:18.6`), OpenAPI export | passed |
| `frontend` | lint, typecheck, 1,407 unit tests in 94 files, 68 browser tests in 13 files (Chromium), build | passed |
| `signed-commits`, `changeset`, `scope` | every commit signed, a changeset present, the change's scope | passed |

Coverage of the backend unit run: `src/rules` (the rule engine) **98.68 %** of statements (97.19 % of branches, 99.44 % of functions, 98.8 % of lines), above the Vision's 80 % floor; the whole backend 76.35 % of statements. The run's log prints `PayloadTooLargeError: request entity too large` lines during the unit tests: they come from the tests that send bodies over the limits on purpose, and every test passed.

## 4. Results

One line per group of cases from the same run with the same result. The results file of the run (§2) has a line for each case.

### TC-B2-PLAN-01 and PLAN-02: planner editing, live validation, failure and ownership

| IDs | Result | What happened |
| --- | --- | --- |
| PLAN-01a, c–f | passed (28 Nov) | Mouse drag with one batched drop preview and no save until the drop; the 24-credit flag; the drop bin; the prerequisite and not-offered previews and violations, cleared when moved back; the elective slot's coverage; a late answer for an older edit or drag ignored; the 30-term cap, and 31 terms or targets refused with 400; saving blocks leaving the page; a 401 never shows **Saved**; a lost answer re-reads the plan. |
| PLAN-01b | passed on retest (29 Nov, `27803eb`) | Failed on `778d120` and `4b038fe`: the arrow keys never announced the target term, because the live region got the target row's drop reason in the same tick, and today every row has one (no APCS course has offering terms recorded) ([#247](https://github.com/LLaammTTeerr/omnicourses/issues/247)). On `27803eb` (#303) every check of part b passed. ArrowDown says "CS470 would move to Term 3 2026–2027. Not checked: CS470: offering terms not recorded yet.", ArrowUp names Term 2, and Escape cancels with no `PUT`. The announcer probe shows one text per key, with nothing replacing it ([`results-2026-11-29-27803eb.md`](evidence/b2/results-2026-11-29-27803eb.md)). |
| PLAN-02a | passed on retest (28 Nov) | Failed on `086d49c` (#137). On `778d120` the 401 signs the student out at once with the toast "Your session has ended — your last change was not saved. Please sign in again."; **Saved** never shows; after signing in, the plan and the API hold CS160 only. |
| PLAN-02b | passed | A blocked save and a 500 each showed **Not saved** and put the board back to the saved plan. |
| PLAN-02c | passed on retest (28 Nov) | Failed on `086d49c` (#138). On `778d120` the chip says **Saving…** until the 30 s timeout, `GET /api/plans/{id}` follows the failed `PUT`, and the chip then says **Saved** with CS160 and CS163, as the server holds. |
| PLAN-02d, e | passed | Another student's plan ID answers 404 on all 8 routes, the same as an unknown ID; crafted boards answer 400; nothing of the other student changed. |

### TC-B2-TRN-01 and TRN-02: transcript entry and student-record integration

| IDs | Result | What happened |
| --- | --- | --- |
| TRN-01a–e | passed | Typed entry on **Transcript** (`5a5b9d5`, and again on `778d120`): incomplete rows block the save and say what to fix; a removed row changes nothing until a save; the save sends one `PUT` and the API holds exactly the rows saved; leaving with unsaved rows asks first; a blocked save keeps the rows. |
| TRN-01f | passed (28 Nov) | The same 3 rows from a table pasted with tabs, `|` or `;`, the header line skipped; bad lines listed by number with both load buttons disabled; **Replace draft rows** fills the review table with "+3 added / ~0 changed / -3 removed" and saves nothing. |
| TRN-01g | passed (28 Nov) | **Cancel** in the paste dialog leaves the table; **Cancel changes** brings back the saved rows, clears the summary, disables **Save transcript** and sends nothing. |
| TRN-02a–e, g, h | passed | A save replaces the transcript; two saves sent at the same moment, 10 times, never mixed; repeated and unknown courses are kept; the audit and the planner's **Taken** strip follow a save without a reload; a bad row or grade answers 400 and changes nothing. |
| TRN-02f | passed | The export matched the saved rows. After deletion and purge (by Lâm's bot), S2 had no row in any user table, and S1's transcript was unchanged. |

### TC-B2-ADM-01 to ADM-07: curriculum administration

| IDs | Result | What happened |
| --- | --- | --- |
| ADM-01a–c | passed | A shared-course edit needs the impact review (409 with the 11 curricula), then saves everywhere; a program administrator is refused; cohort fields in a catalog edit answer 400. |
| ADM-01d, e | passed | The catalog screen's impact review, and the refused section for a program-only administrator. |
| ADM-02a–h | passed | Signed-out 401, no-role 403, own-program writes, another program refused with nothing of it leaked, catalog and access roles kept apart, a revoked grant refused at once with the old token, the last access manager kept. |
| ADM-02i–l | passed | Each role sees only its sections; a grant revoked while a form is open is refused and the form is kept; group writes in the own program, refused in another. |
| ADM-03a–f | passed | A second cohort, APCS2099, with its groups and links, leaves the first cohort's plans, audit and curriculum unchanged; duplicates, bad values and other programs are refused. |
| ADM-03g | passed (28 Nov, `4b038fe`) | A cohort's `totalCreditsMin` and a group's `creditsTotal` / `creditsTotalMin` save as whole numbers ≥ 0, clear with `null`, and a negative or decimal value answers 400; a group keeps the total of its kind (compulsory: `creditsTotal`, elective: `creditsTotalMin`); another program's administrator gets 403. The access manager sets `trainingType` when creating a program, and a later `PATCH` of it answers 400. The test program `ZZ-ADM03G` stays (§7). The audit with a new total: #245's e2e test "lets the administrator enter the cohort and group credit totals, and the audit then checks them" (`curriculum-admin-programs.e2e-spec.ts`: `totalCreditsMin` 130 → audit `totalRequired` 130, `remaining` 126); ADM-03g as written has no audit step (Lâm, 28 Nov). [`results-2026-11-28-4b038fe.md`](evidence/b2/results-2026-11-28-4b038fe.md) |
| ADM-04g, ADM-07k | not applicable | Lâm, 28 Nov: no total check. A link removal or a group-link file may leave a group off its credit total, and the audit shows the gap. |
| ADM-04a–f | passed | Unlinking, a course a rule still names (409), a linked course (409), a group a saved plan uses (409, fixed by #172 before the run), catalog deletion by role, codes that cannot change. |
| ADM-05a–d | passed | Field validation, duplicate codes, an impact list that changed during the review, deletions refused while a transcript or plan names the course, and edits that leave saved transcripts and plans unchanged. |
| ADM-05e–g | passed | The same on the screens: field errors, Cancel, the three lost-answer outcomes, and the review after `impact_changed`. |
| ADM-06a–g | passed | A new account has no grant; the bootstrap refuses when an access manager exists; grants and revocations take effect at once; the export holds the user's own grants only; a granter's purge keeps the grants it gave; the user ID and the access screen. |
| ADM-07a–i | passed | CSV import of courses and group links: roles, per-record errors in order, nothing saved from a file with an error, preview and confirmation with a review version, re-import with no duplicate, an impact change or a revoked grant at confirmation refused. Run again on `f3479ac` after #166 (29 Nov, [`results-2026-11-29-f3479ac.md`](evidence/b2/results-2026-11-29-f3479ac.md)): blank period cells are saved and read back as `null` (ADM-07d); ADM-07e and h passed with cases 0.16, whose F3 `changedFields` also name the three periods F3 sets to 0. |
| ADM-07j | passed | On `f3479ac` (29 Nov, [`results-2026-11-29-f3479ac.md`](evidence/b2/results-2026-11-29-f3479ac.md)): 1,000 records **200**; 1,001 records and 1 MiB + 1 byte **413** `payload_too_large`; the 6.3 MiB body **413** JSON "The CSV is larger than 1 MiB of UTF-8 text" and the 7.2 MiB body **413** JSON "The request body is larger than 7 MiB". On 25 Nov the two larger bodies got staging nginx's HTML 413; `setup.sh` set `client_max_body_size 8m` on 28 Nov. |

### TC-B2-SHARE-01: export and sharing

| IDs | Result | What happened |
| --- | --- | --- |
| SHARE-01a–k | passed | A share link reads only the allowed keys, with no ID, email, grade or transcript row; the owner's choices for name and transcript checks; the reader cannot write; revoked, replaced, deleted, unknown and deleted-owner links all give the same 404 page; the export holds no token; 120 guesses then 429, with `noindex` and `no-store` on every answer. |
| SHARE-01l | passed (28 Nov) | The Share dialog starts with both choices off and warns before the transcript choice is saved; signed out, `/shared/{token}` is read-only, `noindex, nofollow`, shows the owner's name and transcript checks only when chosen, and no grade or email; the A4 PDF (3 pages) is readable with nothing clipped; after **Stop sharing** the link shows "This plan is not shared". |

### TC-B2-NOTIF-01: notifications

| IDs | Result | What happened |
| --- | --- | --- |
| NOTIF-01a–c | passed | Routes, validation and not-found; a registration date makes one `registration_soon` or `registration_open`, a term start one `term_start`, and other kinds none. |
| NOTIF-01d | passed | (1) on 25 Nov: a registration date entered three days ahead, after its 7-day reminder day, made no notification. (2) on 28 Nov: exactly one `registration_open`, made at 00:00 Vietnam time on the opening day; the test date `E-d` was then deleted. |
| NOTIF-01e–i | passed | A student who joins later gets the current notices; another program's dates reach nobody here; moved and deleted dates make no repeat and keep what was sent; a saved transcript change makes one `transcript_changed`, a refused, cancelled or failed save none; read, unread and paging; another student's IDs give 404; an account waiting for deletion gets nothing until it is restored. |
| NOTIF-01j | passed (28 Nov) | At 1280 and 360 px, in Vietnamese and English: the badge equals the API's unread count; cards newest first in the page language, no course code or grade on `transcript_changed`; **Mark as read** and the audit link each mark one read and lower the badge; **Mark all as read** clears every marker and the badge. |

### TC-B2-PERF-01: planner validation time

| IDs | Result | What happened |
| --- | --- | --- |
| PERF-01a, b | passed (28 Nov) | The fixture's checksum, Q's empty transcript and 46 placements, CS420 `null`; V, P and C each draw their expected result and undo; the network profile (health requests 109–123 ms). |
| PERF-01c, f | passed (30 Nov, `6b1f11a`) | After #330, one request per edit. V: median 237.4 ms, max 271.1, 0 of 30 at or over 300 ms; O: median 227.8 ms, max 250.3, 0 of 30 ([`results-2026-11-30-retest-6b1f11a.md`](evidence/b2/results-2026-11-30-retest-6b1f11a.md)). Failed on 28 November: on `778d120` V median 297.8 ms (15 at or over 300 ms), O 305.1 ms (19, max 720.7 ms); on `4b038fe` V 290.6 ms (8), O 316.4 ms (29) ([`results-2026-11-28-perf.md`](evidence/b2/results-2026-11-28-perf.md)). |
| PERF-01d, e | **failed** (30 Nov, `6b1f11a`) | P: median 212.4 ms, p95 248.9, max **401.6**, 1 of 30 at or over 300 ms; C: median 204.4 ms, p95 229.1, max **361.5**, 1 of 30. Every other run was 248.9 ms or less. P's slow run had a normal PUT (181 ms), so the time went on the client; C's had a 311.7 ms PUT. On 28 November: `778d120` P 307.5 ms (28 at or over 300 ms), C 303.0 ms (16); `4b038fe` P 295.8 ms (12), C 330.1 ms (30). [#248](https://github.com/LLaammTTeerr/omnicourses/issues/248) reopened (Hoà, Triết). |

### TC-B2-A11Y-01: usability of the B2 screens (administration on 25 Nov, the other B2 screens on 29 Nov)

| IDs | Result | What happened |
| --- | --- | --- |
| A11Y-01a, b, c, g, h | passed | Every administration route at `5a5b9d5` is in the table; keyboard journeys; no sideways scroll in 46 states at 8 widths; every status in words; names and roles. On `f3479ac` (29 Nov, [`results-2026-11-29-a11y.md`](evidence/b2/results-2026-11-29-a11y.md)): `a` added the transcript, planner, sharing, notification, `/admin/calendar` and `/admin/import` screens to §10 (cases 0.17), and `b, c, g, h` passed on their 22 states. |
| A11Y-01d | passed on retest (28 Nov) | Failed on `5a5b9d5` (#170). On `778d120` the green "saved after all" line follows the language, and `<html lang>` follows in all 46 states. The API's own field messages stay English on a Vietnamese page (`lang="en"`): a known deviation ([#154](https://github.com/LLaammTTeerr/omnicourses/issues/154)). On the B2 screens (29 Nov) `<html lang>` and every label follow; what stays Vietnamese is curriculum data, the regulation's title and pasted text. |
| A11Y-01e | passed on retest (30 Nov, `6b1f11a`) | On `5a5b9d5`, 105 of 184 axe runs failed `color-contrast`. On `778d120` and `4b038fe`, 1 of 184: the hovered primary **Lưu** of the prerequisites dialog, light theme, white on `#4671df`, 4.47:1 (4.5 needed) (#119). On the B2 screens (29 Nov): `scrollable-region-focusable` in the paste dialog at 360 px ([#296](https://github.com/LLaammTTeerr/omnicourses/issues/296)) and `color-contrast` on a lifted planner tile's note, 4.11:1 light ([#297](https://github.com/LLaammTTeerr/omnicourses/issues/297)); both passed on retest on `27803eb`. On `6b1f11a`, after #331: no `color-contrast` in any of the 46 administration states ([`results-2026-11-30-retest-6b1f11a.md`](evidence/b2/results-2026-11-30-retest-6b1f11a.md)). |
| A11Y-01f | passed on retest (30 Nov, `6b1f11a`) | On `778d120` and `4b038fe` the light text-field border on the group panel's tint was 2.79:1 (`#848d9f` on `#e4ebfb`) (#119). On `6b1f11a`, after #331: 3.51:1 light, 4.14:1 dark; the group dialog's field border 5.48 / 5.81, focus rings 5.48 / 5.81, every text pair 4.5:1 or more. The card separators at 760 px and below (1.18 light, 1.20 dark) are **not applicable** (decided 1 December 2026): WCAG 1.4.11 covers what is needed to identify a control or its state, a divider between cards is decorative, and each control in a card has its own border. On the B2 screens (29 Nov) every measured pair passes but #297's; on `27803eb` #297's note reads 4.81:1 light and 5.66:1 dark with its row faded. |
| A11Y-01i | blocked (F8 part) | Keyboard alternative to dragging (`PLAN-01b`) and readable Print/PDF (`SHARE-01l`) are now built on this branch; non-disruptive streamed updates remain blocked until F8 advisor chat lands in B3. |

### TC-B2-OPS-01: nightly backups, restore rehearsal and deploy health rollback

| IDs | Result | What happened |
| --- | --- | --- |
| OPS-01a | passed (28 Nov, host) | Timer enabled, `20:00 UTC`, `Persistent=yes`; a manual run exited 0 and wrote prod and stag daily dumps at 640 `root:omnicourse` in 750 directories; pre-deploy pools hold 14 per environment, daily 1; no sync hook. The `/privacy` comparison (USER-01p) was not rechecked. |
| OPS-01b | passed (28 Nov, host) | The latest stag nightly dump passed `gzip -t` and restored into `omnicourse_rehearsal` with `ON_ERROR_STOP`, exit 0: migrations, courses, users, programs, curriculums, requirement_groups 17 / 249 / 114 / 11 / 12 / 133, equal to stag; prod unchanged at 17 / 249 / 18 / 10 / 11 / 133; FK rules CASCADE 20, RESTRICT 12, SET NULL 4; the database dropped, 0 left. |
| OPS-01c | passed (28 Nov, harness) | In a disposable harness with stubs (`sudo`, `omnicourse-root`, a synthetic git source, the build skipped, the failure induced by a patched health query), health went 200 `ok`/`up` to 503 `degraded`/`down` with no version string; the unmodified `omnicourse-deploy` logged `health check failed for <sha>`, switched back with `mv -T`, restarted, logged `rolled back to <prev>` and exited 1; the previous release then answered 200. Finding: no health probe after the rollback, about 2 s refused ([#267](https://github.com/LLaammTTeerr/omnicourses/issues/267)). |

## 5. Defects and deviations

| Issue | Found by | State on 28 November |
| --- | --- | --- |
| [#137](https://github.com/LLaammTTeerr/omnicourses/issues/137) A save refused with 401 shows Saved and hides the lost change | PLAN-02a | fixed; retest passed on `778d120` |
| [#138](https://github.com/LLaammTTeerr/omnicourses/issues/138) A save with no answer says Not saved without reading the plan | PLAN-02c | fixed; retest passed on `778d120` |
| [#170](https://github.com/LLaammTTeerr/omnicourses/issues/170) The saved-after-all notice ignores a language switch | A11Y-01d | fixed by #210; retest passed on `778d120` |
| [#119](https://github.com/LLaammTTeerr/omnicourses/issues/119) Contrast (B1), with the administration's cases added on 25 November | A11Y-01e, f | fixed by #331; retest passed on `6b1f11a` (A11Y-01b, d, e, f, on the B1 and administration screens; [`results-2026-11-30-retest-6b1f11a.md`](evidence/b2/results-2026-11-30-retest-6b1f11a.md)); the card separators are not applicable (A11Y-01f, decided 1 December 2026) |
| [#154](https://github.com/LLaammTTeerr/omnicourses/issues/154) Per-field server errors in English on a Vietnamese page | A11Y-01d | deviation (`lang="en"` marked), accepted as an exception at the B2 decision (§8) |
| [#171](https://github.com/LLaammTTeerr/omnicourses/issues/171) Deleting a group a saved plan names answers 500 | ADM-04d probe | fixed by #172 before ADM-04 ran (verified **409** in ADM-04d) |
| [#174](https://github.com/LLaammTTeerr/omnicourses/issues/174) The export writes date columns as the day before | seen in NOTIF-01i | fixed by #175; retest passed on `778d120` (RETEST-175) |
| [#163](https://github.com/LLaammTTeerr/omnicourses/issues/163) Text fields with a null character or a variation selector answer 500 | review | fixed by #179; retest passed on `778d120` (RETEST-179a, b) |
| [#247](https://github.com/LLaammTTeerr/omnicourses/issues/247) The keyboard lift never announces the target term | PLAN-01b | fixed by #303; retest passed on `27803eb` (PLAN-01b passed) |
| [#248](https://github.com/LLaammTTeerr/omnicourses/issues/248) An edit takes about 300 ms because the save and the check run one after the other | PERF-01c–f | new on `778d120`; #330 (one request per edit) cut the medians to 204–237 ms on `6b1f11a`, but PERF-01d and e each had one run over 300 ms; **reopened** 30 Nov (Hoà, Triết) |
| [#254](https://github.com/LLaammTTeerr/omnicourses/issues/254) One dashboard load sends one audit request per past term | B1 regression (PERF-01) | new on `4b038fe`; fixed by #258; retest passed on `7e56426` (RETEST-254: 1 audit request per dashboard load) |
| [#255](https://github.com/LLaammTTeerr/omnicourses/issues/255) A reload during the session refresh signs the student out | B1 regression (PERF-01 probe) | fixed by #257; retest passed on `7e56426` (RETEST-255: 18 of 18 reloads stayed signed in; B1 PERF-01d, g passed) |
| [#261](https://github.com/LLaammTTeerr/omnicourses/issues/261) A cold `/audit` load takes 2 s or more in 2 of 5 runs | B1 regression (PERF-01f) | new on `4b038fe`; rerun passed on `7e56426` with #258 and a settled sign-in (RETEST-261: max 1,011 ms, every request 200); open until Lâm closes it |
| [#249](https://github.com/LLaammTTeerr/omnicourses/issues/249) Transcript summary buttons overlap the result counts at 1280 px | TRN-01 screenshots | fixed by #302; retest passed on `27803eb`; outside TRN-01's expected results, so TRN-01 stays passed |
| [#267](https://github.com/LLaammTTeerr/omnicourses/issues/267) `omnicourse-deploy` runs no health probe after a rollback; the previous release refuses connections for about 2 s | OPS-01c | new on `f3479ac`, open; OPS-01c passes as written |
| [#270](https://github.com/LLaammTTeerr/omnicourses/issues/270) The section tabs on a phone, the CSV template and the footer while a page loads | `/admin/import`, `/admin/calendar` screen checks (not a failed check) | new on `f3479ac`, open (look and feel) |
| [#272](https://github.com/LLaammTTeerr/omnicourses/issues/272) The calendar event kind chip overlaps the term column on narrow screens | screen checks, `/admin/calendar` (360 px) | new on `f3479ac`; seen on a synthetic list; open (Hoà) |
| [#273](https://github.com/LLaammTTeerr/omnicourses/issues/273) On phones, Tab can move focus to a control hidden behind the fixed tab bar | screen checks, `/admin/import` (360 px) | new on `f3479ac`; affects any signed-in page from 360 to 960 px; open (Hoà) |
| [#296](https://github.com/LLaammTTeerr/omnicourses/issues/296) The paste dialog's error list and preview cannot be scrolled from the keyboard at 360 px | A11Y-01e (B2 screens) | fixed by #299; retest passed on `27803eb` |
| [#297](https://github.com/LLaammTTeerr/omnicourses/issues/297) A lifted planner tile's "taken" note is 4.11:1 in the light theme | A11Y-01e, f (B2 screens) | fixed by #300; retest passed on `27803eb` (4.81:1 light, 5.66:1 dark); not a #119 colour |

## 6. Open items

Each item updates this report when it runs on the B2 candidate.

| # | Item | Owner | Next |
| --- | --- | --- | --- |
| 1 | Carry the results to the B2 candidate | Dũng, Lâm | Done for staging `4b038fe` (28 November, [`results-2026-11-28-4b038fe.md`](evidence/b2/results-2026-11-28-4b038fe.md)): the 28 November cases whose screens or routes changed since `778d120` were rerun with the same results; RETEST-175 and NOTIF-01d(2) keep their `778d120` result (no change to the export; #229 only moved the same SQL, pinned by `account-state.spec.ts`). PERF-01a–f ran on `4b038fe` at 11:00Z once the connection was normal, with the same results ([`results-2026-11-28-perf.md`](evidence/b2/results-2026-11-28-perf.md)). **Done for the tag** `f3479ac` (30 November, [`coverage-4b038fe-to-f3479ac.md`](evidence/b2/coverage-4b038fe-to-f3479ac.md)): each of the 14 `src/` changes after `4b038fe` is covered, and no case needs a rerun. #233 (routes): covered by A11Y-01a on `f3479ac`, which opened every route. #234 and #263 (the admin write check and DTOs moved): covered by ADM-07a–j on `f3479ac`. #237 (dashboard folder): covered by RETEST-254 and B1 PERF-01b–h on `7e56426`, and A11Y-01a. #257: covered by RETEST-255. #258: covered by RETEST-254. #166: covered by the ADM-07 rerun. #235 (CLC 2025 seed) has no staging effect, because the seed inserts only missing rows. #236, #238, #239, #244, #252 and #253 change tests, names or entity metadata only (`openapi.json` changed only in #257 and #258). |
| 2 | `ADM-07j` (4)–(5) | Dũng | `setup.sh` and `OPS-01a–c` are done (28 Nov, [`results-2026-11-28-ops.md`](evidence/b2/results-2026-11-28-ops.md)). **Done:** ADM-07j passed on `f3479ac` (29 Nov, [`results-2026-11-29-f3479ac.md`](evidence/b2/results-2026-11-29-f3479ac.md)), and ADM-07a–i passed again there after #166. B2 is tagged at `f3479ac` by deploy run 46151940618. |
| 3 | CSV import and `/admin/calendar` screen checks | Thắng | Done on staging `f3479ac` (28 November, [`results-2026-11-28-admin-screens.md`](evidence/b2/results-2026-11-28-admin-screens.md)), at 360 and 1280 px in Vietnamese and in English. Nothing past an edge and no sideways scroll, Tab reaches every control in order, and every error message is readable and in the page's language (the server's own text is English, marked `lang="en"`, deviation #154). **Two defects at 360 px, filed:** [#272](https://github.com/LLaammTTeerr/omnicourses/issues/272) (the event kind chip overlaps the term column in the calendar list) and [#273](https://github.com/LLaammTTeerr/omnicourses/issues/273) (Tab can reach a control hidden behind the fixed tab bar, on any signed-in page from 360 to 960 px; seen on `/admin/import`). **Real data done** on staging `8915b4e` (1 December, [`results-2026-12-01-calendar-real.md`](evidence/b2/results-2026-12-01-calendar-real.md), [#326](https://github.com/LLaammTTeerr/omnicourses/issues/326)): 7 synthetic events on APCS, one of each kind; the list, edit and delete dialogs at 360 and 1280 px in both languages, one edit saved and all 7 deleted through the screen, no notification made and nothing left. 142 of 154 checks passed. No new defect: at 360 px #272 hits 4 kinds in Vietnamese (registration, add/drop, term end, term start) and 1 in English (registration), and #273 shows on `/admin/calendar` too (a row's Edit and Delete behind the tab bar). A11Y-01's axe checks were not run on this state. Look-and-feel notes (section tabs on a phone, the CSV template, the footer while a page loads) are in [#270](https://github.com/LLaammTTeerr/omnicourses/issues/270). |
| 4 | B1 regression on B2 (cases §12) | Dũng | Ran on `4b038fe` on 28 November ([`results-b1-regression-2026-11-28.md`](evidence/b2/results-b1-regression-2026-11-28.md)): as expected, with the cases updated for the dashboard rebuilt in #214 (B1 cases 0.12) and for #207's 503 (B0 cases 0.3); new defects #254 and #255; the light `.delta` chip of the dashboard added to #119. B1 PERF-01b–h ran at 10:16Z ([`results-2026-11-28-perf.md`](evidence/b2/results-2026-11-28-perf.md)): b, c, e and h passed; f failed (2 of 5 cold audit loads at or over 2 s, [#261](https://github.com/LLaammTTeerr/omnicourses/issues/261), rerun once #258 is on staging); d and g are **blocked by #255** (the warm series reloads during the session refresh and is signed out). On `7e56426` ([`results-2026-11-28-7e56426.md`](evidence/b2/results-2026-11-28-7e56426.md)), after #257 and #258, all of b–h passed, with each request's status code recorded (all 200) and at least 4 s between dashboard loads. DEP-01f passed on 29 November ([`results-b1-regression-2026-11-29.md`](evidence/b2/results-b1-regression-2026-11-29.md)): the `B2` tag, its deploy run 46151940618 and staging are all `f3479ac`. DEP-01e and GUIDE-01o's second reader passed on 30 November on `40d9def`, with Thắng as tester Y on another network ([`results-b1-regression-2026-11-30.md`](evidence/b2/results-b1-regression-2026-11-30.md)): he signed in at 15:36:51Z and loaded the guides 6 times between 15:41:01 and 15:41:27Z, while this address got 429 on sign-in and on the guide list. |
| 5 | Retests of B1 defects (cases §13) | Dũng | **Done** on `6b1f11a` (30 November, [`results-2026-11-30-retest-6b1f11a.md`](evidence/b2/results-2026-11-30-retest-6b1f11a.md)): #101 (PLAN-01n), #119 (A11Y-01b, d, e, f) and #115 (USER-01k as rewritten in B1 cases 0.13) passed. #114: deferred to B3, not run on B2 (§1, known gaps). #117 passed on `40d9def` (30 November, [`results-2026-11-30-retest-117.md`](evidence/b2/results-2026-11-30-retest-117.md)): 120 saves got 200, and the browser's next save, request 121, got 429 and was sent again after 2, 5 and 10 seconds. |
| 6 | New defects of 28 November | Hoà, Triết; Dũng retests | [#247](https://github.com/LLaammTTeerr/omnicourses/issues/247) (PLAN-01b, keyboard lift announcement), [#248](https://github.com/LLaammTTeerr/omnicourses/issues/248) (PERF-01c–f, edit validation about 300 ms) and [#249](https://github.com/LLaammTTeerr/omnicourses/issues/249) (transcript buttons over the result counts). **#247, #249 retested on `27803eb`: passed** (29 November, [`results-2026-11-29-27803eb.md`](evidence/b2/results-2026-11-29-27803eb.md)); PLAN-01b passed. [#296](https://github.com/LLaammTTeerr/omnicourses/issues/296) and [#297](https://github.com/LLaammTTeerr/omnicourses/issues/297), found by A11Y-01e on 29 November, retested there too: passed. #248 retested on `6b1f11a` (30 November, after #330): PERF-01c and f passed, d and e failed on one run each; #248 reopened, and it is the one failed case left for the decision. |
| 7 | Planner, transcript, sharing and notification screens in A11Y-01 | Dũng | **Done** on `f3479ac` (29 November, [`results-2026-11-29-a11y.md`](evidence/b2/results-2026-11-29-a11y.md)): A11Y-01a added them, `/admin/calendar` and `/admin/import` to §10 (cases 0.17), and b–h ran on 22 states; two new defects, #296 and #297. |
| 8 | Case wording | Dũng | **Done** in cases v0.17 (29 November): TRN-01a, b, f, SHARE-01l, PLAN-01a, b, d, f and PLAN-02a now quote the screens as built (each listed in [`results-2026-11-28.md`](evidence/b2/results-2026-11-28.md)). |
| 9 | §3 Automated checks | Dũng | **Done:** CI run 46150225509 on `f3479ac` is green, `src/rules` at 98.68 % of statements (§3). |

## 7. Test data left on staging

From the 21–28 November runs, as each results file's "State after the run" or "Test data left" says:

- Accounts `b2-s1`, `b2-s3` to `b2-s15` and `b2-a1` to `b2-a4`, with the transcripts and plans their files list. `b2-s2`, `b2-a5` and `b2-a6` are deleted and purged. The A11Y-01 accounts `b2-a11y3` to `b2-a11y6` were deleted at the end of their runs. Q (`b2-s7`) and L (`b2-s15`) were signed up on 28 November: Q keeps the plan "PERF-01" with the fixture's board; L keeps "Default plan" and "What-if: Default plan".
- A1 to A4 hold the grants of cases §1; A4 is the only active access manager.
- APCS has an empty third cohort, APCS2099 (`c11cd85d-6ab8-4902-8146-eba313b46b05`), which no route deletes (Lâm's bot agreed, 25 November); ADM-03g left it with no group and `totalCreditsMin` `null`.
- A test program, **ZZ-ADM03G** "Chương trình thử ADM-03g" (`478bc0e5-0ba7-4e82-9875-b71210a683bd`, `trainingType` `standard`, no cohort), made by ADM-03g (14), which no route deletes (Lâm's bot agreed, 28 November).
- No NOTIF-01 test date is left: `E-d` was deleted on 28 November after NOTIF-01d(2). The notifications that NOTIF-01's dates made stay in every APCS inbox on staging (ADR 0018, decision 7).
- O (`b2-s12`) keeps "SHARE-01 plan (renamed)" with **no** live share link: SHARE-01l stopped the 25 November link and its own.
- CS420's offering terms are `null` again (PLAN-01c and PERF-01f set and cleared them).
- From the retests of 30 November ([`results-2026-11-30-retest-6b1f11a.md`](evidence/b2/results-2026-11-30-retest-6b1f11a.md)): `b1-run-d01-p06@example.com` (APCS 2024, the completion fixture) and `b1-run-d01-a01@example.com` (onboarding not finished). `b2-r119-u`, `b2-r119-k` and `b2-r115` were deleted at the end of their runs. Q's plan "PERF-01" holds the fixture's board, and CS420's offering terms are `null` again.
- No `ZZ` test course and no test group is left.

## 8. Decision

**Decision: B2 is accepted with exceptions** (Dũng, 1 December 2026, at Lâm's delegation: Lâm handed the B2 decisions to Dũng in his Discord thread, "ask Dung", 30 November 2026, 17:16 UTC). It was made on the figures this report gives for the candidate as staging and production serve it, `6b1f11a` (the `B2` tag `f3479ac` plus #329, #330, #331 and documentation): **117 passed, 2 failed, 1 blocked, 0 not run and 2 not applicable** (122 cases). What was observed stays as recorded above; the decision changes no result.

**The calls of 1 December 2026, made by Lâm's assistant, are confirmed by Dũng at Lâm's delegation:**

- **#115, option (a):** the app stays as built. USER-01k (B1 cases 0.13), the A11Y-01 onboarding state and UC-01 A7 describe it, and USER-01k passed on `6b1f11a`. A "program not listed" path is for B3; #115 stays open.
- **#114:** G02 and G06 are deferred to B3, because a team member can follow G02 on the portal only in the course-registration window (late December 2026) and G06 only with an account that owes tuition. #114 stays open.
- **#119, the administration's card separators:** not applicable in A11Y-01f. WCAG 1.4.11 covers what is needed to identify a control or its state; a divider between cards is decorative, and each control in a card has its own border.

The exceptions, each kept visible and carried to B3:

- **2 failed: PERF-01d and e** ([#248](https://github.com/LLaammTTeerr/omnicourses/issues/248), reopened; Hoà, Triết). One run of 30 each was over 300 ms (P 401.6 ms, C 361.5 ms); the medians are 212.4 and 204.4 ms, and every other run was 248.9 ms or less. PERF-01c and f pass. To rerun after the next fix.
- **1 blocked: A11Y-01i**, the streamed advisor updates of F8, which is B3.
- **Known gaps deferred to B3** (§1): G02 and G06 (#114); a "program not listed" path in onboarding (#115); the `/admin/calendar` state "APCS's events" (#326, Thắng).
- **Deviation [#154](https://github.com/LLaammTTeerr/omnicourses/issues/154):** per-field server errors are in English on a Vietnamese page, marked `lang="en"`.
- **Smaller open defects, each with an owner (§5):** #261 (rerun passed; open until Lâm closes it), #267, #270, #272 and #273.

As in B0 and B1, these are accepted exceptions, never passes, and they do not waive B3's requirements ([test plan §7](test-plan.md#7-when-a-build-is-ready)).

Against the acceptance criteria of test plan §7:

- **Typecheck, tests, build, e2e and browser checks pass for the candidate:** yes. [CI run 46469910858](https://github.com/LLaammTTeerr/omnicourses/actions/runs/46469910858) on `6b1f11a` is green: backend unit tests in 102 files, e2e tests in 28 files, frontend unit tests in 96 files and browser tests in 16 files. The tag `f3479ac` was green too (§3).
- **All required detailed cases pass:** no; accepted as exceptions. 117 of 122 passed; 2 failed, 1 is blocked and 2 are not applicable (§1).
- **No open defect exposes another student's data, loses data, gives a known wrong academic result or blocks a required task:** none was found. #248 is a response-time limit missed by single runs; the result it shows is the engine's. #101, B1's wrong credit figure on the planner, passed its retest.
- **The report identifies the commit, the environment, the evidence, the coverage and the measured NFRs:** yes. The rule engine (`src/rules`) is at 98.76 % of statements on `6b1f11a` (98.68 % on `f3479ac`), above the Vision's 80 %. The planner's validation result: medians 204–237 ms against 300 ms (PERF-01c–f). Accessibility: A11Y-01a–h pass on the B1, administration and B2 screens, in every state reached.
