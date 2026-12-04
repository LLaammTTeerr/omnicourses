# Scenario-to-feature map

Each system scenario (a Playwright test in `src/frontend/system/*.scenario.ts`) is mapped to the use cases it walks through and the Vision features (F1 to F12) it exercises. Add one row per scenario.

## Scenarios

| Scenario (file › test) | Use case | Features |
| --- | --- | --- |
| `sign-up-and-onboarding.scenario.ts` › a new student signs up, answers the onboarding questions and lands on the dashboard | UC-01 Sign up and onboard | F1 |
| `degree-audit.scenario.ts` › a student with no transcript opens the degree audit and sees what is still missing | UC-01 Sign up and onboard, UC-03 View degree audit | F1, F3 |

## Features (from the Vision)

| No. | Feature | Use cases | Covered by a scenario |
| --- | --- | --- | --- |
| F1 | Account and onboarding | UC-01, UC-13, UC-14 | yes |
| F2 | Transcript import | UC-02 | no |
| F3 | Degree audit dashboard | UC-03, UC-15 | yes |
| F4 | Curriculum explorer | UC-04 | no |
| F5 | Semester roadmap planner | UC-05 | no |
| F6 | AI plan generator | UC-07 | no (not built) |
| F7 | What-if simulator | UC-06 | no (not built) |
| F8 | AI academic advisor chat | UC-08 | no (not built) |
| F9 | Plan export and sharing | UC-09, UC-16 | no |
| F10 | Notifications | UC-12 | no |
| F11 | Quicklinks and guides | UC-10 | no |
| F12 | Curriculum administration | UC-11, UC-17, UC-18 | no |

## Functional coverage

```
feature coverage  = features with at least one passing scenario / features built
use-case coverage = use cases with at least one passing scenario / use cases built
```

"Built" follows the feature table in [README.md](../../../README.md#what-is-built): F6, F7 and F8 are not built, so the denominator is 9 features. Count a scenario only if it passed in the run whose figures you report.

Today: feature coverage = 2 / 9 = 22 %. Use-case coverage = 2 / 15 = 13 % (UC-01 and UC-03, out of the Vision's 18 use cases less UC-06, UC-07 and UC-08). The use-case specification also has UC-19 (grades and what each course still needs); it is deferred ([design-differences.md](../../../docs/analysis-and-design/design-differences.md)), so it is not counted until it is built.
