# ADR 0024: Accessibility checks in the system scenarios

- Status: proposed
- Date: 2026-12-12
- Deciders: Hoà (frontend) and Triết (system coverage)
- Reviewers: Dũng (backend)

## Context

The Vision asks for WCAG 2.1 AA. Nothing checks it: the unit, browser and system tests assert behaviour, not accessibility.

On 12 December 2026 two sweeps scanned the running app with axe-core 4.14.1, against axe's `wcag2a`, `wcag2aa`, `wcag21a` and `wcag21aa` rules, in Chromium. They drove the app through the system suite's own launcher, fixtures and sign-in helpers ([ADR 0021](0021-system-tests-and-coverage-of-the-running-app.md)).

- The first scanned 36 screens at 360 and 1280 px, in light and dark, plus the dashboard in Vietnamese: 146 scans in 5.3 minutes.
- The second scanned 58 more screens and states, mostly dialogs, errors and screens with data, at the same four variants plus 1280 px light in Vietnamese: 290 scans in 11.5 minutes.

Together: 94 screens and dialogs, 436 scans, **304 violations on `main`** (`aca27e5`). All are `serious`. 282 are `label-content-name-mismatch` (WCAG 2.5.3 Label in Name): the short language button, the curriculum banner buttons, the requirement group's Open button, the dashboard's current term. 18 are `color-contrast` on the calendar, and 4 are `scrollable-region-focusable` on an empty calendar week. #552 and #555 fix all 304: with both merged, the two sweeps find none.

The sweeps assert nothing, so the next regression would go unseen. #550 runs the Chromium system scenarios on every pull request (about 4.3 minutes today), so a scenario added to the suite runs there too.

## Decisions

