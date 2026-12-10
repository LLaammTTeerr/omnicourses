# Scenario-to-feature map

Each Playwright scenario in `src/frontend/system/*.scenario.ts` maps to the use case and Vision feature it verifies. Shared journeys prepare the account and study data. Add one row per scenario. A scenario whose result the rule engine computes also names UC-19.

## Scenarios

| Scenario (file › test) | Use case | Features |
| --- | --- | --- |
| `sign-up-and-onboarding.scenario.ts` › a new student signs up, answers the onboarding questions and lands on the dashboard | UC-01 Sign up and onboard | F1 |
| `sign-up-and-onboarding.scenario.ts` › a visitor is asked to consent before creating an account | UC-01 Sign up and onboard | F1 |
| `sign-up-and-onboarding.scenario.ts` › a visitor is asked to lengthen a short password | UC-01 Sign up and onboard | F1 |
| `sign-up-and-onboarding.scenario.ts` › a visitor is directed to sign in when their email is already registered | UC-01 Sign up and onboard | F1 |
| `sign-up-and-onboarding.scenario.ts` › a student leaves onboarding and resumes before opening the dashboard | UC-01 Sign up and onboard | F1 |
| `transcript-import.scenario.ts` › a student reviews a pasted grades table and saves it | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student cancels a preview without adding rows | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student sees an invalid grade and cannot load the pasted row | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student corrects a saved grade and sees the new grade after reloading | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student keeps unfinished rows by declining the leave warning | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student manually enters and saves a passing result | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student replaces saved rows with a revised grades table | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student can review a pasted table with separate term, result and grade columns | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student chooses a transcript result with the keyboard and can back out of another selection | UC-02 Import transcript | F2 |
| `degree-audit.scenario.ts` › a student with no transcript opens the degree audit and sees what is still missing | UC-03 View degree audit | F3 |
| `degree-audit.scenario.ts` › a student sees passed credits from the saved transcript count toward their degree | UC-03 View degree audit, UC-19 Evaluate academic rules | F3 |
| `degree-audit.scenario.ts` › a student sees unmet graduation conditions after passing one course | UC-03 View degree audit, UC-19 Evaluate academic rules | F3 |
| `degree-audit.scenario.ts` › a student views past-term results and returns to current progress | UC-03 View degree audit | F3 |
| `degree-audit.scenario.ts` › a student sees the accumulated GPA and classification in the audit | UC-03 View degree audit, UC-19 Evaluate academic rules | F3 |
| `degree-audit.scenario.ts` › a student follows a requirement group from the dashboard to its audit details | UC-03 View degree audit | F3 |
| `curriculum-explorer.scenario.ts` › a student sees the curriculum summary and course cards | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student searches by code and opens the matching course drawer | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student closes a course drawer and returns to the course list | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student filters the curriculum to one requirement group | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student sees CS470 unlock after saving a passing CS469 result | UC-04 Explore curriculum, UC-19 Evaluate academic rules | F4 |
| `curriculum-explorer.scenario.ts` › a student finds courses after clearing a no-match search and choosing a cohort | UC-04 Explore curriculum | F4 |
| `planner.scenario.ts` › a student gets one default plan on their first visit | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student adds two courses and sees both after reopening the plan | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student moves a course into a later term | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student restores a removed course with undo | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student sees the missing capstone prerequisite on their plan | UC-05 Build and edit a plan, UC-19 Evaluate academic rules | F5 |
| `planner.scenario.ts` › a student locks a plan to avoid making accidental edits | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student previews a term move with the keyboard and cancels it | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student adds an elective placeholder and sees it after reopening the plan | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student drags a placed course to another term and drops it in the removal bin | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student cancels an active pointer drag without moving the course | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student can retry adding a course after a failed save rolls it back | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student collapses the issue panel and jumps from a prerequisite issue to its course | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student creates a plan from the editor tabs and switches back to their original plan | UC-05 Build and edit a plan | F5 |
| `planner-issues.scenario.ts` › a student sees a course placed in a term where it is not taught | UC-05 Build and edit a plan, UC-19 Evaluate academic rules | F5 |
| `planner-issues.scenario.ts` › a student sees a term above the credit cap | UC-05 Build and edit a plan, UC-19 Evaluate academic rules | F5 |
| `planner-issues.scenario.ts` › a student sees that a course is already passed before the term it is planned in | UC-05 Build and edit a plan, UC-19 Evaluate academic rules | F5 |
| `plan-sharing.scenario.ts` › a student creates a share link with the owner name hidden by default | UC-09 Share or export a plan | F9 |
| `plan-sharing.scenario.ts` › a student revokes a share link from the share dialog | UC-09 Share or export a plan | F9 |
| `plan-sharing.scenario.ts` › a student sends the shared plan to the browser print command | UC-09 Share or export a plan | F9 |
| `plan-sharing.scenario.ts` › a student copies a plan and can open the copy separately | UC-09 Share or export a plan | F9 |
| `plan-sharing.scenario.ts` › a student renames a plan and the new name survives a reload | UC-09 Share or export a plan | F9 |
| `plan-sharing.scenario.ts` › a student changes their share link to show the owner name | UC-09 Share or export a plan | F9 |
| `plan-sharing.scenario.ts` › a student creates a second plan and deletes it from the plan list | UC-09 Share or export a plan | F9 |
| `plan-sharing.scenario.ts` › a student opts in to sharing transcript-derived checks without sharing grades | UC-09 Share or export a plan | F9 |
| `plan-sharing.scenario.ts` › a student can select and copy a share URL when the browser refuses clipboard access | UC-09 Share or export a plan | F9 |
| `school-guides.scenario.ts` › a signed-out visitor browses the school task guides | UC-10 Follow a school-task guide | F11 |
| `school-guides.scenario.ts` › a visitor sees no matches after searching for an unknown task | UC-10 Follow a school-task guide | F11 |
| `school-guides.scenario.ts` › a visitor opens a guide and reads its steps in order | UC-10 Follow a school-task guide | F11 |
| `school-guides.scenario.ts` › a visitor sees the guide portal link is set to open in a new tab | UC-10 Follow a school-task guide | F11 |
| `school-guides.scenario.ts` › a visitor sees the out-of-date note on a stale guide | UC-10 Follow a school-task guide | F11 |
| `admin-curriculum.scenario.ts` › a program administrator opens their curriculum and sees requirement groups | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator adds and renames a synthetic requirement group | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator sees validation for an unnamed group | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator is asked to remove example rows from the CSV template | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a student without a grant cannot open the curriculum editor | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator can inspect offering terms and cancel the edit | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator opens and cancels changes to a cohort | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator is refused when adding an unknown course to a group | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator can inspect the recorded prerequisites of a course | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator previews a CSV course link and removes it after confirming | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator saves offering terms and returns them to not recorded | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator saves and clears the prerequisites of a course | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator sees repeated and unknown prerequisite codes refused | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator sees a prerequisite cycle refused | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator links a course to a synthetic group and cannot delete the group until it is removed | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator saves the program and cohort details instead of cancelling | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator sees which CSV group link is refused | UC-11 Maintain curriculum | F12 |
| `admin-curriculum.scenario.ts` › a program administrator sees a group link that is already saved as unchanged | UC-11 Maintain curriculum | F12 |
| `notifications.scenario.ts` › a student sees one unread notification after saving a transcript | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student opens the inbox and reads why they received a notification | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student marks a notification read and the change persists | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student without any notifications sees the empty inbox | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student follows a transcript notification to the degree audit | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student marks every unread notification as read at once | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student can reload the inbox after a temporary connection failure | UC-12 Receive notifications | F10 |
| `academic-calendar.scenario.ts` › a program administrator adds, edits and deletes a school date | UC-12 Receive notifications | F10 |
| `academic-calendar.scenario.ts` › a program administrator sees why a school date's dates are refused | UC-12 Receive notifications | F10 |
| `sign-in.scenario.ts` › a student signs in with valid credentials | UC-13 Sign in | F1 |
| `sign-in.scenario.ts` › a student sees a refusal after entering the wrong password | UC-13 Sign in | F1 |
| `sign-in.scenario.ts` › a visitor sees the same refusal for an unknown email | UC-13 Sign in | F1 |
| `sign-in.scenario.ts` › a student signs out and is asked to sign in before opening the audit | UC-13 Sign in | F1 |
| `sign-in.scenario.ts` › a student signs in with an uppercase email and returns to the requested page | UC-13 Sign in | F1 |
| `sign-in.scenario.ts` › a student is locked out after ten wrong passwords and the right password is refused | UC-13 Sign in | F1 |
| `account-and-privacy.scenario.ts` › a student saves their class in the account profile | UC-14 Manage account and privacy | F1 |
| `account-and-privacy.scenario.ts` › a student downloads the account data as JSON | UC-14 Manage account and privacy | F1 |
| `account-and-privacy.scenario.ts` › a student revokes a second session from settings | UC-14 Manage account and privacy | F1 |
| `account-and-privacy.scenario.ts` › a student requests deletion and loses access during the grace period | UC-14 Manage account and privacy | F1 |
| `account-and-privacy.scenario.ts` › a student signs in during the grace period to cancel deletion | UC-14 Manage account and privacy | F1 |
| `grades.scenario.ts` › a student sees the final grade and passing status for a completed course | UC-03 View degree audit | F3 |
| `grades.scenario.ts` › a student sees that a failed course has no passing credit yet | UC-03 View degree audit | F3 |
| `grades.scenario.ts` › a student sees the official passing attempt after a retake | UC-03 View degree audit, UC-19 Evaluate academic rules | F3 |
| `grades.scenario.ts` › a student without grades sees no calculated GPA or term results | UC-03 View degree audit | F3 |
| `grades.scenario.ts` › a student sees a grade outside the curriculum listed separately | UC-03 View degree audit | F3 |
| `grades.scenario.ts` › a student expands a dashboard requirement group to see a failed course result | UC-03 View degree audit | F3 |
| `shared-plan.scenario.ts` › a signed-out visitor opens a valid shared plan | UC-16 View a shared plan | F9 |
| `shared-plan.scenario.ts` › a visitor sees the unavailable page for a revoked link | UC-16 View a shared plan | F9 |
| `shared-plan.scenario.ts` › a visitor can read a shared plan without any planner edit controls | UC-16 View a shared plan | F9 |
| `shared-plan.scenario.ts` › a visitor sees the courses and term saved by the plan owner | UC-16 View a shared plan | F9 |
| `shared-plan.scenario.ts` › a visitor sees the unavailable page for a malformed shared token | UC-16 View a shared plan | F9 |
| `admin-catalog.scenario.ts` › a catalog maintainer adds a course and finds it by code after reloading | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer updates the English title of a synthetic course | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer sees a validation error for a malformed course code | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer reviews the impact of editing a shared course | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a student without a grant cannot open the course catalog editor | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer previews and confirms a CSV of new synthetic courses | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer sees which CSV record has invalid credits | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer corrects multiple fields after validation refuses a new course | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer cannot delete a course a curriculum still uses | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer sees a stale preview replaced after the course changed | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer sees a wrong CSV header refused at record 1 | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer sees malformed CSV quoting refused with its record | UC-17 Maintain the course catalog | F12 |
| `admin-catalog.scenario.ts` › a catalog maintainer is warned that a CSV is over the size limit before it is sent | UC-17 Maintain the course catalog | F12 |
| `admin-access.scenario.ts` › an access manager finds their own account after recovering an abandoned bootstrap grant | UC-18 Manage administration access | F12 |
| `admin-access.scenario.ts` › an access manager grants a student administration of APCS | UC-18 Manage administration access | F12 |
| `admin-access.scenario.ts` › an access manager revokes a previously granted catalog permission | UC-18 Manage administration access | F12 |
| `admin-access.scenario.ts` › the only access manager cannot revoke their own access grant | UC-18 Manage administration access | F12 |
| `admin-access.scenario.ts` › a student without a grant cannot manage administration access | UC-18 Manage administration access | F12 |
| `admin-access.scenario.ts` › an access manager creates a program and opens its first cohort editor after granting access | UC-18 Manage administration access | F12 |

