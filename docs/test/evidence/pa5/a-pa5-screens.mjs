// PA5 manual test run, screen part (#359). Drives Chrome (playwright-core, headless) through the screen cases of
// report/assignments/PA5/TestCases.tex on staging, in English at 1280 px unless a case says otherwise, and writes one
// line per case to a-pa5-screens-results-<RUN>.json. Synthetic @example.com accounts only; tokens are never printed.
// Usage: RUN=r1 node docs/test/evidence/pa5/a-pa5-screens.mjs > docs/test/evidence/pa5/a-pa5-screens-output-r1.txt
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { BASE, PASSWORD, launch, newPage, signIn, settle, goto, mark, sent, fmt, pageToken, where, sleep } from '../b2/b-lib.mjs';
import { call, account, signInApi, PROGRAM } from '../b2/c-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const RUN = process.env.RUN || 'r1';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const mail = (who) => `pa5-${RUN}-${who}@example.com`;
const results = [];
function record(id, ok, actual) {
  results.push({ id, status: ok ? 'Passed' : 'Failed', actual, at: new Date().toISOString() });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id}: ${actual}`);
  writeFileSync(path.join(here, `a-pa5-screens-results-${RUN}.json`), JSON.stringify(results, null, 2));
}
const shot = (page, name) => page.screenshot({ path: path.join(here, 'shots', `${name}-${RUN}.png`) });
const text = async (loc) => ((await loc.innerText().catch(() => '')) || '').trim();
const visibleErrors = (page) => page.locator('.field-error, [role="alert"]').evaluateAll((els) => els.filter((e) => e.offsetParent !== null).map((e) => e.innerText.trim()).filter(Boolean));
async function choose(page, trigger, label) {
  await trigger.click();
  const list = page.locator(`#${await trigger.getAttribute('aria-controls')}`);
  await list.locator('[role="option"]', { hasText: label }).first().click();
}
const row = (courseCode, credits, grade, year, number, result = 'graded') => ({ courseCode, courseName: `Học phần ${courseCode}`, credits, result, grade, term: { year, number } });

const browser = await launch();
const en = () => newPage(browser, { lang: 'en' });

