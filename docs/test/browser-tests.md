# Browser tests

The frontend has a separate Vitest browser suite using Playwright in headless Chromium, Firefox and WebKit. These tests run Vue components in real browsers; the existing jsdom suite remains available through `npm test`.

## Run locally

Use the repository's Node and npm versions ([AGENTS.md, Stack](../../AGENTS.md#stack-pinned-exactly-do-not-use-ranges)). From the repository root:

```bash
npm ci
npm exec -w src/frontend -- playwright install chromium firefox webkit
npm run test:browser
```

Linux machines may also need browser system libraries. Install them with `npm exec -w src/frontend -- playwright install --with-deps chromium firefox webkit`. CI runs headlessly and uses `npm exec -w src/frontend -- playwright install --with-deps --only-shell chromium firefox webkit`, which skips the full Chromium download. Keep the full local installation above for visible-browser runs.

`npm run test:browser` runs every spec in all three engines, as CI does. For a quick run in one engine, name it as the project: `npm run test:browser -w src/frontend -- --project=chromium` (or `firefox`, `webkit`).

The browser command starts its own Vite server and exits after the tests finish. It needs no separately running frontend, backend or database. Rerun the browser installation after upgrading Playwright because the package pins the browser revision.

To inspect a run in a visible browser, use:

```bash
npm run test:browser -w src/frontend -- --browser.headless=false
```

## Scope and evidence

`src/frontend/src/App.browser.spec.ts` checks the mount point and module entry declared in `index.html`, then boots the actual `main.ts` at `/`. It asserts that `App.vue` supplies the header and main region containing the home heading and the sign-up link, and that the language button changes the header. Nothing is mocked; the app, Pinia and router are real. Cleanup unmounts the root, removes the container, and restores the original browser URL/state.

`src/frontend/src/views/HomeView.browser.spec.ts` mounts the home view with the real router and Pinia. In both languages it checks the headings, the links, and the three scenes as the reader scrolls, at 1280 and 360 px. It also checks the still version for reduced motion and for a short screen, that the pictured app is `inert`, that the first buttons leave the tab order once they scroll away, that a signed-in student is sent to the dashboard, and that the page asks the server for nothing.