| Decision | Alternatives considered | Evidence |
| --- | --- | --- |
| **A system scenario, `src/frontend/system/accessibility.scenario.ts`, scans every screen and dialog of both sweeps and fails on any violation.** It uses the suite's fixtures, sign-in helpers and private database, so it runs wherever the system scenarios run. | A separate tool and job (Lighthouse CI, pa11y): see below. | The sweeps already ran this way, unchanged, against the suite's launcher. |
| **Rules:** axe's `wcag2a`, `wcag2aa`, `wcag21a` and `wcag21aa` tags, every violation fails, whatever its impact. No rule is disabled. *Since 13 December 2026 also eight best-practice rules on headings, roles and landmarks, by id: see the note of that date.* | Failing only on `serious` and `critical`: every violation found on 12 December was `serious`, so the cut would let none through today and would hide the next `moderate` one. | The sweeps' counts above. |
| **Variants:** each English screen once at 1280 px light, once at 1280 px dark and once at 360 px light; the dashboard and the calendar month view also at 1280 px light in Vietnamese. 93 English screens (the sweeps' 94, with the admin calendar once, since the seed below gives both of its sweep states events) and 2 Vietnamese ones: 281 scans. | All four width and theme pairs on every screen, plus Vietnamese everywhere (436 scans): about three times the time. | The sweeps on `main`: every distinct English violation (screen, rule and element, 90 of them) showed up in these three variants; 360 px dark found no element the others missed. Vietnamese found new elements on two screens only: the dashboard and the calendar month view. |
| **One load per screen.** The scenario opens a screen and its state once, at 1280 px, then switches the theme by setting `data-theme` on `<html>` (what the theme store does) and narrows the viewport, waiting for running CSS transitions to finish before each scan. | A fresh load per variant, as the sweeps did: the load and the steps that open a dialog cost more than the scan. | On `main` the scenario found 179 violation nodes where the sweeps, in the same variants, found 178: one load per screen loses nothing. Its 8 tests take 6.5 minutes of worker time instead of the sweeps' 16.8. |
| **Each screen names its landmark.** Before it opens a dialog or scans, the scenario asserts the page is still at the screen's address (or the one the screen's steps lead to) and shows a landmark that only the loaded screen shows (a plan card or the empty list, the sessions table), with no alert on the page. A heading serves only where no load failure also shows it. | Waiting for the network only: a redirect to sign-in or an error page would be scanned and pass in place of the screen. The page heading alone: most screens keep it above their retry alert when their data fails to load. | The scenario's first tests point the dashboard at a signed-out session, an unknown guide, and the plan list at a `GET /plans` that answers 503; each check must fail. Without the landmark the redirect passed, and with the heading as the plan list's landmark the 503 page passed (both reported by Hoà on #559). |
| **Chromium only**, through `test.skip` on the other two projects. | Every browser project: three times the scans. axe reads the DOM, the accessibility names and the computed styles, which do not differ by engine for these rules. | #550 runs Chromium only. |
| **axe-core 4.14.1** as an exact dev dependency of `src/frontend`, injected into the page with `page.addScriptTag({ content: axe.source })` and run with `axe.run`. | `@axe-core/playwright`: a wrapper around the same engine, one more package to pin, and its builder adds nothing the scenario needs. | axe-core: license MPL-2.0 (a dev dependency; it never ships in the app bundle), no dependencies, no install script, one entry added to `package-lock.json`. `npm audit` before and after: 20 advisories (16 moderate, 4 high), unchanged. |
| **Readable failures:** each scan is one soft assertion named after the screen and the variant (`plan share dialog, 360 px, light, en`), whose received value lists one line per element: rule id, impact and target selector. | One assertion per test: the first failure would hide the rest of the screens. | On `main`: 8 tests fail, 123 of 281 scans, 179 lines (163 `label-content-name-mismatch`, 13 `color-contrast`, 3 `scrollable-region-focusable`), for example `sign-in, 360 px, light, en` → `label-content-name-mismatch (serious): .lang-btn`. |
| **Calendar data:** the scenario seeds synthetic academic-calendar events for APCS (titles start with `PA5 a11y`) once, under a PostgreSQL advisory lock, before each test; the calendar and dashboard screens show events, and one screen moves three weeks ahead to scan a week without any. | No events: the month view, the event details and the admin calendar dialogs would go unscanned. | No other scenario reads the calendar. No seeded event starts today or in seven days, so the notification schedule creates no notification for another scenario's student. |

## Alternatives rejected

- **`@axe-core/playwright`.** The same engine behind a builder API. Injecting `axe.source` is two lines, and one dependency is easier to review and update than two.
- **Lighthouse CI.** It audits one URL at a time from a cold load, so it cannot reach a dialog or a signed-in state without its own scripting. It runs a subset of axe, and adds a Chrome launcher and a server or storage for reports.
- **pa11y (or pa11y-ci).** It drives its own Puppeteer browser, a second browser stack next to Playwright, and needs its own sign-in and fixture steps. Its default runner (HTML_CodeSniffer) differs from axe; with the axe runner it adds nothing over axe itself.
- **The full sweep on every PR** (94 screens, 436 scans, 16.8 minutes in one worker). It would more than double the System job for findings the chosen variants already catch.
- **Manual checks only.** They found nothing before the sweeps did, and a check nobody runs cannot stop a regression.

## Consequences

- About 3 minutes more for the Chromium system run. Measured on 12 December 2026 on a shared 10-core Linux machine, with the suite's 2 workers, on `main` with #552 and #555 merged: 4.6 minutes without the scenario (108 tests), 7.3 minutes with it (116 tests), so 2.7 minutes added. The scenario alone, with the build and boot: 3.0 minutes.
- One dev dependency, `axe-core` 4.14.1, in `src/frontend`. Nothing ships to production.
- The scenario fails on `main` until #552 and #555 are merged, so it merges after them, and after #550, which runs it in CI. Until #550 is a required check, a failure blocks nothing by itself; it shows on the PR.
- A new screen or dialog needs a line in the scenario, with a landmark of its loaded state, to be checked. A screen left out is not checked.
- axe checks what a machine can decide. It cannot judge screen-reader behaviour (what is announced and when, focus order after an action), whether wording is clear, or whether an error message helps: the admin forms' API-worded errors (#556, WCAG 3.3.3) pass axe. Manual checks with a screen reader and the keyboard stay, before a release and for each new screen.
- When axe-core is updated, new rules may fail screens that passed. Update it on its own PR, with the fixes or a decision for each new finding.

## Notes

- 2026-12-13 (#654; written up by an agent in the PR that fixes the issue's first section): **the scenario also runs eight of axe's best-practice rules, by id.** They are `heading-order`, `aria-allowed-role`, `empty-heading`, `landmark-one-main`, `landmark-unique`, `landmark-no-duplicate-banner`, `landmark-no-duplicate-main` and `landmark-no-duplicate-contentinfo` (`BEST_PRACTICE_RULES`). `scan` turns them on with axe's `rules` option beside the four WCAG tags, in the same run; axe throws on an unknown rule id, so a misspelt one fails every scan instead of checking nothing. They are named one by one rather than through the `best-practice` tag, so an axe-core update adds no rule by itself. Every finding still fails, whatever its impact (`heading-order` is `moderate`, `aria-allowed-role` `minor`).
  - On `main` (`9a28db8`) the scenario with the whole `best-practice` tag failed 9 of its 290 scans, with 12 findings, all from the first two rules: `heading-order` on the audit and on a shared plan, `aria-allowed-role` on the term rows of the plan editor and the shared plan. With the fixes for #654 the whole tag finds nothing in any of the 290 scans, and the scenario passes with the eight rules.
  - Left out, although they pass on every state the scenario scans: `page-has-heading-one`, `region` and `skip-link`, which fail in loading, failure and first-load states that #654 keeps open, and the rest of the `best-practice` tag, which waits for its own decision.
  - Also left out: `landmark-complementary-is-top-level`. axe-core 4.14.1 ships it deprecated (tag `deprecated`, off by default, outside the whole-tag run above). It flags the guide page's `aside` inside its `article` at every variant, on `main` and with this change, although HTML-AAM maps an `aside` inside a sectioning element and without a name to `generic`, not to a landmark.
- 2026-12-14 (#678): **the Pixel 7 project runs it too.** The skip reads `browserName`, and ADR 0021's `phone-chromium` project is Chromium, so a full local run scans every screen twice: in `chromium` and in `phone-chromium`. The second pass is not a copy: the emulated phone keeps `(hover: none)` and `(pointer: coarse)` at both widths, which turn on touch-only CSS (ADR 0021, note of 2026-12-14). On 14 December it passed in both, in 5.8 minutes of worker time in `phone-chromium` and 5.9 in `chromium`. CI's System job runs `chromium` and, since 19 December 2026, `phone-chromium` (ADR 0021, note of 2026-12-19).