## Features (from the Vision)

| No. | Feature | Use cases | Covered by a scenario |
| --- | --- | --- | --- |
| F1 | Account and onboarding | UC-01, UC-13, UC-14 | yes |
| F2 | Transcript import | UC-02 | yes |
| F3 | Degree audit dashboard | UC-03, UC-19 | yes |
| F4 | Curriculum explorer | UC-04, UC-19 | yes |
| F5 | Semester roadmap planner | UC-05, UC-19 | yes |
| F6 | AI plan generator | UC-07 | no (not built) |
| F7 | What-if simulator | UC-06 | no (not built) |
| F8 | AI academic advisor chat | UC-08 | no (not built) |
| F9 | Plan export and sharing | UC-09, UC-16 | yes |
| F10 | Notifications | UC-12 | yes |
| F11 | Quicklinks and guides | UC-10 | yes |
| F12 | Curriculum administration | UC-11, UC-17, UC-18 | yes |

## Functional coverage

```
feature coverage  = features with at least one passing scenario / features built
use-case coverage = use cases with at least one passing scenario / use cases built
```

"Built" follows the feature table in [README.md](../../../README.md#what-is-built): F6, F7 and F8 are not built, so the denominator is 9 features. "Built" use cases are the 15 the [use-case index](../../../docs/requirements/use-cases/README.md) counts: UC-01 to UC-05, UC-09 to UC-14 and UC-16 to UC-19. UC-06, UC-07, UC-08 and UC-15 are not counted. Count a scenario only if it passed in the run whose figures you report.

The verified Linux run on 4 December 2026 passed all 105 scenarios in Chromium, the only browser project at the time.

- Feature coverage = 9 / 9 = 100 %.
- Use-case coverage = 15 / 15 = 100 %.

See the [PA5 coverage figures](README.md#2-verified-figures-4-december-2026).

The grade scenarios are UC-03 rows: the grades shipped in the audit and the dashboard belong to the degree audit, and UC-15, the separate grades screen, is not built. UC-19 is shared: its nine scenarios are the ones whose result the deterministic engine computes (credits, graduation conditions, GPA and classification, a prerequisite unlock, a plan prerequisite issue, a course planned in a term it is not taught, a term above the credit cap, a course planned after it was passed, the official attempt after a retake), and each also counts for its own screen's use case.
