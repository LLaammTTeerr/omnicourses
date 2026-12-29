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
| `sign-up-and-onboarding.scenario.ts` › a new student who leaves while the dashboard is still loading opens the page they asked for (#402) | UC-01 Sign up and onboard | F1 |
| `transcript-import.scenario.ts` › a student reviews a pasted grades table and saves it | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student cancels a preview without adding rows | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student sees an invalid grade and cannot load the pasted row | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student corrects a saved grade and sees the new grade after reloading | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student keeps unfinished rows by declining the leave warning | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student manually enters and saves a passing result | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student replaces saved rows with a revised grades table | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student can review a pasted table with separate term, result and grade columns | UC-02 Import transcript | F2 |
| `transcript-import.scenario.ts` › a student chooses a transcript result with the keyboard and can back out of another selection | UC-02 Import transcript | F2 |
| `component-scores.scenario.ts` › a student records the component scores of a course and finds them after a reload | UC-02 Import transcript | F2 |
| `component-scores.scenario.ts` › a student cannot save component weights that do not add up to 100 | UC-02 Import transcript | F2 |
| `degree-audit.scenario.ts` › a student with no transcript opens the degree audit and sees what is still missing | UC-03 View degree audit | F3 |
| `degree-audit.scenario.ts` › a student sees passed credits from the saved transcript count toward their degree | UC-03 View degree audit, UC-19 Evaluate academic rules | F3 |
| `degree-audit.scenario.ts` › a student sees how much is left to graduate after passing one course | UC-03 View degree audit, UC-19 Evaluate academic rules | F3 |
| `degree-audit.scenario.ts` › a student views past-term results and returns to current progress | UC-03 View degree audit | F3 |
| `degree-audit.scenario.ts` › a student sees the accumulated GPA and classification in the audit | UC-03 View degree audit, UC-19 Evaluate academic rules | F3 |
| `degree-audit.scenario.ts` › a student follows a requirement group from the dashboard to its audit details | UC-03 View degree audit | F3 |
| `curriculum-explorer.scenario.ts` › a student sees the curriculum summary and course cards | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student searches by code and opens the matching course drawer | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student closes a course drawer and returns to the course list | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student filters the curriculum to one requirement group | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student sees CS470 unlock after saving a passing CS469 result | UC-04 Explore curriculum, UC-19 Evaluate academic rules | F4 |
| `curriculum-explorer.scenario.ts` › a student finds courses after clearing a no-match search and choosing a cohort | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student closes a course drawer by clicking outside it | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student opens a course of any requirement group without opening the group first | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student filters to the courses they passed, leaves, and finds the filter again with Back | UC-04 Explore curriculum | F4 |
| `curriculum-explorer.scenario.ts` › a student follows the capstone prerequisite on the prerequisite graph and opens the course | UC-04 Explore curriculum | F4 |
| `search.scenario.ts` › a student presses Ctrl+K, types a course code, presses Enter and lands on that course | UC-04 Explore curriculum | F4 |
| `session-restore.scenario.ts` › a reload shows the dashboard from the saved session, then renews the session | UC-13 Sign in | F1 |
| `session-restore.scenario.ts` › signing in opens the dashboard without asking for the onboarding answers again | UC-13 Sign in | F1 |
| `session-restore.scenario.ts` › a student whose saved session has ended is sent to sign-in after a reload | UC-13 Sign in | F1 |
| `session-restore.scenario.ts` › a student who opens another page while the session is being renewed stays signed in | UC-13 Sign in | F1 |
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
| `planner.scenario.ts` › a student opens the plan check and jumps from a prerequisite issue to its course | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student creates a plan from the editor tabs and switches back to their original plan | UC-05 Build and edit a plan | F5 |
| `planner.scenario.ts` › a student sees a keyboard drop’s result before its save answers, and the save’s check agrees (#248) | UC-05 Build and edit a plan | F5 |
| `planner-touch.scenario.ts` › a student on a phone holds a course and drags it to the next term, and a quick swipe on it scrolls the plan instead | UC-05 Build and edit a plan | F5 |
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
| `school-guides.scenario.ts` › a visitor is invited to sign in for their course codes on the registration guide | UC-10 Follow a school-task guide | F11 |
| `school-guides.scenario.ts` › a student copies the course codes of next term from the registration guide | UC-10 Follow a school-task guide | F11 |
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
| `notifications.scenario.ts` › a student sees one unread notification after saving a transcript | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student opens the inbox and reads why they received a notification | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student marks a notification read and the change persists | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student without any notifications sees the empty inbox | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student follows a transcript notification to the degree audit | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student marks every unread notification as read at once | UC-12 Receive notifications | F10 |
| `notifications.scenario.ts` › a student can reload the inbox after a temporary connection failure | UC-12 Receive notifications | F10 |
| `sign-in.scenario.ts` › a student signs in with valid credentials | UC-13 Sign in | F1 |
| `sign-in.scenario.ts` › a student sees a refusal after entering the wrong password | UC-13 Sign in | F1 |
| `sign-in.scenario.ts` › a visitor sees the same refusal for an unknown email | UC-13 Sign in | F1 |
| `sign-in.scenario.ts` › a student signs out and is asked to sign in before opening the audit | UC-13 Sign in | F1 |
| `sign-in.scenario.ts` › a student signs in with an uppercase email and returns to the requested page | UC-13 Sign in | F1 |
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
| `admin-access.scenario.ts` › an access manager finds their own account after recovering an abandoned bootstrap grant | UC-18 Manage administration access | F12 |
| `admin-access.scenario.ts` › an access manager grants a student administration of APCS | UC-18 Manage administration access | F12 |
| `admin-access.scenario.ts` › an access manager revokes a previously granted catalog permission | UC-18 Manage administration access | F12 |
| `admin-access.scenario.ts` › the only access manager cannot revoke their own access grant | UC-18 Manage administration access | F12 |
| `admin-access.scenario.ts` › a student without a grant cannot manage administration access | UC-18 Manage administration access | F12 |
| `admin-access.scenario.ts` › an access manager creates a program and opens its first cohort editor after granting access | UC-18 Manage administration access | F12 |
| `admin-calendar.scenario.ts` › a program administrator adds, updates and removes a school date | UC-12 Receive notifications | F10 |
| `admin-calendar.scenario.ts` › a program administrator is told when a school date ends before it begins | UC-12 Receive notifications | F10 |
| `advisor.scenario.ts` › a student can grant record sharing and finds it still enabled after reopening the advisor | UC-08 Ask the advisor chat | F8 |
| `advisor.scenario.ts` › a student can withdraw record sharing and the advisor asks again after reopening | UC-08 Ask the advisor chat | F8 |
| `advisor.scenario.ts` › the advisor declines an unrelated question without an AI provider | UC-08 Ask the advisor chat | F8 |
| `advisor.scenario.ts` › the advisor asks for consent before checking the student’s GPA | UC-08 Ask the advisor chat | F8 |
| `advisor.scenario.ts` › an unavailable advisor keeps the question and offers the manual guides | UC-08 Ask the advisor chat | F8 |
| `plan-generator-goals.scenario.ts` › a student sees that the generator caps an oversized credit goal | UC-07 Generate a plan, UC-19 Evaluate academic rules | F6 |
| `plan-generator-goals.scenario.ts` › a student sees a warning when the generator keeps a goal below the minimum load | UC-07 Generate a plan, UC-19 Evaluate academic rules | F6 |
| `plan-generator-goals.scenario.ts` › a student sees the first available graduation goal is out of reach without a transcript | UC-07 Generate a plan, UC-19 Evaluate academic rules | F6 |
| `plan-generator-goals.scenario.ts` › a student sees an in-progress course kept in the current term of a generated plan | UC-07 Generate a plan, UC-19 Evaluate academic rules | F6 |
| `admin-registration.scenario.ts` › a program administrator validates options and saves then clears a registration rule for a synthetic course | UC-11 Maintain curriculum | F12 |
| `plan-generator.scenario.ts` › a student generates a plan from the plans page and opens the saved courses in the planner | UC-07 Generate a plan, UC-19 Evaluate academic rules | F6 |
| `advisor.scenario.ts` › the advisor displays checked catalog credits from a synthetic provider turn | UC-08 Ask the advisor chat | F8 |
| `advisor.scenario.ts` › the advisor keeps citations and a guide while dropping an unsupported credit claim | UC-08 Ask the advisor chat | F8 |
| `advisor.scenario.ts` › after consent the advisor displays GPA computed by the rule engine | UC-08 Ask the advisor chat | F8 |
| `plan-generator-goals.scenario.ts` › the generator rejects inconsistent preferences and an out-of-window graduation goal | UC-07 Generate a plan, UC-19 Evaluate academic rules | F6 |
| `plan-generator-goals.scenario.ts` › the generator schedules the requested capstone courses in prerequisite order | UC-07 Generate a plan, UC-19 Evaluate academic rules | F6 |

## Features (from the Vision)

| No. | Feature | Use cases | Covered by a scenario |
| --- | --- | --- | --- |
| F1 | Account and onboarding | UC-01, UC-13, UC-14 | yes |
| F2 | Transcript import | UC-02 | yes |
| F3 | Degree audit dashboard | UC-03, UC-19 | yes |
| F4 | Curriculum explorer | UC-04, UC-19 | yes |
| F5 | Semester roadmap planner | UC-05, UC-19 | yes |
| F6 | AI plan generator | UC-07 | yes |
| F7 | What-if simulator | UC-06 | no (not built) |
| F8 | AI academic advisor chat | UC-08 | yes |
| F9 | Plan export and sharing | UC-09, UC-16 | yes |
| F10 | Notifications | UC-12 | yes |
| F11 | Quicklinks and guides | UC-10 | yes |
| F12 | Curriculum administration | UC-11, UC-17, UC-18 | yes |

## Functional coverage

```
feature coverage  = features with at least one passing scenario / all Vision features
use-case coverage = use cases with at least one passing scenario / use cases built
```

The assignment divides by all features of the application, so F7, the what-if simulator, counts although it is not built. The advisor scenarios (F8) exercise the gateway with synthetic provider replies. [Current feature table](../../../README.md#what-is-built)

- Feature coverage = 11 / 12 = 91.7 %. Of the features that are built, 11 / 11.
- Use-case coverage = 17 / 17 = 100 % of the use cases built.

The run behind these figures is in [section 2 of the README](README.md#2-verified-figures).

The grade scenarios exercise `/audit` and `/dashboard` under UC-03. The dedicated `/grades` view shows recorded term averages and course attempts. UC-15 is not counted as built: the Transcript screen records component scores and their weights, but the score a student still needs to pass a course is not calculated. UC-19 is shared: its 13 scenarios are the ones whose result the deterministic engine computes (credits, graduation conditions, GPA and classification, a prerequisite unlock, a plan prerequisite issue, the official attempt after a retake, and the seven plan generator scenarios), and each also counts for its own screen's use case.
