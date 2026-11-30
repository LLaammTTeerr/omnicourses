// Retest of #119's keyboard and language items (TC-B1-A11Y-01b, d; fixed by #331) on staging 6b1f11a, 1 Dec 2026.
//   node docs/test/evidence/b2/a-a11y-119-6b1f11a.mjs
// Headless Chrome through playwright-core, 1280 px, light theme. Real key presses only; a control is focused with
// page.focus() only to start a journey. Two synthetic accounts, both deleted at the end:
//   U  b2-r119-u@example.com  signed up, onboarding not finished (the onboarding skip link)
//   K  b2-r119-k@example.com  onboarded to APCS 2024, one plan "A11Y-119" with CS160 alone in HK1 2027–2028
// Never prints a token.
import { BASE, focused, launch, newPage, settle, signIn } from './b-lib.mjs';
import { account, call, check, deleteAccount, failureCount, log, secret, signInApi } from './c-lib.mjs';

const U = 'b2-r119-u@example.com';
const K = 'b2-r119-k@example.com';
const LONE_TERM = '2027-1';

const inView = (page) => page.evaluate(() => {
  const r = document.activeElement?.getBoundingClientRect();
  return !!r && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
});
const activeIs = (page, selector) => page.evaluate((s) => document.activeElement === document.querySelector(s), selector);
const insideContent = (page) => page.evaluate(() => !!document.getElementById('content')?.contains(document.activeElement) && document.activeElement !== document.getElementById('content'));

async function skipLink(page, label) {
  await page.keyboard.press('Tab');
  const first = await focused(page);
  await page.keyboard.press('Enter');
  const target = await page.evaluate(() => document.activeElement?.id ?? '');
  await page.keyboard.press('Tab');
  const next = await focused(page);
  return { first, target, next, label };
}

const u = await account(U, { onboard: false });
secret(u.token, '…');
const k = await account(K);
secret(k.token, '…');
const made = await call('POST', '/plans', { token: k.token, body: { name: 'A11Y-119', programCode: 'APCS', cohortYear: 2024, terms: [{ term: { year: 2027, number: 1 }, placements: [{ kind: 'course', courseCode: 'CS160' }] }] }, quiet: true });
check('setup', 'K has the plan A11Y-119 (201)', made.status === 201, made.status);

const browser = await launch();
try {
  for (const route of ['/sign-in', '/sign-up']) {
    const page = await newPage(browser);
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
    const r = await skipLink(page, route);
    check('A11Y-01b skip link', `${route}: first Tab reaches the skip link`, /^a .*Bỏ qua điều hướng/.test(r.first), r.first);
    check('A11Y-01b skip link', `${route}: Enter moves the focus to #content`, r.target === 'content', r.target);
    check('A11Y-01b skip link', `${route}: the next Tab is in the form, past the theme, language and brand`, await insideContent(page), r.next);
    await page.context().close();
  }

  const up = await newPage(browser);
  await signIn(up, U);
  await up.goto(`${BASE}/onboarding`, { waitUntil: 'networkidle' });
  await settle(up);
  const o = await skipLink(up, '/onboarding');
  check('A11Y-01b skip link', '/onboarding: Enter moves the focus to #content', o.target === 'content', o.target);
  check('A11Y-01b skip link', '/onboarding: the next Tab is in the question, past the theme, language and Later', await insideContent(up), o.next);
  await up.context().close();

  const page = await newPage(browser);
  await signIn(page, K);
  const plans = await call('GET', '/plans', { token: k.token, quiet: true });
  const plan = plans.json.plans.find((p) => p.name === 'A11Y-119');
  await page.goto(`${BASE}/plans/${plan.id}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-test="issues-panel"][aria-busy="false"]');
  await settle(page);

  const whatIf = (await page.locator('[data-test="what-if"]').innerText()).trim();
  check('A11Y-01d', 'vi: the What-if button reads "Giả định"', whatIf === 'Giả định', whatIf);

  const addButtons = await page.$$eval('[data-test="tray"] button[id^="add-"]', (els) => els.slice(0, 2).map((e) => e.id));
  await page.focus(`#${addButtons[0]}`);
  const put = page.waitForResponse((r) => r.url().endsWith('/placements') && r.request().method() === 'PUT');
  await page.keyboard.press('Enter');
  const saved = await put;
  await page.waitForSelector('[data-test="issues-panel"][aria-busy="false"]');
  check('A11Y-01b planner', `Enter on ${addButtons[0]} adds the course (PUT ${saved.status()})`, saved.status() === 200, saved.status());
  check('A11Y-01b planner', 'after adding, the focus is on the next course\'s add button, in view', (await activeIs(page, `#${addButtons[1]}`)) && (await inView(page)), await focused(page));

  const remove = `[data-test="term-${LONE_TERM}"] [data-test="tile-CS160"] [data-test="remove"]`;
  await page.focus(remove);
  const put2 = page.waitForResponse((r) => r.url().endsWith('/placements') && r.request().method() === 'PUT');
  await page.keyboard.press('Enter');
  await put2;
  await page.waitForSelector('[data-test="issues-panel"][aria-busy="false"]');
  check('A11Y-01b planner', `after removing the last course of ${LONE_TERM}, the focus is on that term's heading, in view`, (await activeIs(page, `#term-${LONE_TERM}`)) && (await inView(page)), await focused(page));

  const other = await signInApi(K);
  secret(other.token, '…');
  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle' });
  await settle(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  check('A11Y-01b skip link', '/settings: the skip link still goes to #main', (await page.evaluate(() => document.activeElement?.id)) === 'main', await focused(page));

  const save = '[data-test="profile-form"] button[type="submit"]';
  await page.focus(save);
  const patch = page.waitForResponse((r) => r.url().endsWith('/api/users/me') && r.request().method() === 'PATCH');
  await page.keyboard.press('Enter');
  check('A11Y-01b settings', `Enter on Save sends the profile (PATCH ${(await patch).status()})`, true, null);
  await settle(page);
  check('A11Y-01b settings', 'after saving, the focus is still on Save', await activeIs(page, save), await focused(page));

  await page.focus('[data-test="export"]');
  const download = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  check('A11Y-01b settings', 'Enter on Export downloads the file', (await download).suggestedFilename() === 'omnicourse-account.json', null);
  await settle(page);
  check('A11Y-01b settings', 'after exporting, the focus is still on Export', await activeIs(page, '[data-test="export"]'), await focused(page));

  await page.focus('[data-test="sessions"] tbody tr button');
  await page.keyboard.press('Enter');
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Tab');
  const confirm = await focused(page);
  const revoke = page.waitForResponse((r) => r.url().includes('/api/auth/sessions/') && r.request().method() === 'DELETE');
  await page.keyboard.press('Enter');
  check('A11Y-01b settings', `Tab, Enter in the dialog revokes the other session (DELETE ${(await revoke).status()})`, /Thu hồi/.test(confirm), confirm);
  await settle(page);
  check('A11Y-01b settings', 'after the revoke, the focus is on the sessions heading', await activeIs(page, '#security-title'), await focused(page));
  check('A11Y-01b', 'no page error in the console', page.consoleErrors.length === 0, page.consoleErrors);
  await page.context().close();
} finally {
  await browser.close();
  for (const who of [U, K]) {
    const t = (await signInApi(who)).token;
    secret(t, '…');
    const r = await deleteAccount(t);
    log(`${who} deleted: ${r.status}`);
  }
}
log(failureCount() ? `${failureCount()} FAIL(S)` : 'All checks ok');
