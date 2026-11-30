// TC-B1-USER-01k as rewritten in B1 cases 0.13 (#115, decision (a)), on staging 6b1f11a, 1 Dec 2026.
//   node docs/test/evidence/b2/a-user-01k-013-6b1f11a.mjs
// Headless Chrome through playwright-core, 1280 px, Vietnamese, light. One synthetic account, b2-r115@example.com,
// signed up through the API with onboarding not finished, deleted at the end. Never prints a token.
import { BASE, launch, newPage, settle, signIn, where } from './b-lib.mjs';
import { account, call, check, deleteAccount, failureCount, log, secret, signInApi } from './c-lib.mjs';

const ID = 'USER-01k';
const R = 'b2-r115@example.com';
const BEACON = 'static.cloudflareinsights.com';
const question = (page) => page.waitForSelector('[data-test^="program-"]', { timeout: 15000 });

const r = await account(R, { onboard: false });
secret(r.token, '…');
const browser = await launch();
try {
  const page = await newPage(browser);
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes(BEACON)) consoleErrors.push(m.text()); });
  await signIn(page, R);
  await question(page);
  check(ID, 'after sign-in, onboarding opens at the program question', where(page).startsWith('/onboarding'), where(page));

  const cards = await page.$$eval('[data-test^="program-"]', (els) => els.map((e) => e.innerText.trim().split('\n')[0]));
  const list = page.locator('[data-test="not-offered"]');
  await list.locator('summary').click();
  const summary = (await list.locator('summary').innerText()).trim();
  const names = await list.locator('li').count();
  const choosable = await list.locator('button, input, a, [role="option"], [role="radio"]').count();
  const note = (await page.locator('.wizard-step p.small').innerText()).trim();
  check(ID, 'the programs of this release are cards', cards.length > 0, cards);
  check(ID, 'the others are in a collapsed list "n chương trình khác chưa hỗ trợ trong bản này"', /^\d+ chương trình khác chưa hỗ trợ trong bản này$/.test(summary) && names > 0, `${summary}; ${names} names`);
  check(ID, 'no name in that list can be chosen', choosable === 0, `${choosable} controls`);
  check(ID, 'the note says only the listed programs are in this release, the others once their data is checked', /chỉ có .*chương trình khác sẽ có khi dữ liệu được kiểm tra xong/.test(note), note);

  await page.locator('[data-test="later"]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/onboarding'), { timeout: 10000 }).catch(() => {});
  await settle(page);
  check(ID, '"Làm sau" goes to the home page', where(page) === '/', where(page));

  const answers = await call('GET', '/users/me/onboarding', { token: r.token });
  check(ID, 'no program is saved: program null, finished false', answers.status === 200 && answers.json.program === null && answers.json.finished === false, answers.json);

  await page.goto(`${BASE}/guides`, { waitUntil: 'networkidle' });
  await settle(page);
  check(ID, 'Guides open normally', where(page) === '/guides' && (await page.locator('[data-test^="guide-"]').count()) > 0, `${where(page)}, ${await page.locator('[data-test^="guide-"]').count()} guides`);

  for (const route of ['/dashboard', '/audit']) {
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
    await question(page);
    check(ID, `${route} opens onboarding at the program question instead`, where(page) === `/onboarding?redirect=${route}`, where(page));
  }

  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle' });
  await settle(page);
  const body = await page.locator('main').innerText();
  const next = await page.locator('main a', { hasText: 'Làm tiếp' }).getAttribute('href').catch(() => null);
  check(ID, '/settings opens and says "Bạn chưa xong phần bắt đầu." with a "Làm tiếp" link to onboarding', where(page) === '/settings' && body.includes('Bạn chưa xong phần bắt đầu.') && /^\/onboarding/.test(next ?? ''), `${where(page)}; link ${next}`);

  const audit = await call('GET', '/users/me/audit', { token: r.token });
  check(ID, 'the audit answers 409 onboarding_required', audit.status === 409 && audit.json?.code === 'onboarding_required', audit.status);
  check(ID, 'no error on screen or in the console (the Cloudflare beacon refused by the CSP left out)', consoleErrors.length === 0 && page.consoleErrors.length === 0, [...consoleErrors, ...page.consoleErrors]);
  await page.context().close();

  const again = await newPage(browser);
  await signIn(again, R);
  await question(again);
  check(ID, 'after signing in again, onboarding opens', where(again).startsWith('/onboarding'), where(again));
  await again.context().close();
} finally {
  await browser.close();
  const t = (await signInApi(R)).token;
  secret(t, '…');
  log(`${R} deleted: ${(await deleteAccount(t)).status}`);
}
log(failureCount() ? `${failureCount()} FAIL(S)` : 'All checks ok');