`src/frontend/src/auth/SignIn.browser.spec.ts` runs the sign-in screen ([issue #13](https://github.com/LLaammTTeerr/omnicourses/issues/13), UC-01) inside the real app, router, auth store and `App.vue`, with synthetic accounts. It checks a valid sign-in, which stores the session and opens the dashboard; a wrong password, where the 401 shows "Email hoặc mật khẩu không đúng." and the student stays signed out with the email kept; and a 401 from a private page, which shows "Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại.", goes to sign-in with the page as the redirect, and comes back after signing in again. `Shell.browser.spec.ts` covers the redirect round trip and signing out.

These are browser tests with mocked HTTP. The HTML entry is checked as source; the suite does not navigate to a served or built `index.html`. It does not prove a deployed app, database connection or the real auth API works. The suite starts no backend, so the sign-in screen against the real auth API, with disposable synthetic accounts, is checked by hand on the server in the B1 acceptance run (UI-01a–p, carried to B1 in [test-cases-b1.md](test-cases-b1.md) §8), which records the tested commit. UI-01q runs this suite on the same commit.

## Adding tests and diagnosing failures

Place browser tests next to the feature as `*.browser.spec.ts`. `vite.config.ts` excludes that suffix from jsdom; `vitest.browser.config.ts` includes only that suffix. Use `page` from `vitest/browser` and awaited `expect.element(...)` assertions for asynchronous visible output. Keep network fixtures synthetic and clean up mounted DOM and spies after each test.

On a push to `main`, and on a run started by hand, the `browser` job of CI installs Chromium's headless shell, Firefox, WebKit and their Linux libraries, then runs `npm run test:browser`; a pull request does not run that job (ADR 0008, note of 2026-12-28). Failed assertions fail the job, and a production deploy waits for it. Vitest captures failure screenshots under `src/frontend/test-artifacts/browser`; CI uploads available screenshots as `browser-failures`. Startup failures may have no screenshot, so check the command log as well. Generated screenshots are ignored by Git.

The provider choice and alternatives are recorded in [ADR 0008](../analysis-and-design/adr/0008-browser-testing.md).

## Facts about the test environments

- 2026-11-26: jsdom has no `showModal`, no close watcher and no `scrollIntoView`. `ModalDialog.vue` sets the `open` attribute when `showModal` is missing. Specs close a dialog with `closeNatively` in `testing/fetch.ts`, and a scroll test adds `scrollIntoView` and removes it again.
- 2026-11-26: Node's `Blob` and jsdom's `Blob` are different classes, so a spec checks a file's content, not its class.
- 2026-11-26: Vitest does not load CSS, so a `?raw` import of a stylesheet is empty. `groups.spec.ts` reads `styles.css` from the disk.
- 2026-11-26: Font metrics differ between machines: CI measured a phone row at 275 to 279 px where a laptop measured less than 270 px. A size bound in a browser test leaves room for that. Before a long printed rule was cut to two lines, one group row was 448 px high in Vietnamese and 649 px in English; the bound in `Admin.browser.spec.ts` keeps it compact.
- 2026-11-26: In a jsdom spec, vue-router warns that `#group-%` is not a valid selector when it scrolls to such a hash. The warning comes from the router, not from the page under test.
- 2026-11-26: How many `cancel` events Chrome sends for Escape depends on the page's activation history, so a browser test counts the `close` events, not the `cancel` events.
- 2026-11-26: In a real browser, a mocked `fetch` answers after a task, not a microtask, so `flushPromises` returns before the page has drawn the answer. A browser test waits for what it checks with `vi.waitFor` (`Calendar.browser.spec.ts`).
- 2026-12-13: `forceColours(true)` from `testing/forced-colours.ts` turns on forced colours through a browser command in `vitest.browser.config.ts` that calls Playwright's `page.emulateMedia`; a spec turns it off after each test. Chromium and Firefox then report the forced colours in `getComputedStyle` and draw a transparent outline in a system colour. WebKit matches `(forced-colors: active)` but keeps the page's colours, so those specs skip WebKit.
- 2026-12-13: WebKit draws no box shadow on a native `<select>`, so a focused `.select` there changes only its border colour.
- 2026-12-13: After a click gives a control the focus, a key press makes it `:focus-visible` in Chromium and WebKit but not in Firefox, unless the focus moves. A spec that needs keyboard focus reaches the control with `userEvent.tab()`.
- 2026-12-14: `cdp()` from `vitest/browser` works only in Chromium. A spec changes the media type through `emulatePrint` in `testing/print-media.ts`, a browser command in `vitest.browser.config.ts` that calls Playwright's `page.emulateMedia`, as forced colours do.
- 2026-12-14: WebKit rounds a scroll position down to a whole pixel (`scrollTo` 91.92 scrolls to 91); Chromium and Firefox round it to the nearest pixel (92), and `offsetTop` rounds to the nearest. `router.browser.spec.ts` compares the scroll position with the element's exact top, rounded down or to the nearest pixel.
- 2026-12-14: Firefox scrolls a newly focused control into view only when less than about a line of it shows inside the scroll padding; Chromium and WebKit scroll it fully inside. At 360 × 780, Tab left a 32 px button that reached up to 12 px past the padding where it was, up to 7 px under the phone tab bar. `MobileBars.vue` scrolls the rest of the way when the Tab key comes up. WebKit sends `focusin` before it scrolls; Chromium and Firefox scroll first.
- 2026-12-14: On the guide list, WebKit took 100 to 300 ms to draw two frames on a shared 10-core Linux machine, against about 25 ms in Chromium and Firefox, and the busier the machine, the longer. The width walk in `Guides.browser.spec.ts` waits two frames at each of 93 widths: 9 to 30 s in WebKit against 3 to 4.5 s in Chromium. `vitest.browser.config.ts` gave WebKit three times the 15-second test timeout, as `playwright.config.ts` does for the system scenarios; since 2026-12-22 the timeout is 60 seconds in every engine.
- 2026-12-14: When a click attempt fails Playwright's checks (another element takes the pointer, the target moves), Playwright scrolls the target again before the next attempt: to the bottom of the view, then to the centre, then to the top. In CI, Firefox clicked the last guide on its third attempt, centred, 178 px above where the spec had read the scroll position, and the router rightly restored the position at the click. A spec that compares with the scroll position at a click reads it in a `click` listener on `window` in the capture phase, which runs before the page's own listeners. In WebKit a router link's listener can finish the whole navigation, scroll to the top included, before a later listener on the link runs.
- 2026-12-14: Vitest does not stop the body of a test that timed out. On a machine loaded by other test runs (load averages of 12 to 32 on 10 cores), the first Firefox width walk in `Guides.browser.spec.ts` passed 15 s and kept mounting shelves and resizing the viewport, so the next walks failed too: 24 shelf titles instead of 12, or a reserve read during another walk's resize. Read the first failure of such a run. `--project=<engine>` runs one engine at a time; each passed alone.
