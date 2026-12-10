# @omnicourse/frontend

## 0.13.0

### Minor Changes

- [#494](https://github.com/LLaammTTeerr/omnicourses/pull/494) [`581e498`](https://github.com/LLaammTTeerr/omnicourses/commit/581e49822e51f6525d378058513e3b18590d12cf) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The advisor can link a published OmniCourse guide when a student asks how to do a school task. The model finds guides with a read-only `find_guide` tool and picks one by id; the server shows the guide's own title and the screen links its page, so no link text comes from the model. When no checked guide covers the task yet, the answer says so.

- [#514](https://github.com/LLaammTTeerr/omnicourses/pull/514) [`aca27e5`](https://github.com/LLaammTTeerr/omnicourses/commit/aca27e5a0c398ed2779576d0be6ea9f1cd581ae0) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - At the program question of onboarding, a student whose program is not offered can choose "My program isn't listed". The app says only the listed programs are supported in this release, saves nothing, and offers Guides, Settings and sign out; the student can still pick a listed program afterwards.

### Patch Changes

- [#500](https://github.com/LLaammTTeerr/omnicourses/pull/500) [`424dcea`](https://github.com/LLaammTTeerr/omnicourses/commit/424dcea1b789a6ef76776f9159451564111da5b5) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A guide the advisor links shows the Guides page's "May be out of date" chip when its last check on the portal is more than six months old, and the "no checked guide yet" notice no longer appears beside an off-topic, cannot-act or no-disclosure refusal.

- [#512](https://github.com/LLaammTTeerr/omnicourses/pull/512) [`46732fe`](https://github.com/LLaammTTeerr/omnicourses/commit/46732fea12cf9d3e1a055e3ba863d987853d716e) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The audit words the petition route of a term load violation in the student's language. The Vietnamese page showed the engine's English sentence.

- [#503](https://github.com/LLaammTTeerr/omnicourses/pull/503) [`3ee78d7`](https://github.com/LLaammTTeerr/omnicourses/commit/3ee78d7574be5f92eb65fb3e95b83c374b2e7b7f) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A term below the credit minimum now warns that registering below the minimum needs written approval from the school, in the engine, the planner and the advisor, instead of saying a petition allows it. A load above the maximum keeps the petition note.

- [#486](https://github.com/LLaammTTeerr/omnicourses/pull/486) [`d40930b`](https://github.com/LLaammTTeerr/omnicourses/commit/d40930bf7d4a43d11807f4d24f70208c12cd993a) Thanks [@rakun68](https://github.com/rakun68)! - Clarify course timing, registration credit requirements, and internship messages in Vietnamese and English.

- [#506](https://github.com/LLaammTTeerr/omnicourses/pull/506) [`1198589`](https://github.com/LLaammTTeerr/omnicourses/commit/1198589806ea2c7a8a0f6e0631a81330c2ee60f3) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The curriculum explorer lists each group's courses in the order of UC-04: in progress, available, locked, then passed. A failed course goes by its readiness.

- [#502](https://github.com/LLaammTTeerr/omnicourses/pull/502) [`9b0ae5f`](https://github.com/LLaammTTeerr/omnicourses/commit/9b0ae5fbfc3e2ad7c920ca6fd4c915ff4ca46487) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The refusal note of a CSV import marks as English only the row errors that kept the server's sentence, and the closing-quote message reads "ký tự".

- [#501](https://github.com/LLaammTTeerr/omnicourses/pull/501) [`ff3f019`](https://github.com/LLaammTTeerr/omnicourses/commit/ff3f01924d0086b8e81acc1b9509b3f12cca456a) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Each CSV import row error carries a stable `rule` and its `values` beside the English `message`, and the import screen words every row error in the page's language. A column that breaks two rules is now two row errors, one sentence each.

- [#507](https://github.com/LLaammTTeerr/omnicourses/pull/507) [`b2a352c`](https://github.com/LLaammTTeerr/omnicourses/commit/b2a352cbe1ed609e2092493253260084c186b265) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - In the planner's issues panel, a violation count of 0 no longer keeps the "checking" chip's status role, so a screen reader does not announce it as a status.

- [#508](https://github.com/LLaammTTeerr/omnicourses/pull/508) [`276ae3b`](https://github.com/LLaammTTeerr/omnicourses/commit/276ae3beea9188a82013a2129fc4c69d2b0109ed) Thanks [@rakun68](https://github.com/rakun68)! - Clarify two Vietnamese CSV import errors for column counts and duplicate course links.

## 0.12.0

### Minor Changes

- [#469](https://github.com/LLaammTTeerr/omnicourses/pull/469) [`d995c83`](https://github.com/LLaammTTeerr/omnicourses/commit/d995c83910ba343caa1b5ae2afc149b0b6dc74d1) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Course administration can now edit the registration rules and the graduation options of a cohort ([#452](https://github.com/LLaammTTeerr/omnicourses/issues/452), ADR 0022). A program administrator sets or clears a course's earliest term of study, its accumulated-credit minimum and its internship mark, and replaces a group's options (one option per line, each a set of courses the group links). A second internship in a cohort is refused and names the course already marked. The curriculum read API now answers each course's `registrationRule` and each group's `options`. Nothing decides a rule: the screen stores what a person enters.

- [#419](https://github.com/LLaammTTeerr/omnicourses/pull/419) [`4c25b07`](https://github.com/LLaammTTeerr/omnicourses/commit/4c25b079e96e9f20754b4d800a4d39961f147fce) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - Students can ask the advisor chat about the regulations, their curriculum and their own record. It asks for consent before the record is used, shows each answer by source with its citations and the AI badge, and keeps the question with links to the guides and the curriculum explorer when AI is unavailable.

- [#454](https://github.com/LLaammTTeerr/omnicourses/pull/454) [`1012e49`](https://github.com/LLaammTTeerr/omnicourses/commit/1012e49de7aaa799832fd6904d79607279c5ea3e) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The plan check and the plan generator follow the APCS registration rules ([#449](https://github.com/LLaammTTeerr/omnicourses/issues/449)). A course placed before its earliest term in the cohort's calendar is the violation `before_earliest_term` (CS404 from year 3 term 3, CS468 and CS469 from year 4 term 2, for APCS 2024 and 2025), and CS470 outside the term right after CS469 is the violation `not_directly_after`; each issue names the `requiredTerm`, and the second its `afterCourseCode`. The generator places these courses only where they are allowed. The degree audit lists the curriculum's registration rules (`registration`). A shared plan shows the earliest-term check and withholds the other, which may read the transcript. The planner screen words both issues in Vietnamese and English. Course administration reads and edits the course a course is registered right after (`directlyAfter` in the registration rule), so editing CS470's rule keeps its CS469.

- [#480](https://github.com/LLaammTTeerr/omnicourses/pull/480) [`93ae134`](https://github.com/LLaammTTeerr/omnicourses/commit/93ae134053fa23acc6a6a2d3709ddc94ba94bde1) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The cohorts students can pick are now data: a program administrator ticks "Offered to students" on a cohort in curriculum administration, and onboarding, the study settings, the explorer and new plans accept it without a release. APCS 2024 and 2025 stay offered. A plan whose cohort is no longer offered can still be copied.

- [#448](https://github.com/LLaammTTeerr/omnicourses/pull/448) [`9ecf6a3`](https://github.com/LLaammTTeerr/omnicourses/commit/9ecf6a3841b0eff6b522de75e66c04d7a6e5d708) Thanks [@rakun68](https://github.com/rakun68)! - Let APCS students generate a plan from their goals, review the reasons and rule checks, and save it to edit in the planner.

### Patch Changes

- [#398](https://github.com/LLaammTTeerr/omnicourses/pull/398) [`70f02b8`](https://github.com/LLaammTTeerr/omnicourses/commit/70f02b8ef224558b95ff5997ce0b986da34478f5) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The account-lock message now says the account is locked for up to 15 minutes, since less time may be left. A right password now resets the wrong-password count even when restoring an account waiting for deletion fails.

- [#392](https://github.com/LLaammTTeerr/omnicourses/pull/392) [`4594614`](https://github.com/LLaammTTeerr/omnicourses/commit/4594614e51d1ae6461357e0e267cd1c16d26ee2e) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Ten wrong passwords for one account within 15 minutes, from any network, now lock the account for 15 minutes. The count covers both signing in and confirming an account deletion, and a right password resets it. The sign-in page and the delete dialog say how long the lock lasts.

- [#473](https://github.com/LLaammTTeerr/omnicourses/pull/473) [`1ce29dd`](https://github.com/LLaammTTeerr/omnicourses/commit/1ce29dd6ba4df8ee31eae3a545a65531a6304a7a) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Follow-ups of [#452](https://github.com/LLaammTTeerr/omnicourses/issues/452) in course administration: an option of a requirement group lists at most 50 courses (`400 arrayMaxSize` on that option), ADR 0022 records that a registration rule saved with nothing in it clears the rule, an e2e step covers that case on a real database, and the registration rule and group options dialogs carry shorter helper text.

- [#468](https://github.com/LLaammTTeerr/omnicourses/pull/468) [`b3d0a08`](https://github.com/LLaammTTeerr/omnicourses/commit/b3d0a08f0f14463ff26d1b7e9c31e6aed5f6a4bc) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The advisor chat screen tells the daily AI limit from other failures by the 503's `reason: "daily_limit"`, not by the wording of its message.

- [#451](https://github.com/LLaammTTeerr/omnicourses/pull/451) [`1082640`](https://github.com/LLaammTTeerr/omnicourses/commit/10826409091223c12b1ae77beb3d627a90e85aba) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The degree audit reads the APCS graduation options ([#449](https://github.com/LLaammTTeerr/omnicourses/issues/449)): "Kiến thức tốt nghiệp" is met only when an option is fully passed (CS468, or CS469 and CS470), and each group lists its options with `passed` and `started`. A passed CS469 earns no credit and no grade until CS470 is passed: while CS470 is in progress it counts as in progress, otherwise nowhere. Once CS470 is passed, CS469's grade and credits appear in CS469's own term summary. When both options are passed, all their credits count. The plan generator picks an option as a whole, so a goal that avoids the thesis gets the capstone, and it completes a started capstone with CS470.

- [#472](https://github.com/LLaammTTeerr/omnicourses/pull/472) [`0d0a663`](https://github.com/LLaammTTeerr/omnicourses/commit/0d0a663023cf7f182a0144cbe9c02d9f6a9b5dcd) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The plan generator places the curriculum's internship course (CS404 for APCS 2024 and 2025) in the internship term of the goal ([#449](https://github.com/LLaammTTeerr/omnicourses/issues/449)), with the placement reason `internship`. A term that is too early is left out as `internship_before_earliest_term` with the earliest term; a past term, one not planned or one that does not offer the course, as `internship_term_not_allowed`; a curriculum with no internship course, as `internship_not_recorded`. An internship term of "none" keeps the course out of the electives the planner picks. The left-out code `internship_rule_not_decided` is removed. The generator screen words the new reasons in Vietnamese and English.

- [#471](https://github.com/LLaammTTeerr/omnicourses/pull/471) [`8b58a47`](https://github.com/LLaammTTeerr/omnicourses/commit/8b58a47918da766083addfdcfc0b037a14db6104) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The plan check and the plan generator apply the 140 accumulated credits needed to register CS468, CS469 or CS470 ([#449](https://github.com/LLaammTTeerr/omnicourses/issues/449)), from term 1 of 2026–2027 for every cohort. A course is registered in the term before the one it is placed in, and only the courses finished by then count: passed courses of the curriculum that count toward the total, so not physical or defence education, not courses outside the curriculum, and not CS469 before CS470 is passed. Below the minimum is the violation `registration_credits_below_minimum`, with `credits` and `limit`; a shared plan withholds it. The generator waits with such a course until the plan reaches the minimum. The degree audit gives each registration rule's `creditMinimum`, `creditMinimumFrom`, `credits` and `creditStatus`. The planner screen words the new issue in Vietnamese and English.

- [#450](https://github.com/LLaammTTeerr/omnicourses/pull/450) [`9cb9253`](https://github.com/LLaammTTeerr/omnicourses/commit/9cb92533d11712d1ef3fcaa7eaa0fbb9caca4e52) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The APCS 2024 and 2025 curricula now record the graduation options (thesis CS468, or capstone CS469 + CS470) and the registration rules Thắng gave on 8 December 2026: the earliest term of the internship CS404 (year 3 term 3) and of the thesis CS468 and capstone CS469 (year 4 term 2), and the 140 accumulated credits for registering CS468, CS469 or CS470 from 2026–2027. Nothing checks them yet. Course administration refuses to delete or unlink a course these rules name, and says which rule names it.

- [#453](https://github.com/LLaammTTeerr/omnicourses/pull/453) [`35b78c9`](https://github.com/LLaammTTeerr/omnicourses/commit/35b78c9281d3e9e682ed2fcd9cde0db1298f1aa2) Thanks [@rakun68](https://github.com/rakun68)! - Prevent duplicate generated plans, retry with the current goal, and make plan generator errors and cleared graduation targets easier to act on.

- [#493](https://github.com/LLaammTTeerr/omnicourses/pull/493) [`58fd1a5`](https://github.com/LLaammTTeerr/omnicourses/commit/58fd1a5533bab570c0c40ce822618708fcdc77e9) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The dashboard calls term 3 "Hè" / "Summer" only for a program whose term 3 is a summer term (standard training), as the credit caps do. For APCS and other three-main-term programs it reads "HK3" / "T3".

- [#484](https://github.com/LLaammTTeerr/omnicourses/pull/484) [`99c4450`](https://github.com/LLaammTTeerr/omnicourses/commit/99c4450dca5cb3591be7971706a4c9ca26ba6788) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The current term now starts at each term's dated week 1 from the CTDA academic-year plans (term 3 in May, not June). A year without a plan is estimated from the latest earlier year that has one (same day and month, moved to the nearest Monday), and a test fails 30 days before such a year's estimated week 1. The plan check, the goal-term window and the screens all use it.

- [#407](https://github.com/LLaammTTeerr/omnicourses/pull/407) [`05a6916`](https://github.com/LLaammTTeerr/omnicourses/commit/05a69161067873df27ee5d88a2eaee4d82135009) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Closing a course in the curriculum explorer now puts the keyboard focus back on its tile in Safari, as it already did in other browsers.

- [#405](https://github.com/LLaammTTeerr/omnicourses/pull/405) [`b151f34`](https://github.com/LLaammTTeerr/omnicourses/commit/b151f34ba0bc41e1546f83c4cd27846e0eb326f1) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Leaving a page while a screen is still loading now opens the page the student asked for in Firefox and Safari, instead of reloading the old one. The reload after a deploy still works.

- [#483](https://github.com/LLaammTTeerr/omnicourses/pull/483) [`c0f8536`](https://github.com/LLaammTTeerr/omnicourses/commit/c0f853664cc303a6e3a3f53a85a8c0196a2a3397) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Onboarding answers: the program code has a length limit and no error message repeats it; a refusal names a cohort that is not offered and a goal term outside the window together; when no program has an offered cohort, the API and the onboarding page say so instead of an empty list. Study settings shows a saved program or cohort that is no longer offered as the current, unselectable choice, and gives the saved cohort back when the student returns to the saved program.

- [#457](https://github.com/LLaammTTeerr/omnicourses/pull/457) [`2fbb310`](https://github.com/LLaammTTeerr/omnicourses/commit/2fbb3106dddd4c00b696a5d6715673775e3cca22) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A drop in the planner draws its result at once from the drag preview's report, which the server already computed for that board, instead of waiting for the save to answer. The save's check replaces it when it arrives ([#248](https://github.com/LLaammTTeerr/omnicourses/issues/248)).

- [#459](https://github.com/LLaammTTeerr/omnicourses/pull/459) [`4402a38`](https://github.com/LLaammTTeerr/omnicourses/commit/4402a38ac7ef05629f5570340cf3f185acf8e5db) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - When a save ends because the session ended (401), the planner's issues panel goes back to the last report for the saved board, instead of keeping the report a drop's preview drew for a board that was never saved.

- [#490](https://github.com/LLaammTTeerr/omnicourses/pull/490) [`2dfa69a`](https://github.com/LLaammTTeerr/omnicourses/commit/2dfa69a94c17f1ca0cf792d8b22b38f8178c7607) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The planner and the shared plan label each term by its week 1 from the dated term starts ("Week 1: 18 May 2026", "about" for an estimated year), not by fixed months that put term 3 in June to August.

- [#415](https://github.com/LLaammTTeerr/omnicourses/pull/415) [`05f4356`](https://github.com/LLaammTTeerr/omnicourses/commit/05f4356b8b547d6e74646910034c0b51191ae969) Thanks [@rakun68](https://github.com/rakun68)! - Adding a course to a plan no longer logs an error in the browser console.

- [#485](https://github.com/LLaammTTeerr/omnicourses/pull/485) [`c2567d9`](https://github.com/LLaammTTeerr/omnicourses/commit/c2567d9879c29ab6760e54c0ba8425aa3f5123df) Thanks [@rakun68](https://github.com/rakun68)! - Highlight only the current plan destination in the sidebar and phone navigation.

## 0.11.1

### Patch Changes

- [#364](https://github.com/LLaammTTeerr/omnicourses/pull/364) [`b3a35f9`](https://github.com/LLaammTTeerr/omnicourses/commit/b3a35f9f553c80d3442666141ae6ec3979f50dfc) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Revoking a session that has already ended now says it is revoked and refreshes the list, instead of showing an error.

- [#363](https://github.com/LLaammTTeerr/omnicourses/pull/363) [`046e9b8`](https://github.com/LLaammTTeerr/omnicourses/commit/046e9b81c719620db13d5d7238d2296eb5928520) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The transcript rows lock while a save is in flight so no edit is lost, and reloading or closing the tab with unsaved rows now asks first.

## 0.11.0

### Minor Changes

- [#350](https://github.com/LLaammTTeerr/omnicourses/pull/350) [`ff94910`](https://github.com/LLaammTTeerr/omnicourses/commit/ff9491023a51d21451597c4a6b973670728d86b3) Thanks [@rakun68](https://github.com/rakun68)! - CSV import templates now include example rows and prompt you to remove them before previewing an import.

### Patch Changes

- [#351](https://github.com/LLaammTTeerr/omnicourses/pull/351) [`10ce043`](https://github.com/LLaammTTeerr/omnicourses/commit/10ce04303a7d620c0abac2faa86ec6e66197d0ee) Thanks [@rakun68](https://github.com/rakun68)! - On phones, navigation labels line up even when one wraps onto a second line.

- [#348](https://github.com/LLaammTTeerr/omnicourses/pull/348) [`a11efa1`](https://github.com/LLaammTTeerr/omnicourses/commit/a11efa15b0ccb14878418fad722cc24b531b9f29) Thanks [@rakun68](https://github.com/rakun68)! - The degree audit now explains when a term has fewer counted passed credits than its passing attempts add up to.

- [#352](https://github.com/LLaammTTeerr/omnicourses/pull/352) [`0085306`](https://github.com/LLaammTTeerr/omnicourses/commit/0085306639c7e0de941518cc1c14206171f26dd4) Thanks [@rakun68](https://github.com/rakun68)! - On phones, admin section links fill the available width and have larger touch targets.

- [#347](https://github.com/LLaammTTeerr/omnicourses/pull/347) [`5324eb8`](https://github.com/LLaammTTeerr/omnicourses/commit/5324eb8760b68507f2be75c2971332288191bd40) Thanks [@rakun68](https://github.com/rakun68)! - A select menu inside a label no longer reopens after you pick an option.

- [#349](https://github.com/LLaammTTeerr/omnicourses/pull/349) [`cb0c343`](https://github.com/LLaammTTeerr/omnicourses/commit/cb0c34336de8dd0bc9b485a64fe41d046dcaf695) Thanks [@rakun68](https://github.com/rakun68)! - The public footer stays at the bottom of the window while a page loads.

## 0.10.4

### Patch Changes

- [#344](https://github.com/LLaammTTeerr/omnicourses/pull/344) [`aa7e371`](https://github.com/LLaammTTeerr/omnicourses/commit/aa7e371f38576ddab5cb778ceb345583a5878eeb) Thanks [@rakun68](https://github.com/rakun68)! - Keep calendar event labels from overlapping the term on narrow screens.

- [#345](https://github.com/LLaammTTeerr/omnicourses/pull/345) [`3d7efd2`](https://github.com/LLaammTTeerr/omnicourses/commit/3d7efd2224fb546973de04f02016426f0493a1be) Thanks [@rakun68](https://github.com/rakun68)! - Keep keyboard focus visible above the tab bar on phones.

## 0.10.3

No changes in this release.

## 0.10.2

No changes in this release.

## 0.10.1

### Patch Changes

- [#331](https://github.com/LLaammTTeerr/omnicourses/pull/331) [`6b1f11a`](https://github.com/LLaammTTeerr/omnicourses/commit/6b1f11a6e6f54f92d1aece33b6a19dd99717b7c0) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Accessibility fixes from the B1 run: the skip link on sign-in, sign-up and onboarding jumps past the page tools; focus stays on a visible control after adding or removing a planner course, saving or exporting in Settings, and revoking a session; the What-if button reads "Giả định" in Vietnamese; the primary button's hover, field borders on group tints, the sign-up quote and the dashboard's GPA change chip meet their contrast ratios.

- [#330](https://github.com/LLaammTTeerr/omnicourses/pull/330) [`963f5bf`](https://github.com/LLaammTTeerr/omnicourses/commit/963f5bf25ad9acbd6845242ac95887738de2feb3) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Saving a plan's placements answers with the rule engine's check of the saved board, so the planner shows an edit's result after one request instead of two.

- [#329](https://github.com/LLaammTTeerr/omnicourses/pull/329) [`330565d`](https://github.com/LLaammTTeerr/omnicourses/commit/330565df804bcc7f0fa543aa194436f1abab2299) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The planner's Taken strip counts only the credits and courses of the terms it names, so a term graded now or later no longer shows up in it.

## 0.10.0

No changes in this release.

## 0.9.0

### Minor Changes

- [#313](https://github.com/LLaammTTeerr/omnicourses/pull/313) [`9bb4d02`](https://github.com/LLaammTTeerr/omnicourses/commit/9bb4d0268b56fe72a5fbc4541413d34979df81ea) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A course placed in a plan term that is over, with no transcript attempt of it in that term or later, no longer counts as passed for prerequisites or requirement coverage, and the planner flags it as "Past term, no result" (decision R1, [#308](https://github.com/LLaammTTeerr/omnicourses/issues/308)). Courses placed in the current or a later term, and courses in progress, are still assumed to pass.

### Patch Changes

- [#290](https://github.com/LLaammTTeerr/omnicourses/pull/290) [`ad816a6`](https://github.com/LLaammTTeerr/omnicourses/commit/ad816a6dbad97a8b50cd0f0b311c3b1fae05d525) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A validation error of an administration route (and of PATCH /api/users/me) now also lists `fieldErrors`: for each problem the field, the rule that failed and the values it names, beside the unchanged English `message` list. The admin screens use it to show each field error in the page language.

- [#293](https://github.com/LLaammTTeerr/omnicourses/pull/293) [`7561057`](https://github.com/LLaammTTeerr/omnicourses/commit/756105727a30ee715871af268ace10bebe11f01e) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The 400 `validation_failed` answers that services and path pipes build on the admin, calendar and access routes now also list `fieldErrors`, beside the unchanged English `message`. The admin screens word them in the page language.

- [#311](https://github.com/LLaammTTeerr/omnicourses/pull/311) [`75f966e`](https://github.com/LLaammTTeerr/omnicourses/commit/75f966ec984b4b7b26c21f4a74c024ec73d65524) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Exempt courses no longer count toward a term's credit load (QĐ 1175 Điều 7.1.b, decision R2, [#309](https://github.com/LLaammTTeerr/omnicourses/issues/309)): the audit's Load column and its cap flags use the new `loadCredits`, and a plan term leaves out a course the transcript records as exempt in that term.

- [#312](https://github.com/LLaammTTeerr/omnicourses/pull/312) [`3380098`](https://github.com/LLaammTTeerr/omnicourses/commit/3380098a073c9fb9dfa19106d12d4e286c7b4c5f) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A term's passed credits now count only the courses the curriculum counts, each at the smaller of its transcript and curriculum credits, as the accumulated credits do (decision R3, [#310](https://github.com/LLaammTTeerr/omnicourses/issues/310)). The audit's Passed column says so in its header.

- [#315](https://github.com/LLaammTTeerr/omnicourses/pull/315) [`18e67f9`](https://github.com/LLaammTTeerr/omnicourses/commit/18e67f9f0a9990bf3dc1c68b2e0a16c96881a540) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Five Vietnamese sentences for admin form errors read more naturally, as a reviewer asked.

## 0.8.1

### Patch Changes

- [#299](https://github.com/LLaammTTeerr/omnicourses/pull/299) [`06a5a69`](https://github.com/LLaammTTeerr/omnicourses/commit/06a5a69c52c930c1efd7f8938463e864ce930aaa) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The paste dialog's line errors and preview can be reached and scrolled from the keyboard, and each says what it is ([#296](https://github.com/LLaammTTeerr/omnicourses/issues/296)).

- [#303](https://github.com/LLaammTTeerr/omnicourses/pull/303) [`880ed9a`](https://github.com/LLaammTTeerr/omnicourses/commit/880ed9a1ca6abc1f7a339a5cd76d3643ea3fa047) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Planner: moving a lifted tile with the arrow keys now announces the term it would move to together with that row's drop reason, instead of the reason alone.

- [#300](https://github.com/LLaammTTeerr/omnicourses/pull/300) [`dffbcfd`](https://github.com/LLaammTTeerr/omnicourses/commit/dffbcfd9d8182fc25823b5094ac63d83205ab726) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A tile's "taken before" note keeps 4.5:1 in the light theme, also while another tile of its row is lifted ([#297](https://github.com/LLaammTTeerr/omnicourses/issues/297)).

- [#302](https://github.com/LLaammTTeerr/omnicourses/pull/302) [`b876045`](https://github.com/LLaammTTeerr/omnicourses/commit/b876045f9a139b9010e121b4b58373898efb5dbe) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Transcript: the summary card's buttons no longer cover the result counts at 1280 px; they move to their own line when the counts need the room.

## 0.8.0

### Patch Changes

- [#276](https://github.com/LLaammTTeerr/omnicourses/pull/276) [`a521d0e`](https://github.com/LLaammTTeerr/omnicourses/commit/a521d0ecc14ca94751bf48537697bd60185f9515) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The import screen now lists a program given to the administrator while it is open, and the admin screens word the three remaining kinds of 409 reference sentences (overflow rules, combined-minimum rules, a course's own counting rule) in the page's language.

- [#282](https://github.com/LLaammTTeerr/omnicourses/pull/282) [`5002651`](https://github.com/LLaammTTeerr/omnicourses/commit/500265126111c743be07bbd8609a962afc3b0c61) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Each graduation condition in the degree audit API now says what kind it is and which requirement group or combined minimum it is about, and the audit screen reads those fields instead of the condition id.

## 0.7.0

### Minor Changes

- [#207](https://github.com/LLaammTTeerr/omnicourses/pull/207) [`3c4da22`](https://github.com/LLaammTTeerr/omnicourses/commit/3c4da22d6c715e57b15dc255d9a9bebf410266ab) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Harden security headers, auth session limits, rule-engine edge cases, database constraints/indexes, AI gateway billing/abort handling, WCAG 2.1 AA contrast, scoped CSS, route code splitting, and deploy rollback/nightly backups; ship deterministic transcript paste with diff review (F2), explorer readiness states and unlocks (F4), plan sharing and print-to-PDF screens (F9), and the school-date calendar administration screen (F10).

- [#214](https://github.com/LLaammTTeerr/omnicourses/pull/214) [`778d120`](https://github.com/LLaammTTeerr/omnicourses/commit/778d1201c84ae769aefea2ce6ab80211ec6bc094) Thanks [@rakun68](https://github.com/rakun68)! - The dashboard now matches its prototype: a donut of every requirement group with hatched in-progress arcs, linked hover between the donut, the key and the group rows, a term scrubber with a picker that previews past terms, group spoilers grouped by planned term, a needs-attention list, and a strip with one cell per credit for each term.

- [#217](https://github.com/LLaammTTeerr/omnicourses/pull/217) [`effb788`](https://github.com/LLaammTTeerr/omnicourses/commit/effb788fd82b9fd9f1a4c1e720c0e6c1a2f7bea3) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Settings: add your student ID (MSSV) and class name, both optional, for the dashboard header. They are in your data export, deleted with your account, and never sent to an AI.

### Patch Changes

- [#210](https://github.com/LLaammTTeerr/omnicourses/pull/210) [`f9034ae`](https://github.com/LLaammTTeerr/omnicourses/commit/f9034ae51c01e0140385f6643a74fbf27622d34d) Thanks [@Rookie001MC](https://github.com/Rookie001MC)! - The admin "saved after all" notice now follows the language switch.

- [#258](https://github.com/LLaammTTeerr/omnicourses/pull/258) [`713b7e2`](https://github.com/LLaammTTeerr/omnicourses/commit/713b7e28abe21f83f0b74b5e68c47821c42e1c49) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The dashboard now loads the degree audit once, however many terms the record has, so reloading it no longer runs into the request limit. The audit API gives, for each term, the requirement groups, combined minimums and remaining credits as they stood at its end.

## 0.6.0

### Minor Changes

- [#204](https://github.com/LLaammTTeerr/omnicourses/pull/204) [`7b25fc6`](https://github.com/LLaammTTeerr/omnicourses/commit/7b25fc69d2d966d581ca582efcb0aadda80d55f5) Thanks [@rakun68](https://github.com/rakun68)! - Add the notification inbox page and the bell with the unread count (F10, UC-12).

### Patch Changes

- [#201](https://github.com/LLaammTTeerr/omnicourses/pull/201) [`159d90b`](https://github.com/LLaammTTeerr/omnicourses/commit/159d90bbf53021b1c2e9ab97a5b8fabaac308dfa) Thanks [@rakun68](https://github.com/rakun68)! - Shell: each route carries its own menu entry; the sidebar, phone bar and public header read them from the router. No visible change.

## 0.5.4

### Patch Changes

- [#196](https://github.com/LLaammTTeerr/omnicourses/pull/196) [`ee3c730`](https://github.com/LLaammTTeerr/omnicourses/commit/ee3c730fa44c4d48cec52c7344df08a1f9208dc8) Thanks [@rakun68](https://github.com/rakun68)! - Calendar: screen readers hear the weekday in words ("thứ Sáu", not "T6") in the week and month headers and the detail card.

- [#197](https://github.com/LLaammTTeerr/omnicourses/pull/197) [`f1ca8c1`](https://github.com/LLaammTTeerr/omnicourses/commit/f1ca8c1590fa01a1404b2eb8a4487d0d4cc3be8a) Thanks [@rakun68](https://github.com/rakun68)! - Planner: a violating drop shakes once its landing glide (440 ms) ends, instead of 20 ms before.

## 0.5.3

### Patch Changes

- [#125](https://github.com/LLaammTTeerr/omnicourses/pull/125) [`eef63e2`](https://github.com/LLaammTTeerr/omnicourses/commit/eef63e266ca0cef11f8d90313461bb16d36d4847) Thanks [@rakun68](https://github.com/rakun68)! - Calendar: a failed load now says so (no more "no school dates yet" on a 404); Week and Month are pressed buttons with a visible focus ring; "+N" and each day number in the month have a spoken name with the weekday in words; on a phone the week opens scrolled to today, and Previous and Next scroll it too.

## 0.5.2

### Patch Changes

- [#184](https://github.com/LLaammTTeerr/omnicourses/pull/184) [`0677b33`](https://github.com/LLaammTTeerr/omnicourses/commit/0677b33e9c58fdc897c79b204dba2945e000eb5a) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Fix display and privacy defects found by the survey:
  
  - When a requirement group cannot be deleted because saved plans use it, the administration screen now says how many saved plans use it, in Vietnamese and English, instead of showing the API's English sentence.
  - The sign-up display name, a plan name and a transcript course name are now counted in characters, as the API counts them. A name with emoji is no longer refused early or cut off while you type.
  - The onboarding page has one main landmark, so the skip link and screen readers find one main area.
  - The course drawer in the curriculum explorer shows the offering terms that are recorded for a course. It says "not recorded" only when none are recorded.
  - Signing out now removes the last opened plan and the plan locks that this browser kept, so the next account on the same browser does not get them.
  - A new transcript row and the year choices now follow the date in Vietnam, not the time zone of the browser.

## 0.5.1

No changes in this release.

## 0.5.0

### Minor Changes

- [#165](https://github.com/LLaammTTeerr/omnicourses/pull/165) [`e7bd617`](https://github.com/LLaammTTeerr/omnicourses/commit/e7bd61715c048906ceb6467e6e4baee8af990b36) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The administration screens can now import catalog courses or a cohort's group links from a CSV file, with a preview to confirm or cancel, and let access managers add programs and program administrators edit their program and add or edit its cohorts.

- [#148](https://github.com/LLaammTTeerr/omnicourses/pull/148) [`684f148`](https://github.com/LLaammTTeerr/omnicourses/commit/684f1486a93b0840c40332922ce51bd9959bc7d5) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Add the administration screens: a program administrator edits a cohort's requirement groups, courses, prerequisites and offering terms, a catalog maintainer maintains the shared course catalog, an access manager grants and revokes permissions by user ID, and Settings shows your user ID to copy.

## 0.4.0

### Minor Changes

- [#111](https://github.com/LLaammTTeerr/omnicourses/pull/111) [`fd1f1ce`](https://github.com/LLaammTTeerr/omnicourses/commit/fd1f1cefa69107882be3c7535cbd28aa1847d6d6) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - APCS courses are now recorded as having no prerequisite, except Capstone Project II (CS470), which needs Capstone Project I (CS469) as the curriculum prints. The planner checks them instead of listing them as "not recorded yet", and the curriculum explorer shows each course's prerequisites; offering terms are still not recorded.

- [#99](https://github.com/LLaammTTeerr/omnicourses/pull/99) [`b6892b7`](https://github.com/LLaammTTeerr/omnicourses/commit/b6892b75a6a0344927871cc370a1a707b87413c7) Thanks [@rakun68](https://github.com/rakun68)! - Add the calendar page: school dates by week and month, what is coming up, and each date's details.

### Patch Changes

- [#121](https://github.com/LLaammTTeerr/omnicourses/pull/121) [`5f5d915`](https://github.com/LLaammTTeerr/omnicourses/commit/5f5d915eb062dc3256bc6bcc0f0d4e71cbe8d068) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - A link inside a guide step now sits beside the step's text, instead of being squeezed one letter per line under the step number.

## 0.3.0

### Minor Changes

- [#90](https://github.com/LLaammTTeerr/omnicourses/pull/90) [`37b8e45`](https://github.com/LLaammTTeerr/omnicourses/commit/37b8e45725202449dc4f9fc820eb43c53f9b72f2) Thanks [@rakun68](https://github.com/rakun68)! - Every select now opens the app's own styled list (keyboard and screen reader friendly), and every tooltip uses the app's own style instead of the browser's.

- [#90](https://github.com/LLaammTTeerr/omnicourses/pull/90) [`37b8e45`](https://github.com/LLaammTTeerr/omnicourses/commit/37b8e45725202449dc4f9fc820eb43c53f9b72f2) Thanks [@rakun68](https://github.com/rakun68)! - The planner opens straight into a plan (a "Default plan" is made for a student who has none), with a link back to the plan list. Plans can be made from the tabs with a name, deleted beside their tab, and locked against accidental changes. The plan list shows each plan's terms and courses and opens from anywhere on its card. Removing a course no longer jumps to the top of the page, the drag preview keeps working after many drags, tooltips are white with black text, and dropdowns drop down.

- [#90](https://github.com/LLaammTTeerr/omnicourses/pull/90) [`37b8e45`](https://github.com/LLaammTTeerr/omnicourses/commit/37b8e45725202449dc4f9fc820eb43c53f9b72f2) Thanks [@rakun68](https://github.com/rakun68)! - Planner looks and moves like the prototype: a course follows the pointer while dragged (the page still scrolls with the wheel), a bin takes a placed course back to the list, the credit meters and issue count animate, a refused rule makes the course shake, issues link to the regulation and to their course, and each course already taken opens in the curriculum explorer.

- [#90](https://github.com/LLaammTTeerr/omnicourses/pull/90) [`37b8e45`](https://github.com/LLaammTTeerr/omnicourses/commit/37b8e45725202449dc4f9fc820eb43c53f9b72f2) Thanks [@rakun68](https://github.com/rakun68)! - The planner moves closer to its prototype: while a course is dragged or lifted, each term says before the drop what the rule engine would report there and what its load would be (new `POST /plans/{id}/issues`, which saves nothing); the page scrolls near its edges and tiles glide to their new place; Undo (Ctrl+Z), What-if (a copy to try changes on) and plan tabs sit above a status strip with the expected graduation term and each group's credits; the course tray is a grid of tiles with group filters and elective slots; terms already taken and the courses in progress now are shown; each term row puts its load and labelled meter beside its tiles; tiles show their group, a grade from an earlier attempt and a "!" on a violation; and the issues panel collapses, gives each issue a short title, and counts the groups still short instead of listing them.

- [#92](https://github.com/LLaammTTeerr/omnicourses/pull/92) [`18a31c5`](https://github.com/LLaammTTeerr/omnicourses/commit/18a31c5769ccc85dfbec45f888d639803436cbe1) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A privacy notice at /privacy, in Vietnamese and English and readable without signing in, says what OmniCourse stores, how long it keeps it, how to export or delete it, what backups hold and what AI may send; sign-up links it beside the consent box.

- [#79](https://github.com/LLaammTTeerr/omnicourses/pull/79) [`bea7ee2`](https://github.com/LLaammTTeerr/omnicourses/commit/bea7ee20dfd213d57ba81d6a2ca42bda621906ef) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - See where you stand after onboarding: a dashboard with your graduation status, credits, each requirement group's progress and the conditions still unmet, and a degree audit page with every group's courses, what is missing and the regulation clause each condition cites. On a phone, the tab bar shows Dashboard, Plans, Audit and Curriculum, and a More menu holds Transcript, Guides and Settings.

- [#76](https://github.com/LLaammTTeerr/omnicourses/pull/76) [`949501f`](https://github.com/LLaammTTeerr/omnicourses/commit/949501f060083d4776f8e26a83ab7eb188e37e27) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Tell OmniCourse your program, cohort and goals in a short onboarding (and change them later in Settings), then browse your curriculum by requirement group and search its courses.

- [#80](https://github.com/LLaammTTeerr/omnicourses/pull/80) [`4de07e7`](https://github.com/LLaammTTeerr/omnicourses/commit/4de07e7441d2be79f005df295c458fa591a56149) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Planner (F5): a list of plans to create, rename, copy and delete, and an editor that places the student's curriculum courses into terms, moves them by button, keyboard or drag, saves through the plans API and shows the rule engine's issues on each course and term.

- [#70](https://github.com/LLaammTTeerr/omnicourses/pull/70) [`c96b47e`](https://github.com/LLaammTTeerr/omnicourses/commit/c96b47eccfbe94ee52cabea7732f582225e2b317) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Sign up, sign in and out, enter and review your transcript, and manage your sessions, theme, language, data export and account deletion, in a new app shell with light and dark themes.

### Patch Changes

- [#90](https://github.com/LLaammTTeerr/omnicourses/pull/90) [`37b8e45`](https://github.com/LLaammTTeerr/omnicourses/commit/37b8e45725202449dc4f9fc820eb43c53f9b72f2) Thanks [@rakun68](https://github.com/rakun68)! - The drag preview asks about every term in one request (`POST /plans/{id}/issues/drops`), so it stays within the rate limit. A drop whose rule cannot be checked says "Not checked" instead of looking fine, and a drop that breaks a rule in another term shows as a bad drop. The status strip shows the rule engine's graduation status as it reports it. Passed courses stay in the tray, marked, since a retake is allowed. The issues panel no longer says "no problem" while a group is still short.

- [#90](https://github.com/LLaammTTeerr/omnicourses/pull/90) [`37b8e45`](https://github.com/LLaammTTeerr/omnicourses/commit/37b8e45725202449dc4f9fc820eb43c53f9b72f2) Thanks [@rakun68](https://github.com/rakun68)! - A plan change that the server rate-limits is kept and sent again after a short wait, instead of being undone. A term whose drag preview could not be loaded says so, instead of showing no colour.

- [#81](https://github.com/LLaammTTeerr/omnicourses/pull/81) [`ee24ea5`](https://github.com/LLaammTTeerr/omnicourses/commit/ee24ea5f0a8023973fe8864f4a2e9bdff5c3ef44) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - A dialog whose request is still running can no longer be closed, by Escape or by going back, and says it is working; a request that gets no answer, guides included, fails after 30 seconds; plan actions run one at a time; a plan whose deletion finds it already gone leaves the list; a wrong password, or no answer, when deleting the account is now said in the dialog.

## 0.2.0

### Minor Changes

- [#54](https://github.com/LLaammTTeerr/omnicourses/pull/54) [`a8bd0c9`](https://github.com/LLaammTTeerr/omnicourses/commit/a8bd0c9830e1a166922f2ac150e8c8d2c8727cac) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Add the guides pages: anyone can browse, search and read the school-task guides in Vietnamese or English without signing in. The first four guides stay drafts until they are checked on the portals.

### Patch Changes

- [#63](https://github.com/LLaammTTeerr/omnicourses/pull/63) [`99cd0ad`](https://github.com/LLaammTTeerr/omnicourses/commit/99cd0adf39f9d75eed3e54ea4fede29743660d3f) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - Security pass fixes: two sign-ups with the same email now answer 409 instead of 500, the health check no longer reveals the database version, the API docs are hidden in production, and responses no longer advertise Express.

- [#57](https://github.com/LLaammTTeerr/omnicourses/pull/57) [`697fa07`](https://github.com/LLaammTTeerr/omnicourses/commit/697fa071637e638d8c936f0728c0de02617466c7) Thanks [@LLaammTTeerr](https://github.com/LLaammTTeerr)! - The browser tab shows "OmniCourse" again when you go back to the home page from a guide.

## 0.1.0

No changes in this release.
