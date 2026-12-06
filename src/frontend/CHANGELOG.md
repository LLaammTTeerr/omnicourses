# @omnicourse/frontend

## 0.11.2

### Patch Changes

- [#398](https://github.com/LLaammTTeerr/omnicourses/pull/398) [`70f02b8`](https://github.com/LLaammTTeerr/omnicourses/commit/70f02b8ef224558b95ff5997ce0b986da34478f5) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - The account-lock message now says the account is locked for up to 15 minutes, since less time may be left. A right password now resets the wrong-password count even when restoring an account waiting for deletion fails.

- [#392](https://github.com/LLaammTTeerr/omnicourses/pull/392) [`4594614`](https://github.com/LLaammTTeerr/omnicourses/commit/4594614e51d1ae6461357e0e267cd1c16d26ee2e) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Ten wrong passwords for one account within 15 minutes, from any network, now lock the account for 15 minutes. The count covers both signing in and confirming an account deletion, and a right password resets it. The sign-in page and the delete dialog say how long the lock lasts.

- [#407](https://github.com/LLaammTTeerr/omnicourses/pull/407) [`05a6916`](https://github.com/LLaammTTeerr/omnicourses/commit/05a69161067873df27ee5d88a2eaee4d82135009) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Closing a course in the curriculum explorer now puts the keyboard focus back on its tile in Safari, as it already did in other browsers.

- [#405](https://github.com/LLaammTTeerr/omnicourses/pull/405) [`b151f34`](https://github.com/LLaammTTeerr/omnicourses/commit/b151f34ba0bc41e1546f83c4cd27846e0eb326f1) Thanks [@Anhdung1478](https://github.com/Anhdung1478)! - Leaving a page while a screen is still loading now opens the page the student asked for in Firefox and Safari, instead of reloading the old one. The reload after a deploy still works.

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
