# ADR 0008: Real-browser test provider

- Status: accepted (2026-11-27, Lâm)
- Date: 2026-10-29
- Deciders: Thắng (test automation), Lâm (Project Lead)
- Reviewer: Hoà (frontend)

## Context

The Sprint 2 automation work requires Vitest browser mode. The existing frontend suite runs in jsdom, which does not launch a browser. The home view can demonstrate the harness now; the real-API sign-in journey depends on the screens in [issue #13](https://github.com/LLaammTTeerr/omnicourses/issues/13).

## Decisions

| Decision | Alternatives considered | Evidence |
| --- | --- | --- |
| Use `@vitest/browser-playwright` 5.0.4 with `playwright` 1.64.1 and headless Chromium. *Since 14 December 2026 also Firefox and WebKit ([note](#notes)).* | Preview cannot provide unattended headless CI. WebdriverIO is supported but introduces a driver workflow the project does not otherwise use. A separate Playwright Test runner duplicates the required Vitest runner. | [Vitest browser installation and provider guidance](https://vitest.dev/guide/browser/) recommends Playwright for CI. Registry metadata for the selected provider requires Vitest 5.0.4; Playwright 1.64.1 supports Node >=20, including the pinned Node 22.22.1. |
| Use a separate browser config and explicit `test:browser` command. | Migrating every component test to a browser adds browser installation and launch requirements to ordinary unit-test runs. | `vite.config.ts` excludes `*.browser.spec.ts`, while `vitest.browser.config.ts` selects only that suffix; CI runs both suites. |
| Reuse Vue Test Utils for mounting and use Vitest's browser DOM assertions. | Adding another Vue renderer is unnecessary for mounting the existing home view. | `HomeView.browser.spec.ts` exercises the existing view, component and health API helper in Chromium. |
| Use controlled HTTP responses for the initial smoke suite. | Waiting for sign-in blocks harness preparation; claiming a mocked test is end-to-end acceptance would overstate its evidence. | The smoke suite checks loading, success, degraded health, HTTP failure and network failure. The real-API sign-in journey remains explicitly pending in the browser test guide. |

## Consequences

Browser installation is required locally and in CI. CI installs Chromium's headless shell with `--only-shell`, Firefox and WebKit; the local instructions retain full Chromium for visible-browser runs. Playwright upgrades require installing its matching browser revision. Failed browser assertions fail the existing frontend CI job; failure screenshots are retained as a CI artifact when available. The app boot smoke test checks the HTML entry declaration, real entry module, app shell and home route; the component tests cover health-response states. Only Chromium was covered at first, and Firefox and WebKit since 14 December 2026. WebKit on Linux is not Safari on macOS or iOS, and the suite does not claim B0 sign-in acceptance.

## Notes

- 2026-12-14 (#677): **three engines.** The Vision's compatibility requirement names Chrome, Edge, Firefox and Safari, and the system scenarios run in all three engines since #400 ([ADR 0021](0021-system-tests-and-coverage-of-the-running-app.md)), but the browser specs ran in Chromium only. A spec written for a WebKit-only finding, such as the settings User ID under the phone tabs (#646, `Settings.browser.spec.ts`), could not fail in CI. `vitest.browser.config.ts` now runs every spec in `chromium`, `firefox` and `webkit`, and `--project=chromium` runs one engine.
  - The first run, on `main` at f1f7f00f: Chromium passed 149 of 149, Firefox failed 3, and WebKit failed 3 and skipped 8 (the forced-colours specs, whose colours WebKit does not draw). Four failures were the print specs' `cdp()`, which only Chromium has; they emulate print through Playwright now.
  - Firefox found an app defect. It scrolls a newly focused control only when less than about a line of it shows inside the scroll padding, so Tab left a calendar Edit button 1 px under the phone tab bar (bottom 687.33, bar top 686.37) and its focus ring 5 px. `MobileBars.vue` scrolls the rest of the way when the Tab key comes up. A new spec puts a button 4 px under the bar; without the fix it fails in Firefox.
  - WebKit rounds a scroll position down to a whole pixel: `#main` starts at 91.92 px, and WebKit scrolls to 91 where Chromium and Firefox scroll to 92. The router spec accepts those two roundings of the exact top and no other.
  - WebKit draws frames slower: two frames on the guide list took 100 to 300 ms against about 25 ms in Chromium and Firefox, and the 93-width walk in `Guides.browser.spec.ts` took 9 to 30 s on a shared machine. WebKit gets three times the 15-second test timeout, the factor #562 gave the system scenarios.
  - The first CI run failed one Firefox spec once: Playwright clicked the last guide on its third attempt, after scrolling it to the centre, and the spec compared the restored scroll position with one it had read before the click. The spec reads it at the click now.
  - Cost in CI, over three runs: the browser step went from 31 to 34 s to 74 to 111 s, the browser install from 15 to 24 s to 29 to 47 s, and the frontend job from 144 to 188 s to 179 to 287 s. The slowest run had a slow runner throughout: its jsdom tests took 85 s against about 50 s. On it, WebKit's minimum-font-size walk in `Guides.browser.spec.ts` took 19.2 and 22.0 s, which the 45-second budget allows and 15 s would not, and Firefox's width walks took up to 9.3 s.
  - On the shared 10-core machine where this was measured, at load averages of 12 to 32, a three-engine run took 75 to 117 s and a Chromium run 38 to 41 s. At that load the first Firefox width walk passed its 15 s, and each engine passed when run alone.
- 2026-12-28 (#857): **on `main`, not on the pull request.** The install and the three-engine run took 158 to 198 s of the `frontend` job's 4.3 to 5.9 minutes. Lâm, the Project Lead, decided on 28 December that a pull request runs unit tests only, so both steps moved to a `browser` job of `CI`, which does not run on a `pull_request` event; it runs on a push to `main` and on a run started by hand (`gh workflow run ci.yml --ref <branch>`).
  - What moves after the merge: of the 12 pull request runs whose browser step failed between 10 and 28 December, Firefox failed alone in 4 and WebKit alone in 3. Such a failure now shows on `main`, where it stops the production deploy of that push until it is fixed or rerun.
- 2026-12-29: **on the pull request again** ([ADR 0021](0021-system-tests-and-coverage-of-the-running-app.md), note of the same day). The `browser` job runs on every pull request and every push to `main`, and the required `frontend` check waits for it.
