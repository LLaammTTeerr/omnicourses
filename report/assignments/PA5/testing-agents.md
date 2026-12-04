# Testing agents (PA5, issue #358)

An AI agent generates, runs and reports the unit tests of one component group. Every test uses synthetic data, mocks its dependencies, and covers normal, boundary and error cases. No existing test was changed or weakened.

Backend unit coverage (statements / branches / functions), from `npm run test -w src/backend`.

| PR group | Agent | Components | Specs | Before | After |
| --- | --- | --- | --- | --- | --- |
| Identity | Claude Code (Sonnet 5.5) | auth controller and decorators, account controller, export queries and purge timers, users controller and service, onboarding controller and service | new: `auth.controller`, `auth.decorators`, `account.controller`, `users.controller`, `onboarding.controller`; more cases in `account-export`, `account-purge.service`, `users.service`, `onboarding.service` | 82.16 / 81.34 / 77.27 | 83.03 / 81.84 / 78.99 |
| Planner and delivery | Claude Code (Sonnet 5.5) | plans controller and board previews, sharing controllers, transcript controller, notifications controller, rule engine standing | new: `plans.controller`, `transcript.controller`, `notifications.controller`; more cases in `sharing.controller`, `plans.service`, `rules.service` | 83.03 / 81.84 / 78.99 | 83.93 / 82.09 / 80.62 |
| Advisor, guides and calendar | Claude Code (Sonnet 5.5) | advisor consent service and controller (disconnect aborts the model call), audit controller, guides controller and service, academic calendar controller and service | new: `advisor-consent.service`, `advisor.controller`, `audit.controller`, `guides.controller`, `guides.service`, `academic-calendar.controller`; more cases in `academic-calendar.service` | 83.93 / 82.09 / 80.62 | 85.83 / 84.69 / 82.76 |