const cases = {
  async signUpErrors() {
    const page = await en();
    await goto(page, '/sign-up');
    const m = mark(page);
    await page.click('button[type=submit]');
    await sleep(300);
    const empty = await visibleErrors(page);
    await page.fill('#sign-up-displayName', 'PA5 Screen');
    await page.fill('#sign-up-email', mail('ui01c'));
    await page.fill('#sign-up-password', 'abcdefghi');
    await page.check('#sign-up-consent');
    await page.click('button[type=submit]');
    await sleep(300);
    const pw = await text(page.locator('#sign-up-password-error'));
    const posts = sent(page, m, { writes: true });
    await shot(page, 'ui-01c-sign-up-errors');
    record('TC-B0-UI-01c', empty.length >= 3 && /more character/.test(pw) && posts.length === 0, `empty form: ${empty.length} messages (${empty.join(' | ')}); 9-character password: "${pw}"; requests sent: ${fmt(posts)}`);
    await page.context().close();
  },

  async onboarding() {
    const page = await en();
    await goto(page, '/sign-up');
    await page.fill('#sign-up-displayName', 'PA5 Onboarding');
    await page.fill('#sign-up-email', mail('ui-onb'));
    await page.fill('#sign-up-password', PASSWORD);
    await page.check('#sign-up-consent');
    const [res] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/api/auth/sign-up')), page.click('button[type=submit]')]);
    await page.locator('[data-test="program-APCS"]').waitFor({ timeout: 15000 });
    const start = where(page);
    await page.click('[data-test="program-APCS"]');
    await page.click('button[type=submit]');
    await page.locator('[data-test="cohort-2024"]').waitFor();
    await page.click('[data-test="cohort-2024"]');
    await page.click('button[type=submit]');
    await page.locator('#onboarding-graduation').waitFor();
    await page.click('button[type=submit]');
    await page.locator('#onboarding-credits').waitFor();
    await page.click('button[type=submit]');
    await page.waitForURL(/dashboard/, { timeout: 15000 }).catch(() => {});
    await settle(page);
    const finished = where(page);
    await page.reload({ waitUntil: 'networkidle' });
    await settle(page);
    const answers = (await call('GET', '/users/me/onboarding', { token: await pageToken(page), quiet: true })).json;
    await shot(page, 'user-01c-dashboard');
    record('TC-B1-USER-01c', res.status() === 201 && start.startsWith('/onboarding') && finished === '/dashboard' && where(page) === '/dashboard' && answers?.program === 'APCS' && answers?.cohort === 2024 && answers?.targetGraduationTerm === null && answers?.creditsPerTerm === null && answers?.internshipTerm === null,
      `sign-up ${res.status()}, onboarding at ${start}; Finish → ${finished}; after reload ${where(page)}; saved ${JSON.stringify(answers)}`);
    await page.context().close();
  },

  async signIn() {
    const page = await en();
    await goto(page, '/sign-in');
    await page.fill('#sign-in-email', mail('ui-onb'));
    await page.fill('#sign-in-password', 'wrong password 123');
    const [r] = await Promise.all([page.waitForResponse((x) => x.url().endsWith('/api/auth/sign-in')), page.click('button[type=submit]')]);
    await sleep(400);
    const msg = (await visibleErrors(page)).join(' | ');
    const usable = (await page.locator('#sign-in-password').isEnabled()) && (await page.locator('button[type=submit]').isEnabled());
    record('TC-B0-UI-01f', r.status() === 401 && /email or password/i.test(msg) && usable, `${r.status()}; message "${msg}"; form still usable: ${usable}`);

    await signIn(page, mail('ui-onb'));
    const before = where(page);
    const m = mark(page);
    await page.reload({ waitUntil: 'networkidle' });
    await settle(page);
    const refresh = sent(page, m).filter((x) => x.path === '/api/auth/refresh');
    record('TC-B0-UI-01h', before === where(page) && !where(page).startsWith('/sign-in') && refresh.length === 1 && refresh[0].status === 200, `before ${before}, after reload ${where(page)}; refresh requests: ${fmt(refresh)}`);
    await page.context().close();
  },

  async transcript() {
    const { token } = await account(mail('ui-trn'));
    void token;
    const page = await en();
    await signIn(page, mail('ui-trn'));
    await goto(page, '/transcript');
    await page.click('#add-row');
    const r0 = page.locator('[data-test="row-0"]');
    const cell = (label) => r0.locator(`[aria-label^="${label}, row 1"]`);
    await choose(page, cell('Term'), 'Term 1 2024–2025');
    await cell('Code').fill('CS160');
    await page.keyboard.press('Tab');
    await sleep(300);
    const disabledBefore = await page.locator('.head-actions button.primary').isDisabled();
    const problems = await text(page.locator('[data-test="problems-0"]'));
    await choose(page, cell('Result'), 'Graded');
    await cell('Grade (out of 10)').fill('8');
    await sleep(300);
    record('TC-B2-TRN-01b', disabledBefore && problems.length > 0, `row with a term and a code but no result: "${problems}"; Save disabled: ${disabledBefore}`);
    const m = mark(page);
    await page.locator('.head-actions button.primary').click();
    await settle(page, 800);
    const puts = sent(page, m, { writes: true });
    const rows = (await call('GET', '/users/me/transcript', { token: await pageToken(page), quiet: true })).json?.rows ?? [];
    await shot(page, 'trn-01a-saved');
    record('TC-B2-TRN-01a', puts.length === 1 && puts[0].status === 200 && rows.length === 1 && rows[0].courseCode === 'CS160' && rows[0].grade === 8,
      `requests: ${fmt(puts)}; API holds ${rows.length} row: ${rows.map((x) => `${x.courseCode} ${x.credits} cr ${x.result} ${x.grade} ${x.term.year}/${x.term.number}`).join('')}`);

    await page.click('[data-test="open-paste"]');
    const paste = 'HK1 2024-2025\tCS163\tData Structures\t4\t8.0\nHK1 2024-2025\tMTH251\tCalculus I\t4\t7.5\nthis line is wrong\nHK2 2024-2025\tCS201\tSoftware Engineering\t4\t9.0\n';
    await page.locator('[data-test="paste-input"]').fill(paste);
    await sleep(600);
    const preview = await page.locator('[data-test="paste-preview-row"]').count();
    const errs = await page.locator('[data-test="paste-error"]').evaluateAll((l) => l.map((e) => e.innerText.trim()));
    const m2 = mark(page);
    await shot(page, 'trn-01f-paste');
    record('TC-B2-TRN-01f', preview === 3 && errs.length === 1 && /3/.test(errs[0]) && sent(page, m2, { writes: true }).length === 0,
      `preview rows ${preview}; errors: ${errs.join(' | ')}; nothing sent while pasting`);
    await page.click('[data-test="paste-cancel"]');
    await page.context().close();
  },

  async audit() {
    const { token } = await account(mail('ui-aud'));
    await call('PUT', '/users/me/transcript', { token, body: { rows: [row('CS160', 4, 7.0, 2024, 1), row('CS163', 4, 8.0, 2024, 2)] }, quiet: true });
    const api = (await call('GET', '/users/me/audit', { token, quiet: true })).json;
    const page = await en();
    await signIn(page, mail('ui-aud'));
    await goto(page, '/audit');
    const body = await text(page.locator('main'));
    await shot(page, 'uc03-audit');
    record('TC-PA5-UC03-1', /\b8\b/.test(body) && /163/.test(body) && /7\.5/.test(body) && api?.credits?.accumulated === 8 && api?.gpa?.average === 7.5,
      `API: ${api?.credits?.accumulated} of ${api?.credits?.totalRequired} credits, average ${api?.gpa?.average}; screen shows 8, 163 and 7.5: ${/\b8\b/.test(body)}, ${/163/.test(body)}, ${/7\.5/.test(body)}`);
    await page.context().close();
  },

  async explorer() {
    const { token } = await account(mail('ui-exp'));
    await call('PUT', '/users/me/transcript', { token, body: { rows: [row('CS160', 4, 8.0, 2024, 1), row('CS163', 4, null, 2025, 1, 'in_progress'), row('CS201', 4, 3.0, 2024, 2)] }, quiet: true });
    const page = await en();
    await signIn(page, mail('ui-exp'));
    await goto(page, '/explorer');
    const groups = await page.locator('[data-test="group"]').count();
    await page.locator('input[type=search]').fill('cau truc du lieu');
    await sleep(400);
    const found = await page.locator('[data-test^="course-"]').evaluateAll((els) => els.map((e) => e.dataset.test));
    await page.click('[data-test="course-CS163"]');
    await sleep(400);
    const drawer = page.locator('.drawer');
    const drawerText = await text(drawer);
    await shot(page, 'acad-01g-drawer');
    record('TC-B1-ACAD-01g', groups === 8 && found.includes('course-CS163') && /CS163/.test(drawerText) && /Data Structures|Cấu trúc dữ liệu/.test(drawerText),
      `${groups} groups; search "cau truc du lieu" shows ${found.join(', ')}; drawer: "${drawerText.replace(/\s+/g, ' ').slice(0, 160)}"`);
    await page.keyboard.press('Escape');
    await page.locator('input[type=search]').fill('zzzz no such course');
    await sleep(400);
    const none = await text(page.locator('.card.empty'));
    await page.locator('input[type=search]').fill('');
    await sleep(400);
    const back = await page.locator('[data-test="group"]').count();
    record('TC-PA4-UC04-2', /match/i.test(none) && back === 8, `no-match message "${none.replace(/\s+/g, ' ')}"; cleared: ${back} groups back`);

    await page.click('[data-test="course-CS469"]');
    await sleep(400);
    const unlocks = await text(page.locator('[data-test="unlocks"]'));
    const planLink = await page.locator('[data-test="open-planner"]').count();
    const terms = await text(drawer);
    record('TC-PA4-UC04-3', /CS470/.test(unlocks) && planLink === 1, `unlocks: "${unlocks.replace(/\s+/g, ' ')}"; link to the planner: ${planLink}`);
    record('TC-PA4-UC04-4', /not recorded yet/i.test(terms), `drawer says "${(terms.match(/Offering terms[^.]*\./) ?? [''])[0]}"`);
    await page.keyboard.press('Escape');

    const order = await page.locator('[data-test="group"]').first().locator('button.tile').evaluateAll((els) => els.map((e) => `${e.dataset.test.slice(7)}:${(e.querySelector('[data-test="transcript-status"]')?.innerText || e.querySelector('[data-test="course-readiness"]')?.innerText || '').trim()}`));
    const rank = (s) => (/progress/i.test(s) ? 0 : /passed/i.test(s) ? 3 : /locked/i.test(s) ? 2 : 1);
    const ranks = order.map((o) => rank(o.split(':')[1] ?? ''));
    const sorted = ranks.every((r, i) => i === 0 || ranks[i - 1] <= r);
    await shot(page, 'uc04-1-order');
    record('TC-PA4-UC04-1', sorted, `first group in screen order: ${order.join(', ')}`);
    await page.context().close();
  },

  async planner() {
    await account(mail('ui-pln'));
    const page = await en();
    await signIn(page, mail('ui-pln'));
    await goto(page, '/plans');
    if (await page.locator('#plan-name').count() === 0 && await page.locator('[data-test="plan-tab"]').count() === 0) await page.locator('[data-test="new-plan"]').first().click();
    if (await page.locator('#plan-name').count()) { await page.fill('#plan-name', 'PA5 first'); await page.keyboard.press('Enter'); }
    await page.locator('[data-test="plan-tab"]').first().waitFor({ timeout: 10000 });
    const tabs1 = await page.locator('[data-test="plan-tab"]').count();
    const trash1 = await page.locator('[data-test="delete-plan"]').count();
    await page.locator('[data-test="new-plan"]').first().click();
    await page.fill('#plan-name', 'PA5 second');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('[data-test="plan-tab"]').length === 2, null, { timeout: 8000 }).catch(() => {});
    const tabs2 = await page.locator('[data-test="plan-tab"]').count();
    const current = await text(page.locator('[data-test="plan-tab"][aria-current="page"]'));
    await page.locator('[data-test="delete-plan"]').click();
    await page.locator('[data-test="confirm-delete"]').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-test="plan-tab"]').length === 1, null, { timeout: 8000 }).catch(() => {});
    await settle(page);
    const tabs3 = await page.locator('[data-test="plan-tab"]').count();
    const trash3 = await page.locator('[data-test="delete-plan"]').count();
    await shot(page, 'plan-01i-tabs');
    record('TC-B1-PLAN-01i', tabs1 === 1 && trash1 === 0 && tabs2 === 2 && current === 'PA5 second' && tabs3 === 1 && trash3 === 0,
      `one plan: ${tabs1} tab, ${trash1} delete buttons; after New plan: ${tabs2} tabs, "${current}" open; after delete: ${tabs3} tab, ${trash3} delete buttons`);
    await page.context().close();
  },

  async share() {
    const { token } = await account(mail('ui-shr'));
    await call('POST', '/plans', { token, body: { name: 'PA5 screen share', programCode: 'APCS', cohortYear: 2024, terms: [{ term: { year: 2027, number: 1 }, placements: [{ kind: 'course', courseCode: 'CS160' }, { kind: 'course', courseCode: 'CS163' }] }] }, quiet: true });
    const page = await en();
    await signIn(page, mail('ui-shr'));
    await goto(page, '/plans');
    await page.click('[data-test="share-plan"]');
    const name = page.locator('[data-test="share-show-name"]');
    const checks = page.locator('[data-test="share-show-transcript-checks"]');
    const offByDefault = !(await name.isChecked()) && !(await checks.isChecked());
    await checks.check();
    const warning = await text(page.locator('[data-test="transcript-checks-warning"]'));
    await checks.uncheck();
    await page.click('[data-test="create-share-link"]');
    await settle(page);
    const url = await page.locator('[data-test="share-url"]').inputValue();
    const rp = await en();
    const reader = rp.context();
    await rp.goto(url, { waitUntil: 'networkidle' });
    const banner = await text(rp.locator('[data-test="readonly-banner"]'));
    const inputs = await rp.locator('input, textarea, button[data-test="share-plan"]').count();
    await rp.screenshot({ path: path.join(here, 'shots', `share-01l-reader-${RUN}.png`) });
    await rp.emulateMedia({ media: 'print' });
    const pdf = await rp.pdf({ format: 'A4' });
    await page.click('[data-test="stop-sharing"]');
    await settle(page);
    await rp.emulateMedia({ media: 'screen' });
    await rp.goto(url, { waitUntil: 'networkidle' });
    const gone = await text(rp.locator('[data-test="not-shared"]'));
    record('TC-B2-SHARE-01l', offByDefault && warning.length > 0 && /\/shared\//.test(url) && banner.length > 0 && inputs === 0 && pdf.length > 10000 && /not shared/i.test(gone),
      `choices off by default: ${offByDefault}; warning "${warning.slice(0, 80)}…"; link ${url.replace(/shared\/.*/, 'shared/{token}')}; reader banner "${banner}", ${inputs} edit controls; A4 PDF ${pdf.length} bytes; after Stop sharing: "${gone}"`);
    await reader.close();
    await page.context().close();
  },

  async guides() {
    const page = await en();
    await goto(page, '/guides');
    const tiles = await page.locator('[data-test^="guide-"]').evaluateAll((els) => els.map((e) => e.dataset.test.slice(6)));
    const portals = await page.locator('[data-test="portal"]').count();
    await shot(page, 'guide-01b-list');
    record('TC-B1-GUIDE-01b', !(await pageToken(page)) && tiles.length >= 2 && portals >= 2, `signed out; ${tiles.length} guides listed (${tiles.join(', ')}); ${portals} portal lines`);
    const search = async (q) => { await page.fill('#guide-search', q); await sleep(400); return page.locator('[data-test^="guide-"]').evaluateAll((els) => els.map((e) => e.dataset.test.slice(6))); };
    const a = await search('bang diem');
    const b = await search('bảng điểm');
    const c = await search('transcript');
    record('TC-B1-GUIDE-01c', a.length > 0 && JSON.stringify(a) === JSON.stringify(b) && a.includes('grades-and-transcript') && c.includes('grades-and-transcript'),
      `"bang diem" → ${a.join(', ')}; "bảng điểm" → ${b.join(', ')}; "transcript" → ${c.join(', ')}`);
    const x = await search('xyzzy');
    const nm = await text(page.locator('[data-test="no-match"]'));
    const cleared = await search('');
    record('TC-B1-GUIDE-01d', x.length === 0 && nm.length > 0 && cleared.length === tiles.length, `"xyzzy" → ${x.length} guides, "${nm.replace(/\s+/g, ' ').slice(0, 120)}"; cleared → ${cleared.length}`);

    await goto(page, `/guides/${tiles[0]}`);
    const link = page.locator('[data-test="open-portal"]').first();
    const attrs = { href: await link.getAttribute('href'), target: await link.getAttribute('target'), rel: await link.getAttribute('rel') };
    const steps = await page.locator('[data-test="steps"] li').count();
    record('TC-B1-GUIDE-01f', /^https:\/\/[a-z.]*hcmus\.edu\.vn/.test(attrs.href ?? '') && attrs.target === '_blank' && /noopener/.test(attrs.rel ?? ''), `guide ${tiles[0]} (${steps} steps): portal link ${JSON.stringify(attrs)}`);
    const direct = await text(page.locator('h1'));
    await goto(page, '/guides/no-such-guide');
    const nf = await text(page.locator('[data-test="not-found"]'));
    record('TC-B1-GUIDE-01g', direct.length > 0 && nf.length > 0, `typed address opens "${direct}" signed out; /guides/no-such-guide shows "${nf.replace(/\s+/g, ' ').slice(0, 100)}"`);
    await page.context().close();
  },

  async notifications() {
    const { token } = await account(mail('ui-ntf'));
    const a1 = (await signInApi('b2-a1@example.com')).token;
    const ev = (await call('POST', `/admin/programs/${PROGRAM.APCS}/calendar-events`, { token: a1, body: { academicYear: 2026, kind: 'registration', startsOn: vnDate(7), endsOn: vnDate(13), title: `Ngày thử PA5 màn hình ${RUN}`, titleEn: `PA5 screen test date ${RUN}` } })).json;
    await call('PUT', '/users/me/transcript', { token, body: { rows: [row('CS160', 4, 8.0, 2024, 1)] }, quiet: true });
    await call('PUT', '/users/me/transcript', { token, body: { rows: [row('CS160', 4, 9.0, 2024, 1)] }, quiet: true });
    const page = await en();
    await signIn(page, mail('ui-ntf'));
    const count = async () => (await call('GET', '/notifications/unread-count', { token: await pageToken(page), quiet: true })).json?.unread;
    const badge = async () => text(page.locator('aside [data-test="unread-badge"] [aria-hidden="true"]').first());
    const c0 = await count();
    const b0 = await badge();
    await page.click('[data-test="nav-notifications"]');
    await settle(page);
    const cards = await page.locator('[data-test="notification"]').count();
    const unreadCards = await page.locator('[data-test="notification"].unread').count();
    const m = mark(page);
    await page.locator('[data-test="notification"].unread [data-test="mark-read"]').first().click();
    await settle(page);
    const b1 = await badge();
    const c1 = await count();
    const posted = sent(page, m, { writes: true });
    await shot(page, 'notif-01j-inbox');
    await page.click('[data-test="read-all"]');
    await settle(page);
    const c2 = await count();
    const badgeGone = (await page.locator('aside [data-test="unread-badge"]').count()) === 0 || (await badge()) === '';
    record('TC-B2-NOTIF-01j', String(c0) === b0 && cards >= 2 && unreadCards === c0 && posted.length === 1 && c1 === c0 - 1 && String(c1) === b1 && c2 === 0 && badgeGone,
      `badge "${b0}" = API ${c0}; ${cards} cards, ${unreadCards} unread; Mark as read sent ${fmt(posted)}, badge "${b1}" = API ${c1}; Mark all as read → API ${c2}, badge hidden: ${badgeGone}`);

    await goto(page, '/calendar');
    await page.click('[data-test="tab-month"]');
    await sleep(300);
    const month = await page.locator('[data-test="month"]').count();
    const eventsMonth = await page.locator('[data-test="event"]').allInnerTexts();
    const upcoming = await page.locator('[data-test="upcoming-item"]').allInnerTexts();
    await page.click('[data-test="tab-week"]');
    await sleep(300);
    const week = await page.locator('[data-test="week"]').count();
    const range = await text(page.locator('[data-test="range"]'));
    await shot(page, 'uc12-2-calendar');
    const mine = (s) => s.some((t) => t.includes(`PA5 screen test date ${RUN}`));
    record('TC-PA5-UC12-2', month === 1 && week === 1 && (mine(eventsMonth) || mine(upcoming)), `month view ${month}, week view ${week} ("${range}"); the test date in the month ${mine(eventsMonth)}, in Upcoming ${mine(upcoming)}`);
    await call('DELETE', `/admin/programs/${PROGRAM.APCS}/calendar-events/${ev.id}`, { token: a1 });
    await page.context().close();
  },

  async adminCalendar() {
    const page = await en();
    await signIn(page, 'b2-a1@example.com');
    await goto(page, '/admin/calendar');
    const rowsBefore = await page.locator('[data-test="event-row"]').count();
    await page.click('[data-test="add-event"]');
    const dlg = page.locator('[data-test="calendar-event-dialog"]');
    await dlg.locator('[data-test="event-title"]').fill(`Ngày thử PA5 quản trị ${RUN}`);
    await dlg.locator('[data-test="event-titleEn"]').fill(`PA5 admin test date ${RUN}`);
    await dlg.locator('[data-test="event-kind-input"]').selectOption('other');
    await dlg.locator('[data-test="event-academicYear"]').fill('2026');
    await dlg.locator('[data-test="event-startsOn"]').fill(vnDate(40));
    await dlg.locator('[data-test="event-endsOn"]').fill(vnDate(39));
    let m = mark(page);
    await dlg.locator('[data-test="dialog-save"]').click();
    await settle(page);
    const backwards = { errors: await dlg.locator('[data-test="field-error"]').allInnerTexts().catch(() => []), sent: fmt(sent(page, m, { writes: true })), rows: await page.locator('[data-test="event-row"]').count() };
    await dlg.locator('[data-test="event-endsOn"]').fill(vnDate(41));
    m = mark(page);
    await dlg.locator('[data-test="dialog-save"]').click();
    await settle(page);
    const created = sent(page, m, { writes: true });
    const rowsAfter = await page.locator('[data-test="event-row"]').count();
    const ourRow = page.locator('[data-test="event-row"]', { hasText: `PA5 admin test date ${RUN}` }).first();
    await ourRow.locator('[data-test="event-edit"]').click();
    await dlg.locator('[data-test="event-titleEn"]').fill(`PA5 admin test date ${RUN} (edited)`);
    m = mark(page);
    await dlg.locator('[data-test="dialog-save"]').click();
    await settle(page);
    const edited = sent(page, m, { writes: true });
    const editedShown = await page.locator('[data-test="event-row"]', { hasText: `(edited)` }).count();
    await shot(page, 'uc12-3-admin-calendar');
    m = mark(page);
    await page.locator('[data-test="event-row"]', { hasText: `PA5 admin test date ${RUN}` }).first().locator('[data-test="event-delete"]').click();
    await page.locator('[data-test="confirm-yes"]').click();
    await settle(page);
    const deleted = sent(page, m, { writes: true });
    const rowsEnd = await page.locator('[data-test="event-row"]').count();
    record('TC-PA5-UC12-3', created.length === 1 && created[0].status === 201 && rowsAfter === rowsBefore + 1 && edited.length === 1 && edited[0].status === 200 && editedShown === 1 && deleted.length === 1 && deleted[0].status === 204 && rowsEnd === rowsBefore && /must not be before/.test(backwards.errors.join(' ')) && backwards.rows === rowsBefore,
      `end before start: "${backwards.errors.join(' | ') || 'no field message'}" (sent ${backwards.sent}; still ${backwards.rows} rows); add ${fmt(created)} (${rowsBefore} → ${rowsAfter} rows); edit ${fmt(edited)}, shown; delete ${fmt(deleted)} (${rowsEnd} rows)`);
    await page.context().close();
  },

  async adminImport() {
    const page = await en();
    await signIn(page, 'b2-a3@example.com');
    await goto(page, '/admin/import');
    await page.click('[data-test="import-type-catalog_courses"]');
    const H = 'code,name_vi,name_en,credits,theory_periods,lab_periods,exercise_periods,project_periods';
    const code = `ZZPA5${RUN.toUpperCase().replace(/[^A-Z0-9]/g, '')}S`;
    await page.locator('[data-test="import-file"]').setInputFiles({ name: 'pa5-bad.csv', mimeType: 'text/csv', buffer: Buffer.from(`${H}\n${code},Học phần thử PA5 S,,3,,,,\nzz.bad,Sai mã,,3,,,,\n`) });
    let m = mark(page);
    await page.click('[data-test="import-preview"]');
    await settle(page);
    const errs = await page.locator('[data-test="import-error"]').allInnerTexts();
    const confirmDisabled = await page.locator('[data-test="import-confirm"]').isDisabled().catch(() => true);
    const exists1 = (await call('GET', `/courses/${code}`, { token: await pageToken(page), quiet: true })).status;
    await shot(page, 'uc17-2-import-errors');
    record('TC-PA5-UC17-2', errs.length === 1 && /zz\.bad/.test(errs[0]) && confirmDisabled && exists1 === 404 && sent(page, m, { writes: true }).every((r) => r.path.endsWith('/preview')),
      `preview of a file with one bad row: ${errs.length} error (${errs.join(' | ').replace(/\s+/g, ' ')}); Confirm disabled: ${confirmDisabled}; ${code} not saved (${exists1})`);
    await page.context().close();

    const p2 = await en();
    await signIn(p2, 'b2-a1@example.com');
    const a1 = (await signInApi('b2-a1@example.com')).token;
    const base = `/admin/programs/${PROGRAM.APCS}/cohorts/c11cd85d-6ab8-4902-8146-eba313b46b05`;
    const g = (await call('POST', `${base}/requirement-groups`, { token: a1, body: { name: `PA5 screen import ${RUN}`, kind: 'elective' } })).json;
    await goto(p2, '/admin/import');
    await p2.click('[data-test="import-type-group_links"]');
    await choose(p2, p2.locator('[data-test="import-cohort"] .ui-select-trigger, [data-test="import-cohort"]').first(), '2099');
    await p2.locator('[data-test="import-file"]').setInputFiles({ name: 'pa5-links.csv', mimeType: 'text/csv', buffer: Buffer.from(`requirement_group_name,course_code\nPA5 screen import ${RUN},CS160\nPA5 screen import ${RUN},CS163\n`) });
    m = mark(p2);
    await p2.click('[data-test="import-preview"]');
    await settle(p2);
    const summary = await text(p2.locator('[data-test="import-summary"]'));
    const rows = await p2.locator('[data-test="import-row"]').count();
    await p2.click('[data-test="import-confirm"]');
    await settle(p2);
    const writes = sent(p2, m, { writes: true });
    const linked = ((await call('GET', '/programs/APCS/curricula/2099', { token: a1, quiet: true })).json?.requirementGroups ?? []).find((x) => x.id === g?.id)?.courses?.map((c) => c.code).sort().join(',');
    await shot(p2, 'uc11-1-import-confirmed');
    record('TC-PA5-UC11-1', rows === 2 && /2/.test(summary) && writes.length === 2 && writes[1].path.endsWith('/confirm') && writes[1].status === 200 && linked === 'CS160,CS163',
      `preview: ${rows} rows, "${summary}"; requests ${fmt(writes)}; the group now holds ${linked}`);
    for (const c of ['CS160', 'CS163']) await call('DELETE', `${base}/requirement-groups/${g?.id}/courses/${c}`, { token: a1, quiet: true });
    await call('DELETE', `${base}/requirement-groups/${g?.id}`, { token: a1 });
    await p2.context().close();
  },

  async adminRoles() {
    await account(mail('ui-adm'));
    const seen = {};
    for (const [who, email] of [['A1 program admin', 'b2-a1@example.com'], ['A3 catalog maintainer', 'b2-a3@example.com'], ['A4 access manager', 'b2-a4@example.com'], ['student', mail('ui-adm')]]) {
      const page = await en();
      await signIn(page, email);
      await goto(page, '/admin');
      const tabs = (await page.locator('[data-test^="admin-tab-"]').evaluateAll((els) => els.map((e) => e.dataset.test.slice(10)))).join(',');
      seen[who] = tabs || `no tabs; "${(await text(page.locator('[data-test="admin-no-permission"]'))).split('\n')[0]}"`;
      await page.context().close();
    }
    record('TC-B2-ADM-02i', seen['A1 program admin'] === 'curriculum,calendar,import' && seen['A3 catalog maintainer'] === 'catalog,import' && seen['A4 access manager'] === 'access' && seen.student.startsWith('no tabs; "You have no administration permission'),
      JSON.stringify(seen));
  },
};

const vnDate = (n = 0) => new Date(Date.now() + 7 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);

for (const [name, run] of Object.entries(cases)) {
  if (ONLY && !ONLY.includes(name)) continue;
  console.log(`\n=== ${name} (${new Date().toISOString()})`);
  try { await run(); } catch (e) { console.log(`ERROR in ${name}: ${e.message.split('\n')[0]}`); results.push({ id: `SECTION-${name}`, status: 'Error', actual: e.message.split('\n')[0] }); }
}
await browser.close();
console.log(`\n${results.filter((r) => r.status === 'Passed').length} passed, ${results.filter((r) => r.status !== 'Passed').length} not passed of ${results.length}`);
