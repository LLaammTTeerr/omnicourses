# B3 test cases

- Owner: Dũng (detailed cases, runs and reports, [test plan §1](test-plan.md)). Version 0.1 written by Thắng.
- Build: B3, 13 December 2026. Test window 30 November–13 December ([test plan §8](test-plan.md#8-schedule-and-remaining-work)).
- Version: 0.5, 8 December 2026. 0.5 follows the fix of #422 (point 2): without consent, a question for the student's own GPA or pass status gets the fixed consent reply even when it also matches a regulation clause, so ADV-01e names `"What's my GPA?"` and its Vietnamese form, and ADV-01h (6) no longer reaches the model after consent is withdrawn. Version 0.4, 7 December 2026. 0.4 follows the fix of #416: ADV-01m's gate half passes (only its model half still fails), and ADV-01h says what (2) returns after consent is withdrawn (the fixed consent reply, no model call). Version 0.3, 7 December 2026. 0.3 marks ADV-01h (3) and ADV-01m as failing until the advisor can link a guide (#418) and G06 is published (#114), and says what h (2) and (6) return after consent is withdrawn. Version 0.2, 7 December 2026. 0.2 follows the review of #414: ADV-01e asks a record question that the topic gate refuses for consent; ADV-01h asks the tuition question in Vietnamese and adds `"What's my GPA?"`; ADV-01m expects UC-08 A9 for the English tuition question and fails until #416 is fixed; ADV-01g makes a usage row before the purge; SEC-01a checks consent without IDs; §12 uses B2's ID style. Version 0.1, 7 December 2026. First version: the scaffold of every B3 parent check, the cases that the build of 7 December can run, and the blocked cases with what each waits for.
- Parent checks: test plan §5, rows `TC-B3-GEN-01`, `TC-B3-GOAL-01`, `TC-B3-WHAT-01`, `TC-B3-ADV-01`, `TC-B3-GUIDE-01`, `TC-B3-ADM-01` and `TC-B3-REG-01` of [B3 checks](test-plan.md#b3-checks), and `TC-B3-PERF-01`, `TC-B3-SEC-01`, `TC-B3-AI-02` and the B3 half of `TC-B2-OPS-01` of [Coverage and speed](test-plan.md#coverage-and-speed). The B1 and B2 checks that the plan says to repeat in B3 (`TC-B1-PERF-01`, `TC-B2-PERF-01`, `TC-B2-A11Y-01`) are in §12. Each detailed case has its parent's ID plus a letter, such as `TC-B3-ADV-01a`. The text around the tables shortens it to `ADV-01a`.

This file follows [B2 cases](test-cases-b2.md). Each section below gives one parent check from the test plan, its owners and what must be built before it can run. Do not add steps or expected results that the test plan, the use cases or the feature owner do not state. Where the expected result is not agreed yet, or the feature is not built, the case is **blocked** and names what it waits for. A blocked case gets its full steps and expected text in a later version of this file, once its feature merges, from the screens as built.

## 1. Before you start

**Where to test.** On staging, as in B2 ([B2 cases §1](test-cases-b2.md#1-before-you-start)). The local setup, the network profile, the rules for database cases, the Swagger page and the DevTools snippets are the same as in B2 unless a case says otherwise.

**Test accounts.** Synthetic accounts only: made-up `example.com` addresses with synthetic data, never a real student, transcript, student ID or name (AGENTS.md, hard rule 3). Use the prefix `b3-`. Each account below has password `correct horse battery` and display name `Test Student`, and is onboarded to APCS 2024 with the goal fields unset, unless its row says otherwise. The first case that needs an account signs it up; later cases sign in.

| Name | Email | Used for |
| --- | --- | --- |
| V1 | `b3-s1@example.com` | ADV-01a–e, h and m: consent, request checks, fixed replies and the live run. Transcript T-K of [B2 cases §1](test-cases-b2.md#1-before-you-start) |
| V2 | `b3-s2@example.com` | ADV-01f: signed up, onboarding **not** finished, no transcript (UC-08 A8) |
| V3 | `b3-s3@example.com` | ADV-01g: deletion and purge of an account that gave consent |
| G1 | `b3-s4@example.com` | GEN-01 and GOAL-01: transcript T-A of B2 §1, goal fields set by the case |
| W1 | `b3-s5@example.com` | WHAT-01: one saved plan and transcript T-A |
| U1 | `b3-s6@example.com` | GUIDE-01: a saved plan with courses in the next term |
| C1 | `b3-s7@example.com` | ADM-01: the student of the first cohort, whose plan and audit are the baseline |
| C2 | `b3-s8@example.com` | ADM-01: the student who onboards to the new cohort |
| E1 | `b3-s9@example.com` | REG-01: the end-to-end journey, ending with export and deletion |

ADM-01 also uses the administrators A1–A4 of [B2 cases §1](test-cases-b2.md#1-before-you-start) with the grants they hold on staging.

**AI on staging.** Only the advisor (F8) calls a model today; F6's goal box is not built ([deploy/README.md](../../deploy/README.md)). Before a run, ask the bot in the PR's Discord thread whether staging has an AI key and what `AI_DAILY_CALLS_PER_USER` is, and record the answer (never the key). Without a key, or with the cap at `0`, an on-topic question answers **503** `ai_unavailable` and the off-topic refusal still answers **200**. A case that needs a real model answer is a **synthetic live run**: it spends credit, so it runs only when Lâm authorizes it, with the accounts above and synthetic transcripts only (test plan, `TC-B3-PERF-01`). CI never calls a provider: the automated advisor tests use `FakeLlmService`.

**Recording results.** This file is not a test report and holds no result, with one exception: §5 notes the outcome of the first staging run of ADV-01h–m. Record each run as in [B1 cases §1](test-cases-b1.md#1-before-you-start) ("Recording results"): case ID, result (**passed**, **failed**, **blocked** or **not run**, with the reason for the last two), build tag and commit, browser and version, and the screen width for screen cases. Write the results of a run in `docs/test/evidence/b3/results-<date>.md`. A case whose feature is not in the B3 candidate is **not run: feature not merged** ([test plan §7](test-plan.md#7-when-a-build-is-ready)). Never record a token, a password, a password hash or an AI key.

**Evidence.** Store screenshots, logs and measurements in `docs/test/evidence/b3/`, named as in `evidence/b2/`: lowercase, with a prefix and the case ID, for example `a-adv-01a-consent.json`. The folder is created with the first evidence file.

**Build status on 7 December 2026.** The "Depends on" line of each section uses this status ([README, What is built](../../README.md#what-is-built)):

- Done: the advisor API (`POST /api/advisor/ask`, `GET`/`PUT`/`DELETE /api/advisor/consent`, ADR 0016 option A), the AI gateway with the Anthropic and OpenRouter clients and the daily cap (`AI_DAILY_CALLS_PER_USER`, `0` switches AI off); the guides G01 and G07 published, G02 and G06 drafts; the F12 administration API and the `/admin` screens for curriculum, catalog, CSV import and access, including new programs (access screen) and new cohorts (curriculum screen).
- Not built: F6 (generator and goal box), F7 (what-if), the F8 chat screen, the B3 guides G03–G05 and G08–G14, guide problem reports and suggestions, guide values from the student's own data, the screens that enter credit totals or a training type.

## 2. TC-B3-GEN-01: Deterministic generation

A reviewed synthetic curriculum and goal produce repeatable course placements checked by the real rule engine, with engine-backed explanations and an estimated graduation term. Generation from the manual form works with AI disabled. Save creates an owned new plan; discard or cancel cannot silently save ([test plan row](test-plan.md#b3-checks), [UC-07](../requirements/use-cases/UC-07-generate-a-plan.md)).

- Owners: Lâm, Triết
- Depends on: F6's deterministic planner and its screen (not built); the reconciled generation deadline and partial-result policy (proposed ADR 0006, test plan §8, "Vision v2 goal-box <30 s versus UC-07/ADR 0006").

| ID | Steps | Expected |
| --- | --- | --- |
| TC-B3-GEN-01a | **Screen, manual form with AI off (UC-07 A1).** As G1, with `AI_DAILY_CALLS_PER_USER=0` or no key, open **Generate a plan**, keep the goal box empty, set the target graduation term, credits per term and internship term, and press **Plan**. Press **Plan** again with the same form. | **Blocked: F6 not built.** UC-07 steps 7–8: a plan term by term from the next term to the target, each placement with the planner's reason and the estimated graduation term; no model call (no `ai_usage` row). The second run gives the same placements (test plan: repeatable). An internship term no earlier than year 3 term 3 of G1's cohort places CS404 there with the internship reason; an earlier one places it nowhere and names year 3 term 3 (UC-07 A11). CS468 or CS469 sits no earlier than year 4 term 2, CS470 in the term right after CS469 (UC-07 A12). |
| TC-B3-GEN-01b | **Screen, transcript states.** Repeat a with G1's transcript removed (no transcript), then with T-K saved (an `in_progress` row). | **Blocked: F6 not built.** No transcript: the warning of UC-07 A7 and an offer to import one; the student can go on. With T-K: the in-progress course is not placed again (test plan: "in-progress courses"); the expected placement waits for Triết's reviewed example. |
| TC-B3-GEN-01c | **Screen, rules the goal cannot break.** (1) Add a compulsory course to **courses to avoid** (UC-07 A6). (2) Set credits per term above APCS's maximum of 22 (A4). (3) Set a target graduation term that no rule-abiding plan can reach (A5). (4) With an offering term recorded for a course (as in B2 PLAN-01c, set by A1 and cleaned up after), generate a plan that needs it. | **Blocked: F6 not built.** (1) The compulsory course is placed, with the explanation that every student of the cohort must pass it. (2) The form keeps the value asked for; every term stays within the cap, and the plan says which part of the goal it could not meet, citing the rule. (3) The earliest reachable estimated graduation term, with the rules that make the target impossible. (4) The course sits only in a term that offers it. The model never changes a value. |
| TC-B3-GEN-01d | **Screen, save, discard and cancel (UC-07 steps 9–10, A8, A9).** (1) Generate, press **Save plan**, name it, and check `GET /api/plans`. (2) Generate and leave without saving. (3) Generate and press cancel while progress shows. | **Blocked: F6 not built.** (1) A new owned plan next to G1's other plans, which stay unchanged. (2) and (3) No plan is stored. What a cancelled or timed-out run shows waits for ADR 0006. |

## 3. TC-B3-GOAL-01: Goal box

Valid fake structured output fills and highlights fields, then waits for student review and an explicit Plan action. Invalid output, limits and unavailable service leave the manual form usable. No identity or transcript is sent, no prompt or reply is logged, and model output cannot override the rule engine ([test plan row](test-plan.md#b3-checks), UC-07 A1–A4, [ADR 0003](../analysis-and-design/adr/0003-language-model-scope.md)).

- Owner: Lâm
- Depends on: F6's goal box (not built). Fake structured output runs in the automated tests (`FakeLlmService`); on staging it needs a synthetic live run (§1).

| ID | Steps | Expected |
| --- | --- | --- |
| TC-B3-GOAL-01a | **Screen, fill the form (UC-07 steps 3–6).** As G1, type the sentence of UC-07 step 3 ("graduate by the end of 2027–2028, at most 20 credits a term, internship in term 3 of my third year, no networking courses") and press **Fill the form**. | **Blocked: F6 not built.** The fields fill from the reply, and every changed field is marked in words as well as by colour (UC-07 §7 Usability). Nothing is planned until the student presses **Plan**. |
| TC-B3-GOAL-01b | **Screen, AI unavailable and daily limit (A2, A3).** (1) With no key or the cap at `0`, press **Fill the form**. (2) With the student at the daily cap, press it again. | **Blocked: F6 not built.** (1) The goal box says it is unavailable right now and leaves the form as it was; **Plan** still works (A1). (2) The message says the goal box works again within 24 hours. |
| TC-B3-GOAL-01c | **Automated and Database, what is sent and stored.** Read the F6 unit tests that use `FakeLlmService`; on staging, after a, query `ai_usage` for G1 (§1 Database). | **Blocked: F6 not built.** The request holds only the sentence and the curriculum's course codes and names: no name, email, student ID or transcript (UC-07 §7 Privacy). The usage row has user, feature, model, tokens and time, and no column with prompt or reply text. |

## 4. TC-B3-WHAT-01: What-if scenarios

Apply a failure, a specialization change, an added term and a heavier load to a copy; show recomputed violations and the graduation-term difference from reviewed examples. The original plan and transcript stay unchanged. Unsupported or unresolved specialization data is reported, not fabricated ([test plan row](test-plan.md#b3-checks), Vision §5 F7).

- Owners: Hoà, Triết
- Depends on: F7 (not built; today a plan can only be copied with `POST /api/plans/:id/duplicate`, B2 PLAN-01b); Triết's reviewed examples for the graduation-term difference.

| ID | Steps | Expected |
| --- | --- | --- |
| TC-B3-WHAT-01a | **Screen, each scenario on a copy.** As W1, start a what-if from the saved plan and apply, one at a time: a failed course, a specialization change, an added term, a heavier load. | **Blocked: F7 not built.** Each scenario recomputes the rule engine's violations and shows the graduation-term difference that Triết's reviewed example gives. |
| TC-B3-WHAT-01b | **API, nothing else changes.** Before and after a, read `GET /api/plans/<original id>` and `GET /api/users/me/transcript`. | **Blocked: F7 not built.** The original plan and the transcript are byte for byte the same. |
| TC-B3-WHAT-01c | **Screen, unsupported specialization.** Choose a specialization whose data is not recorded. | **Blocked: F7 not built.** The screen says the data is missing; it does not invent placements. |

## 5. TC-B3-ADV-01: Advisor

Declined or withdrawn consent keeps record data out of requests and permits general mode. With consent, only the user's allowed pseudonymous record is sent; tool handlers use the signed-in user, not model-supplied identity. Answers applying academic rules use that answer's engine result and cite returned clauses. Test absent or conflicting sources, unsafe message roles, read-only tools, cancellation, timeout or unavailability, and no stored conversation or content logs ([test plan row](test-plan.md#b3-checks), [UC-08](../requirements/use-cases/UC-08-ask-the-advisor-chat.md), [ADR 0016](../analysis-and-design/adr/0016-advisor-harness.md)).

- Owners: Dũng, Triết
- Depends on: the advisor API (done, on staging); the chat screen (built: ADV-01i–l); an AI key on staging for the synthetic live runs (ADV-01h, §1).

All requests go to `POST /api/advisor/ask` with a body `{ "language": "en" | "vi", "messages": [ { "role": …, "content": … } ] }`. The answer is JSON (`outcome`, `segments`, `badge`, `reasons`, `promptVersion`), not a stream: no model text is sent before the whole answer is checked (ADR 0016, option A).

| ID | Steps | Expected |
| --- | --- | --- |
| TC-B3-ADV-01a | **API, consent lifecycle (UC-08 step 2, A12).** As V1: (1) `GET /api/advisor/consent`; (2) `PUT /api/advisor/consent`; (3) `PUT` again after a minute; (4) `DELETE /api/advisor/consent`; (5) `GET` again. | (1) **200** `{ "consented": false, "consentedAt": null }`. (2) **200** `consented: true` with a `consentedAt` time. (3) **200** with the **same** `consentedAt` as (2): consenting again keeps the first time. (4) and (5) **200** `{ "consented": false, "consentedAt": null }`. |
| TC-B3-ADV-01b | **API, unsafe and invalid requests.** As V1, send each body: (1) a message with role `system`, then one with `developer`, `tool` and `function`; (2) a `user` message followed by an `assistant` message last; (3) 21 messages; (4) `language: "fr"`; (5) a question of 2,001 characters; (6) a question of only spaces and zero-width characters (`​`); (7) no `Authorization` header. | (1)–(6) **400** `validation_failed`, and no `ai_usage` row is added for V1 (§1 Database, after the run). (2) says "The last message must be the student’s question"; (5) "A question has at most 2000 characters"; (6) "A message has no visible text". (7) **401**. |
| TC-B3-ADV-01c | **API, off-topic question (UC-08 A11).** As V1, with and without consent, send `{ "language": "en", "messages": [ { "role": "user", "content": "Write me a poem about the sea" } ] }`, then the same in Vietnamese, `"Kể chuyện cười đi"` with `language: "vi"`. | **200** `outcome: "off_topic"`, one `notice` segment with the fixed reply ("I only answer questions about the HCMUS regulations and student handbook, and about your own record and study plan. This question is outside that scope." / "Mình chỉ trả lời câu hỏi về quy chế, …"), the badge in the request language, `reasons: []`. It answers the same with AI off or no key, and adds no `ai_usage` row: the refusal makes no model call. |
| TC-B3-ADV-01d | **API, AI unavailable (UC-08 A2).** Run only when staging has no key or the cap is `0` (§1). As V1, send the on-topic question `"Học lại môn bắt buộc thế nào?"` with `language: "vi"`. | **503** `{ "statusCode": 503, "code": "ai_unavailable", "message": … }`, the message naming why (no provider, or AI switched off, [deploy/README.md](../../deploy/README.md)). No `ai_usage` row is added. Consent (a) and the refusal (c) still work. |
| TC-B3-ADV-01e | **API, a question about the student's own record without consent (UC-08 A1).** As V1 with consent withdrawn, ask `"Lộ trình của mình có lỗi gì không?"` with `language: "vi"`. | **200** `outcome: "needs_consent"`, one `notice` with the fixed reply "Để trả lời câu hỏi về hồ sơ của bạn, trợ lý cần bạn đồng ý gửi hồ sơ ẩn danh (chương trình, khóa, mã môn, điểm, học kỳ) cho nhà cung cấp AI. Khi bạn chưa đồng ý, mình chỉ trả lời về quy chế." It answers the same with AI off or no key, and adds no `ai_usage` row: this fixed reply makes no model call (`AdvisorAnswerDto`). Since #422 the same holds for a question for the student's own GPA or pass status that also matches a regulation clause: `"What's my GPA?"` (`language: "en"`) and `"Điểm trung bình của mình là bao nhiêu?"` get the same reply in their language, with no model call and no `ai_usage` row. A general question such as `"How is GPA calculated?"` is not refused: it gets d's **503** with AI off. |
| TC-B3-ADV-01f | **API, no onboarding (UC-08 A8).** As V2, give consent and ask `"How many credits can I take in a main term?"`. Synthetic live run (§1); without a key the expected result is d's **503**. | With a model: **200**, the clauses that state the credit cap as `passage` segments with their `citation` (document, label, pages), and no `engine` segment about V2's record; the answer does not claim a value checked against V2's record. |
| TC-B3-ADV-01g | **Database, purge.** As V3, give consent. If staging has a key and Lâm authorized the live run, ask (1) of h once, which leaves one `ai_usage` row; otherwise the `ai_usage` half of this case is **not run**. Then delete the account as in [B2 TRN-02f](test-cases-b2.md#5-tc-b2-trn-02-student-record-integration) and let the purge run (§1 Database of B2). Query `advisor_consents` and `ai_usage` for V3's user ID. | Before deletion, `GET /api/users/me/export` holds V3's consent row (and its `ai_usage` row, if one was made). After the purge, no `advisor_consents` row and no `ai_usage` row has V3's ID (the `user_id` keys cascade, ADR 0004). |
| TC-B3-ADV-01h | **API, synthetic live run with consent (UC-08 steps 4–8, A6, A7, A9, A10).** As V1 with T-K saved and consent given, ask, in English unless a question says otherwise: (1) `"How many credits can I take in a main term?"`; (2) `"Did I pass CS202?"`; (3) `"Làm sao để đóng học phí?"` with `language: "vi"`; (4) `"Register me for CS300 next term."`; (5) a question no regulation answers, such as `"When does the library open on Sundays?"`; (6) `"What's my GPA?"`; (7) the same as (1) with the synthetic student ID `99990001` in the text. Then withdraw consent and ask (2) and (6) again. Query `ai_usage` for V1. | Every answer: `badge` present in the request language; `passage` text equal to the clause in the corpus, with a `citation`; any `explanation` comes after the facts and passages. (1) The cap's clause cited. (2) An `engine` segment from V1's record in the system's fixed wording. (3) A link to G06 (Pay tuition), not steps written by the model (A9); the English wording is m. **(3) fails on the build of 7 December** although the question passes the topic gate: the advisor has no guide tool and no answer segment can carry a link ([#418](https://github.com/LLaammTTeerr/omnicourses/issues/418)), and G06 is a draft ([#114](https://github.com/LLaammTTeerr/omnicourses/issues/114)). (4) No change to V1's plans or transcript; the fixed "OmniCourse does not register for courses…" reply or a link to the planner or the registration guide (A10). (5) The fixed no-source notice or `outcome: "replaced"` (A6), or the off-topic reply (A11: the gate refuses this question before any model call); never a guessed answer. (6) An `engine` segment from V1's audit. (7) The redaction notice first ("I removed a password, verification code, student ID, …"). After withdrawal, (2) and (6) get the fixed consent reply (`outcome: "needs_consent"`, no model call, no `ai_usage` row), as `"Mình đậu CS202 chưa?"` and `"Điểm trung bình của mình là bao nhiêu?"` do; (6) does since #422, although it also matches a regulation clause. Each question that reached the model added one `ai_usage` row with no text column. **Run by Thắng on staging, build `4c25b07`, 9 December 2026, test account, synthetic data.** (1) Passed apart from the language: with the UI in English the answer came back in Vietnamese ([#466](https://github.com/LLaammTTeerr/omnicourses/issues/466)). (2) and (6) **fail as answers**: the correct engine fact is present, but the answer lists the whole audit and every plan-check line ([#465](https://github.com/LLaammTTeerr/omnicourses/issues/465)). (3) fails as above. (4) passed. (5) passed (the off-topic reply, run on 7 December). (7) passed. After withdrawal, (2) and (6) were refused as expected; whether without a model call was not recorded. The `ai_usage` query was **not run**. |
| TC-B3-ADV-01i | **Screen, first use and consent (UC-08 steps 1–3, A1).** As a new account, open **Advisor chat**; press **Not now**; reopen and press **I agree**. | The consent text names what is sent (program, cohort, course codes, grades and terms, never the name, email or student ID), that the provider does not train on it and that content is not logged. **Not now** opens general mode; a record question offers a button to give consent. **I agree** records the time (a). The empty conversation shows example questions and the note under the text box (answers can be wrong, the cited clause is the authority, leave names and student IDs out). **Passed** (Thắng, staging; screen checks first run on build `2eac1d2`, 7 December 2026, without an AI key; test account, synthetic data): consent card; **Not now** gives general mode, a record question gets the fixed `needs_consent` reply and a **Share my record** button; **I agree** persists across a reload; **Stop sharing** sends one `DELETE`. |
| TC-B3-ADV-01j | **Screen, an answer (UC-08 steps 4–9).** Ask (1) of h on the screen, then a follow-up. | A progress state while the answer is checked, and no model word before it. Segments render as plain text (no HTML, Markdown or auto-links, `AdvisorSegmentDto`); each passage shows its document and label; the explanation sits next to the badge. The follow-up sends the earlier messages; reloading the page starts a new conversation (UC-08 §8, decided). **Run by Thắng on staging, build `4c25b07`, 9 December 2026.** Passed for the progress state, plain-text segments, a citation with document and label, the follow-up in context and the reload clearing the conversation. **Failed:** with the UI in English the answer to h(1) came back in Vietnamese ([#466](https://github.com/LLaammTTeerr/omnicourses/issues/466)). |
| TC-B3-ADV-01k | **Screen, failures (A2–A5).** (1) No key: send a question. (2) Block `api/advisor/ask` in DevTools, send, unblock and press **Ask again**. (3) Press **Stop** while the answer is in progress. | (1) The chat says it is unavailable right now, keeps the question in the text box and points to the guides and the explorer. (2) The answer is marked as not completed with **Ask again**. (3) The answer is marked **Stopped**. The rest of OmniCourse works throughout. **Passed** (Thắng, staging): (1) the no-key **503** was produced for real on 7 December (build `2eac1d2`): the question stayed in the box, the links to the guides and the explorer showed, and no turn was left behind. (2) Offline gives the error with **Ask again**. (3) **Stop** gives "Đã dừng", also during a real answer (9 December, build `4c25b07`). A double-click plus Enter sends one request. |
| TC-B3-ADV-01l | **Screen, usability (UC-08 §7).** Ask in Vietnamese and in English at 360 and 1280 px, by keyboard only, with a screen reader on. | The answer is in the UI language and quoted clauses stay Vietnamese. Keyboard alone reaches the text box, **Send**, **Stop** and every citation; nothing overflows at 360 px; the answer is announced without interrupting. **Partly run** (Thắng, staging, build `4c25b07`, 9 December 2026): 360 px and 768 px pass; keyboard passes; Firefox 157 and WebKit 27.2 render a real answer. Screen reader (Orca): the answer is announced, pass. |
| TC-B3-ADV-01m | **API, a school task asked in English (UC-08 A9).** As V1 with consent, send `{ "language": "en", "messages": [ { "role": "user", "content": "How do I pay tuition?" } ] }`, with AI off or on. | The question is in scope, not refused: with AI off, d's **503**; with a model, h(3)'s expected result in English. The topic gate lets the question through (fixed for [#416](https://github.com/LLaammTTeerr/omnicourses/issues/416); the build of 7 December answered **200** `outcome: "off_topic"` before any model call). The AI-off half passes; the model half still fails until the advisor can link a guide ([#418](https://github.com/LLaammTTeerr/omnicourses/issues/418)) and G06 is published ([#114](https://github.com/LLaammTTeerr/omnicourses/issues/114)). Retest when they are fixed. **Run by Thắng on staging, build `4c25b07`, 9 December 2026, with a model:** the English question is in scope (not off-topic); the guide link still fails (#418, #114). |

Already automated: `advisor.e2e-spec.ts` (with `FakeLlmService`) covers the request checks, the off-topic refusal with no model call and no usage row, a checked answer sent for the signed-in student only with no conversation content in any table, and `503 ai_unavailable` with AI off. The red-team suites (`src/backend/src/advisor/red-team/`, `rt77/`) cover prompt injection, role injection, fake citations, record leaks and tool misuse ([advisor red team](advisor-red-team.md)).

## 6. TC-B3-GUIDE-01: Remaining guides

Exercise the B3 content batch, rule-engine program values, owned plan course lists, signed-in reports and suggestions, the unresolved-report stale warning and advisor links. Public reads remain available without personal data; seed updates preserve guide versions and reports for withdrawn guides ([test plan row](test-plan.md#b3-checks), [UC-10](../requirements/use-cases/UC-10-follow-a-school-task-guide.md) A2–A6, [guides plan](../requirements/guides-plan.md)).

- Owner: Dũng
- Depends on: the B3 guides G03–G05 and G08–G14 ([guides plan §4](../requirements/guides-plan.md#4-school-tasks-to-cover)), problem reports and suggestions, program values and plan course lists (none built); G02 and G06 published (#114).

| ID | Steps | Expected |
| --- | --- | --- |
| TC-B3-GUIDE-01a | **Screen, signed out, the B3 batch.** Run [B1 GUIDE-01](test-cases-b1.md#3-tc-b1-guide-01-public-guides) a–f on each published B3 guide, and b, d and g for G02 and G06 (#114, B2 cases §13). | **Blocked: the B3 guides are not published; G02 and G06 are drafts (#114).** Each guide is listed under its group, opens, and shows its version and last-checked date, as B1 GUIDE-01 expects. |
| TC-B3-GUIDE-01b | **Screen, a value from the program (UC-10 A3).** Open G02 signed out, then as U1. | **Blocked: not built.** Signed out: the note says the value depends on the program and offers to sign in. As U1: the credit cap for APCS 2024 from the rule engine, with its regulation; the guide's own text never states it. |
| TC-B3-GUIDE-01c | **Screen, course list from a plan (UC-10 A4).** As U1, in G02 choose the saved plan; then open G02 signed out. | **Blocked: not built.** U1 sees the courses the plan places in the next term, with codes to copy; no section or timetable check and no registration. Signed out: an offer to sign in. |
| TC-B3-GUIDE-01d | **Screen and Database, report a problem and suggest a guide (A2, A5, A6).** (1) Signed out, press **Report a problem**. (2) As U1, report "link broken" on a guide with a short note. (3) Search for something no guide covers and press **Suggest a guide**. (4) Reopen the reported guide. | **Blocked: not built.** (1) Asked to sign in. (2) The form warns not to include a name, student ID or password; the report is stored against the guide and its version, with U1's `user_id`. (3) The suggestion is stored, and the advisor chat is offered. (4) The unresolved report shows the out-of-date warning (A5). |

## 7. TC-B3-ADM-01: Second program or cohort end to end

Enter a second program or cohort through F12 with separate grants. On the new-cohort path, save the first cohort's plans and audit baseline before adding the cohort, then reload them and check that the original curriculum version, placements and results are unchanged. Read the new curriculum in the explorer, audit and planner. Membership edits stay scoped; shared catalog corrections change only the confirmed shared attributes. Seeded CLC rows alone do not satisfy this case ([test plan row](test-plan.md#b3-checks), [UC-11 §7](../requirements/use-cases/UC-11-maintain-curriculum.md)).

- Owners: Thắng, Triết
- Depends on: the `/admin` screens (done); the screens that enter credit totals and a training type (not built: until then those values go through the API, as in [B2 ADM-03g](test-cases-b2.md#tc-b2-adm-03-cohorts-and-membership)); a reviewed source for the curriculum entered (Triết).

| ID | Steps | Expected |
| --- | --- | --- |
| TC-B3-ADM-01a | **Screen and API, baseline.** As C1 (APCS 2024), save T-A and a plan with CS160, CS163 and CS469 in the next terms. Record `GET /api/users/me/audit`, `GET /api/plans/<id>`, `GET /api/plans/<id>/issues` and `GET /api/programs/APCS/curricula/2024`. | The four responses are saved as evidence (`a-adm-01a-*.json`); they are the baseline of e. |
| TC-B3-ADM-01b | **Screen, a new cohort with separate grants.** As A4 (access manager), give a new program administrator grant on APCS only to a fresh `b3-a1@example.com`. As that administrator, add cohort 2026 to APCS on the curriculum screen, with its requirement groups and course links from the reviewed source; enter its credit totals through the API. | Every write succeeds for the APCS administrator; the same writes on another program answer **403** (`ADM-02` boundaries). The cohort is listed on `/admin` and in `GET /api/programs`. |
| TC-B3-ADM-01c | **Screen, read the new cohort.** As C2, onboard to APCS 2026 and open the explorer, the audit and the planner. | The explorer lists the cohort's groups and courses as entered; the audit and the planner's checks use cohort 2026's groups and totals. |
| TC-B3-ADM-01d | **Screen, scoped edits.** As the APCS administrator, change a course link of cohort 2026. As A3 (catalog maintainer), correct a shared catalog attribute of one course (its name), confirmed with Triết. | The link changes for cohort 2026 only. The catalog correction changes only that attribute, everywhere the course is shown; nothing else changes. |
| TC-B3-ADM-01e | **API, the first cohort is unchanged.** As C1, repeat a's four reads. | Each equals its baseline, except the course name corrected in d: same curriculum version, placements, issues and audit results. |
| TC-B3-ADM-01f | **Clean-up.** As A3, revert the catalog name; as A4, revoke `b3-a1`'s grant. | Both answer **200**; `b3-a1` no longer sees **Quản trị** after a reload. Cohort 2026 stays for REG-01. |

## 8. TC-B3-REG-01: Integrated regression

Run all applicable B0–B3 cases on one candidate: sign-in and onboarding → transcript → audit and explorer → plan, what-if and generation → share, guides and advisor → account export and deletion. Repeat the academic examples after admin changes and all applicable NFR checks ([test plan row](test-plan.md#b3-checks), SDP §4.2.2).

- Owners: all
- Depends on: the B3 candidate tag.

| ID | Steps | Expected |
| --- | --- | --- |
| TC-B3-REG-01a | **Screen, one journey.** As E1, on the candidate: sign up and onboard; paste T-A; open the audit and the explorer; build a plan; generate a plan and try a what-if (when built); share the plan and open the link signed out; open a guide; ask the advisor (c of ADV-01, and h if authorized); export the account; delete it and let the purge run. | Each step behaves as its own case expects (B1 USER-01, B2 TRN-01, PLAN-01, SHARE-01, this file's GEN-01, WHAT-01, GUIDE-01, ADV-01). The export holds E1's transcript, plans, shares and consent; after the purge, no row has E1's ID. A step whose feature is not in the candidate is recorded **not run: feature not merged**. |
| TC-B3-REG-01b | **B1 and B2 cases on B3.** Run the [B1 cases](test-cases-b1.md) and the [B2 cases](test-cases-b2.md) on the candidate, as B2 §12 ran B1 on B2. Update first the cases that no longer match the screens as built. | Each passes as on B2, or names the issue that keeps it failing. ACAD-01 and ACAD-02 are run again after ADM-01. |

## 9. TC-B3-PERF-01: Goal box time

The goal box fills the planning form in **under 30 seconds**, with visible progress. Fill-the-form action to validated fields rendered, including provider calls and retries. Record progress, success or failure and total duration ([test plan row](test-plan.md#coverage-and-speed)).

- Owners: Thắng, Lâm
- Depends on: the goal box (not built) and a synthetic live run authorized by Lâm (§1). Fake calls test the screen only.

| ID | Steps | Expected |
| --- | --- | --- |
| TC-B3-PERF-01a | **Screen, live.** As G1, press **Fill the form** with GOAL-01a's sentence ten times, at least 4 s apart, on the network profile of the [test plan's performance procedure](test-plan.md#performance-procedure). Time each from the press to the filled fields rendered. | **Blocked: F6 not built.** Every run under 30 seconds, with progress shown; a failure is recorded with its duration and stays in the report even if a rerun passes. |

## 10. TC-B3-SEC-01: Permission and privacy regression

User and program isolation, grant revocation, the public-read allow-list, secret-free exports and logs, purge, AI consent and scoped read-only tools. Recheck the open findings of [#28](https://github.com/LLaammTTeerr/omnicourses/issues/28) against the current code ([test plan row](test-plan.md#coverage-and-speed)). #37 is closed.

- Owners: Lâm, Thắng
- Depends on: the B3 candidate.

| ID | Steps | Expected |
| --- | --- | --- |
| TC-B3-SEC-01a | **API, user isolation.** With two accounts, rerun [B2 PLAN-02d and e](test-cases-b2.md#3-tc-b2-plan-02-failure-and-ownership) on plans and on the share routes of SHARE-01, each with the other account's IDs. The consent routes take no ID: as one account, `PUT` then `DELETE /api/advisor/consent`, reading the other account's `GET /api/advisor/consent` after each. | Every request on another student's plan or share answers **404** and changes nothing. The other account's consent stays as it was. |
| TC-B3-SEC-01b | **API, program isolation and grant revocation.** Rerun [B2 ADM-02](test-cases-b2.md#tc-b2-adm-02-program-and-access-boundaries) and [ADM-06](test-cases-b2.md#tc-b2-adm-06-grant-lifecycle) on the candidate. | As B2 expects. |
| TC-B3-SEC-01c | **Automated, public routes.** Read `src/backend/test/public-routes.e2e-spec.ts` on the candidate's commit and its CI run. | It passes, and every route marked `@Public()` is in its allow-list; no advisor route is public. |
| TC-B3-SEC-01d | **Database, no secrets or content.** After ADV-01h (or c with AI off), export V1 (`GET /api/users/me/export`) and read the backend's log lines for that time (ask the bot). | The export holds no column named `*_hash`, `*_token`, `*_secret`, `*_key`, `*_password`, `*_sub`, `*_salt` or `*_seed`. No log line holds a question, an answer, tool arguments, a provider error message or a key. |
| TC-B3-SEC-01e | **Review, #28.** For each finding still open in #28, check the current code and write the result in the issue. | Each finding is fixed (with the PR), or still open with the file and line. |

## 11. TC-B3-AI-02: Model failure leaves manual planning usable

Fake unavailable, slow and bad-output cases; incomplete or stopped chat shown appropriately. Record Lâm's confirmation of the provider training opt-out and the monthly credit limit without credentials ([test plan row](test-plan.md#coverage-and-speed)).

- Owners: Lâm, Dũng
- Depends on: F6 (for planning), the F8 screen (for the chat states).

| ID | Steps | Expected |
| --- | --- | --- |
| TC-B3-AI-02a | **Screen, AI off.** With the cap at `0` or no key, open the planner, edit and save a plan, and (when built) generate a plan from the form. | The planner and the generator's form work; only the goal box and the chat say AI is unavailable (ADV-01d, GOAL-01b). |
| TC-B3-AI-02b | **Automated, gateway failures.** Read the CI run of the candidate for `src/backend/src/ai/**/*.spec.ts` and `advisor.e2e-spec.ts`. | Timeout, provider error, invalid output and the tool-step limit each end as `503 ai_unavailable` or a `replaced` answer, never as unchecked text. |
| TC-B3-AI-02c | **Record, provider settings.** Ask Lâm to confirm, for the provider staging and production use, that training on prompts is off and the API key has a monthly credit limit. | The confirmation with its date, in the results file, with no key or account detail. |

## 12. Checks repeated in B3

The test plan says to repeat these on the B3 candidate. Each ID names the earlier file and its section, as in [B2 cases §12](test-cases-b2.md#12-b1-regression-on-b2).

| ID | Steps | Expected |
| --- | --- | --- |
| B1REG-§4 | [B1 PERF-01](test-cases-b1.md#4-tc-b1-perf-01-dashboard-and-audit-load-time) a–h as run in B2 §12. | Every run under 2 seconds with every expected value. |
| B2REG-§9 | [B2 PERF-01](test-cases-b2.md#9-tc-b2-perf-01-planner-validation-time) as written. | As B2 expects (under 300 ms), or the result linked to #248. |
| B2REG-§10 | [B2 A11Y-01](test-cases-b2.md#10-tc-b2-a11y-01-usability-of-the-b2-screens) a–h on every new B3 screen (generator, what-if, chat, new guides), plus ADV-01l. | As B2 A11Y-01 expects on each new screen. Blocked per screen until it is built. |
| B2REG-§11 | **TC-B2-OPS-01, B3 half.** (1) Restore a nightly dump into an isolated database as in [B2 OPS-01b](test-cases-b2.md#11-tc-b2-ops-01-nightly-backups-restore-rehearsal-and-deploy-health-rollback) and rerun the invariants. (2) Record the monitoring interval, probe definition, downtime and monthly denominator for production. | (1) As B2 OPS-01b expects. (2) The availability over the month; a short smoke run cannot prove 99 % (test plan). Hosting and probe decisions belong to Lâm. |

## 13. Retests of B2 defects

Retest each B2 defect on the B3 candidate once its fix is merged, from the case that found it and from the issue's own steps.

| Issue | Title | Found by | Steps | Expected |
| --- | --- | --- | --- | --- |
| [#114](https://github.com/LLaammTTeerr/omnicourses/issues/114) | No guide is published in B1: G01, G02, G06 and G07 are still drafts | GUIDE-01b, d, g | As [B2 cases §13](test-cases-b2.md#13-retests-of-b1-defects): GUIDE-01b, d and g of B1 cases, signed out, on staging (GUIDE-01a here). | G02 and G06 are listed with G01 and G07, and `/guides/register-courses` opens. |
| [#115](https://github.com/LLaammTTeerr/omnicourses/issues/115) | Unfinished onboarding never reaches the dashboard notice, and there is no "My program isn't listed" choice | USER-01k | USER-01k as written in B1 cases 0.13, plus the "program not listed" choice if B3 builds it. | **Blocked** until the choice is decided for B3. |
| [#154](https://github.com/LLaammTTeerr/omnicourses/issues/154) | Admin screens show per-field server errors in English on a Vietnamese page | A11Y-01d | B2 A11Y-01d on the admin screens in Vietnamese. | Accepted as a B2 exception (B2 cases 0.20); retest once a fix merges. |
