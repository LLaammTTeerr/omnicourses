// B2 open item 3 (report-b2 §6): the administration screens /admin/import (CSV import) and /admin/calendar, at 360 and
// 1280 px, in Vietnamese and English: (1) nothing overflows or overlaps, (2) Tab reaches every control in order,
// (3) error messages are readable and in the page's language. Staging, Chrome through playwright-core, headed and slowed
// (SLOW_MS, PAUSE_MS) so a person can watch. Synthetic b2- accounts only (test cases §1).
// Writes nothing: no import is confirmed (only `…/imports/preview` is sent) and no calendar event is saved (every save is a
// refused request, and the script checks the event list before and after). Tokens and passwords are never printed.
// The exception is ONLY=calendar-real (#326, never in the default run): it saves 7 synthetic "ZZ #326" events on APCS,
// one of each kind, runs the same checks on the real list, edit and delete dialogs, then edits one and deletes all 7.
// Run: node docs/test/evidence/b2/a-adm-screens.mjs   (SHOTS_DIR=<folder> for the screenshots that are not kept)
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { BASE, EVIDENCE, PW_VERSION, api, check, chromium, failureCount, fmt, log, mark, newPage, pageToken, sent, settle, signIn, sleep } from './b-lib.mjs';

const SLOW_MS = Number(process.env.SLOW_MS ?? 200);
const PAUSE_MS = Number(process.env.PAUSE_MS ?? 1500);
const TAB_MS = Number(process.env.TAB_MS ?? 160);
const SHOTS_DIR = process.env.SHOTS_DIR ?? path.join(EVIDENCE, '..', '..', '..', '..', 'tmp-adm-shots');
mkdirSync(SHOTS_DIR, { recursive: true });

const WIDTHS = (process.env.WIDTHS ?? '1280,360').split(',').map(Number);
const LANGS = (process.env.LANGS ?? 'vi,en').split(',');
const APCS = 'd3f524f8-e51b-42dd-91ac-013b15d5e033';
const APCS2024 = '4a941965-834b-4d5a-a9c3-91a0607c3cbc';
const HEADERS = { catalog: 'code,name_vi,name_en,credits,theory_periods,lab_periods,exercise_periods,project_periods', links: 'requirement_group_name,course_code' };

let build = 'unknown';
const csvFile = (name, text) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text, 'utf8') });

/* ---------- measurements run in the page ---------- */

const layoutProbe = () => {
  const root = document.querySelector('main#main') ?? document.body;
  const vw = document.documentElement.clientWidth;
  const describe = (el) => [el.tagName.toLowerCase(), el.id && `#${el.id}`, el.dataset.test && `[data-test=${el.dataset.test}]`, (el.getAttribute('aria-label') || el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 40)].filter(Boolean).join(' ');
  const shown = (el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (s.display === 'none' || s.visibility === 'hidden' || r.width === 0 || r.height === 0) return false;
    if (r.width <= 1 && r.height <= 1) return false;
    if (el.closest('[aria-hidden="true"], [inert], .sr-only')) return false;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const pr = p.getBoundingClientRect();
      if (pr.width <= 1 && pr.height <= 1 && getComputedStyle(p).overflow !== 'visible') return false;
    }
    return true;
  };
  const scroller = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return p;
    return null;
  };
  const fixed = (el) => { for (let p = el; p && p !== document.body; p = p.parentElement) if (/(fixed|sticky)/.test(getComputedStyle(p).position)) return true; return false; };
  const all = [...root.querySelectorAll('*')].filter(shown);

  const pastEdge = all.filter((el) => { const r = el.getBoundingClientRect(); return (r.right > vw + 1 || r.left < -1) && !scroller(el) && !fixed(el); }).map(describe);
  const inScroller = [...new Set(all.filter((el) => { const r = el.getBoundingClientRect(); return (r.right > vw + 1 || r.left < -1) && scroller(el); }).map((el) => describe(scroller(el))))];
  const cut = all.filter((el) => { const s = getComputedStyle(el); return /(hidden|clip)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.children.length === 0 && el.innerText.trim(); });
  const ellipsis = cut.filter((el) => getComputedStyle(el).textOverflow === 'ellipsis').map(describe);
  const clipped = cut.filter((el) => getComputedStyle(el).textOverflow !== 'ellipsis').map(describe);

  const boxes = [];
  const controls = 'button, a[href], input, select, textarea, [role=combobox], [role=button], summary';
  for (const el of all) {
    if (fixed(el)) continue;
    if (el.matches(controls)) { boxes.push({ el, r: el.getBoundingClientRect() }); continue; }
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own.length) continue;
    const range = document.createRange();
    const rects = own.flatMap((n) => { range.selectNodeContents(n); return [...range.getClientRects()]; }).filter((r) => r.width > 1 && r.height > 1);
    if (!rects.length) continue;
    boxes.push({ el, r: { left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) }, text: true });
  }
  const overlaps = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 2 && h > 2) overlaps.push(`${describe(a.el)}  ×  ${describe(b.el)}  (${Math.round(w)}×${Math.round(h)} px)`);
    }
  }
  return { vw, scrollWidth: document.documentElement.scrollWidth, htmlLang: document.documentElement.lang, pastEdge: pastEdge.slice(0, 8), inScroller, ellipsis, clipped: clipped.slice(0, 8), overlaps: overlaps.slice(0, 8), overlapCount: overlaps.length };
};

const tabbableIn = (rootSel) => {
  const root = document.querySelector(rootSel);
  if (!root) return [];
  const radios = new Map();
  const list = [...root.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')].filter((el) => {
    if (el.disabled || el.type === 'hidden' || el.closest('[inert], [aria-hidden="true"]')) return false;
    const t = el.getAttribute('tabindex');
    if (t !== null && Number(t) < 0) return false;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (s.display === 'none' || s.visibility === 'hidden' || (r.width === 0 && r.height === 0)) return false;
    if (el.type === 'radio') {
      const group = radios.get(el.name) ?? [];
      group.push(el);
      radios.set(el.name, group);
      return false;
    }
    return true;
  });
  for (const group of radios.values()) list.push(group.find((el) => el.checked) ?? group[0]);
  const order = (a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  return list.sort(order);
};

async function tabWalk(page, label, rootSel) {
  const expected = await page.evaluate(([fn, sel]) => {
    const list = new Function(`return (${fn})`)()(sel);
    list.forEach((el, i) => { el.__tabIdx = i; });
    const d = (el) => [el.tagName.toLowerCase(), el.id && `#${el.id}`, el.dataset.test && `[data-test=${el.dataset.test}]`, (el.getAttribute('aria-label') || el.innerText || el.value || el.name || '').trim().replace(/\s+/g, ' ').slice(0, 36)].filter(Boolean).join(' ');
    return list.map(d);
  }, [tabbableIn.toString(), rootSel]);
  await page.evaluate((sel) => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
    if (sel === 'main#main') { const s = document.createElement('div'); s.tabIndex = -1; document.body.prepend(s); s.focus(); s.remove(); return; }
    const h = document.querySelector(`${sel} h2`);
    h.tabIndex = -1; h.focus(); h.removeAttribute('tabindex');
  }, rootSel);
  const reached = [];
  let coveredShot = null;
  for (let n = 0; n < 160; n++) {
    await page.keyboard.press('Tab');
    await sleep(TAB_MS);
    const at = await page.evaluate((sel) => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return null;
      const root = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      const cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), cy = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1);
      const top = document.elementFromPoint(cx, cy);
      const d = [el.tagName.toLowerCase(), el.id && `#${el.id}`, el.dataset.test && `[data-test=${el.dataset.test}]`, (el.getAttribute('aria-label') || el.innerText || el.value || el.name || '').trim().replace(/\s+/g, ' ').slice(0, 36)].filter(Boolean).join(' ');
      return {
        d, idx: el.__tabIdx ?? -1, inRoot: !!root?.contains(el), pageTop: Math.round((() => { let y = r.top + scrollY; for (let p = el.parentElement; p; p = p.parentElement) y += p.scrollTop; return y; })()), left: Math.round(r.left),
        inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
        obscured: !!top && top !== el && !el.contains(top) && !top.contains(el),
        coveredBy: top && top !== el && !el.contains(top) && !top.contains(el) ? `${top.tagName.toLowerCase()}${top.id ? `#${top.id}` : ''}${top.className && typeof top.className === 'string' ? `.${top.className.trim().split(/\s+/).join('.')}` : ''} (position ${getComputedStyle(top).position})` : '',
        ring: (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow !== 'none'),
      };
    }, rootSel);
    if (!at) break;
    if (at.obscured && at.inRoot && !coveredShot) {
      coveredShot = `a-adm-scr-${label.replace(/[^a-z0-9]+/gi, '-')}-focus-covered.png`;
      await page.screenshot({ path: path.join(EVIDENCE, coveredShot) });
      log(`  screenshot ${coveredShot} (focus on ${at.d}, covered by ${at.coveredBy})`);
    }
    const last = reached.at(-1);
    if (at.idx >= 0 && last?.idx === at.idx) { last.presses = (last.presses ?? 1) + 1; continue; }
    if (at.idx >= 0 && reached.some((x) => x.idx === at.idx)) break;
    reached.push(at);
  }
  const inside = reached.filter((x) => x.inRoot);
  const seen = new Set(inside.map((x) => x.idx));
  const missing = expected.filter((_, i) => !seen.has(i));
  const extra = inside.filter((x) => x.idx < 0).map((x) => x.d);
  const sequence = inside.filter((x) => x.idx >= 0).map((x) => x.idx);
  const inDomOrder = sequence.every((v, i) => i === 0 || v > sequence[i - 1]);
  const movedUp = inside.filter((x, i) => i > 0 && x.pageTop < inside[i - 1].pageTop - 6).map((x) => x.d);
  const escaped = reached.filter((x) => !x.inRoot && rootSel !== 'main#main').length;
  check(label, `Tab reaches every control of ${rootSel} (${expected.length} controls)`, missing.length === 0, missing.length ? `not reached: ${missing.join(' | ')}` : `${seen.size} of ${expected.length} reached`);
  check(label, 'Tab order follows the page (document order, never back up the page)', inDomOrder && movedUp.length === 0, inDomOrder && !movedUp.length ? `${sequence.length} stops` : `order broken: ${inDomOrder ? '' : 'not in document order; '}${movedUp.length ? `moved up at: ${movedUp.join(' | ')}` : ''}`);
  check(label, 'no control that is not tabbable by markup gets focus', extra.length === 0, extra.length ? extra.join(' | ') : 'none');
  if (rootSel !== 'main#main') check(label, 'focus stays inside the dialog', escaped === 0, `${escaped} stops outside`);
  check(label, 'every focused control is on screen and not covered', inside.every((x) => x.inView && !x.obscured), inside.filter((x) => !x.inView || x.obscured).map((x) => `${x.d}${x.obscured ? ` (covered by ${x.coveredBy})` : ' (off screen)'}`).join(' | ') || 'ok');
  check(label, 'every focused control shows a focus ring', inside.every((x) => x.ring), inside.filter((x) => !x.ring).map((x) => x.d).join(' | ') || 'ok');
  log(`  ${label} tab order (${rootSel}): ${inside.map((x) => x.d + (x.presses ? ` (${x.presses} presses)` : '')).join('  →  ')}`);
  await page.evaluate(() => document.activeElement?.blur());
}

/* ---------- language of the error messages ---------- */

const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const errorTexts = () => {
  const out = [];
  const sel = '[role=alert], .field-error, [data-test=import-file-problem], [data-test=admin-problem], [data-test=import-errors], .callout.bad, .callout.warn';
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || el.closest('[hidden]')) continue;
    const clone = el.cloneNode(true);
    const declared = [...clone.querySelectorAll('[lang=en]')].map((x) => x.textContent.trim()).filter(Boolean);
    clone.querySelectorAll('[lang=en]').forEach((x) => x.remove());
    clone.querySelectorAll('button').forEach((x) => x.remove());
    const ownLang = el.closest('[lang]')?.lang;
    const whole = el.textContent.replace(/\s+/g, ' ').trim();
    out.push({ page: ownLang === 'en' && el.matches('[lang=en]') ? '' : clone.textContent.replace(/\s+/g, ' ').trim(), declaredEnglish: declared, whole, elementLang: el.matches('[lang]') ? el.lang : '' });
  }
  return out;
};

async function errorLanguage(page, label, lang, expectAny = true) {
  const found = await page.evaluate(errorTexts);
  const seen = new Set();
  const unique = found.filter((x) => (seen.has(x.whole) ? false : seen.add(x.whole)));
  if (expectAny) check(label, 'an error message is shown', unique.length > 0, `${unique.length} message(s)`);
  for (const x of unique) {
    const pageText = x.elementLang === 'en' ? '' : x.page;
    const hasVi = VIETNAMESE.test(pageText);
    const ok = lang === 'vi' ? hasVi || pageText === '' : !hasVi;
    const declared = x.declaredEnglish.length ? ` | server text marked lang="en": ${x.declaredEnglish.join(' ; ').slice(0, 160)}` : x.elementLang === 'en' ? ' | whole message marked lang="en"' : '';
    check(label, `message is in the page's language (${lang})`, ok, `"${x.whole.slice(0, 200)}"${declared}`);
  }
  return unique;
}

/* ---------- one state: measure, screenshot, optional Tab walk ---------- */

async function look(page, id, { tab = false, keep = false, errors = null, root = 'main#main', full = true } = {}) {
  const width = page.viewportSize().width;
  const lang = await page.evaluate(() => document.documentElement.lang);
  const label = `${id} ${width}px ${lang}`;
  await settle(page, 300);
  await page.evaluate(() => window.scrollTo(0, 0));
  const m = await page.evaluate(layoutProbe);
  check(label, `no sideways scroll (page ${m.scrollWidth} px, window ${m.vw} px)`, m.scrollWidth <= m.vw, `scrollWidth ${m.scrollWidth}, clientWidth ${m.vw}`);
  check(label, 'nothing drawn past the left or right edge', m.pastEdge.length === 0, m.pastEdge.join(' | ') || 'none');
  check(label, 'no text clipped by its box', m.clipped.length === 0, m.clipped.join(' | ') || 'none');
  check(label, `no two controls or texts overlap`, m.overlapCount === 0, m.overlaps.join(' | ') || 'none');
  if (m.ellipsis.length) log(`  note ${label}: shortened with an ellipsis by design: ${m.ellipsis.join(' | ')}`);
  if (m.inScroller.length) log(`  note ${label}: scrolls inside its own box: ${m.inScroller.join(' | ')}`);
  check(label, `<html lang> is the page language`, m.htmlLang === lang, m.htmlLang);
  if (errors !== null) await errorLanguage(page, label, lang, errors);
  const name = `a-adm-scr-${id}-${width}-${lang}.png`;
  await page.screenshot({ path: path.join(keep ? EVIDENCE : SHOTS_DIR, name), fullPage: full });
  if (keep) log(`  screenshot ${name}`);
  await sleep(PAUSE_MS);
  if (tab) await tabWalk(page, label, root);
  return m;
}

/* ---------- navigation ---------- */

async function setLang(page, lang) {
  await page.evaluate((l) => localStorage.setItem('omnicourse.lang', l), lang);
  await page.reload({ waitUntil: 'networkidle' });
}
const open = async (page, route) => { await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' }); await settle(page, 500); };
const writesOf = (page, from) => sent(page, from, { writes: true }).filter((r) => !r.path.startsWith('/api/auth/'));

async function pickFile(page, file) {
  await page.setInputFiles('#import-file', file);
  await settle(page, 500);
}
async function previewNow(page) {
  const [res] = await Promise.all([page.waitForResponse((r) => r.url().includes('/imports/preview'), { timeout: 20000 }), page.click('[data-test=import-preview]')]);
  await settle(page, 400);
  return res.status();
}

/* ---------- scenarios ---------- */

async function importCatalog(page, lang) {
  const first = lang === 'vi';
  const w = mark(page);
  await open(page, '/admin/import');
  await look(page, 'import-catalog-start', { tab: first, keep: first });
  const types = await page.locator('input[name=import-type]').count();
  check('import-catalog', 'A3 (catalog maintainer only) is offered the catalog file type only', types === 1, `${types} file type(s)`);
  check('import-catalog', 'Preview is disabled until a file is chosen', await page.locator('[data-test=import-preview]').isDisabled());

  await pickFile(page, { name: 'not-utf8.csv', mimeType: 'text/csv', buffer: Buffer.from([0x63, 0x6f, 0x64, 0x65, 0x0a, 0xff, 0xfe, 0xfa, 0x0a]) });
  await look(page, 'import-catalog-not-utf8', { tab: first, keep: first, errors: true });

  const rows = Array.from({ length: 1001 }, (_, i) => `ZZ${String(i).padStart(4, '0')},Thử ${i},Test ${i},1,,,,`).join('\n');
  await pickFile(page, csvFile('too-many-rows.csv', `${HEADERS.catalog}\n${rows}\n`));
  await look(page, 'import-catalog-too-many', { keep: first, errors: true });

  await pickFile(page, csvFile('too-big.csv', `${HEADERS.catalog}\nZZBIG01,${'x'.repeat(1.1 * 1024 * 1024)},,1,,,,\n`));
  await look(page, 'import-catalog-too-big', { keep: first, errors: true });

  await pickFile(page, csvFile('wrong-header.csv', 'code,name\nZZIMP01,Thử\n'));
  const wrongHeader = await previewNow(page);
  check('import-catalog', 'a file with the wrong header is refused by the preview (400)', wrongHeader === 400, wrongHeader);
  await look(page, 'import-catalog-wrong-header', { tab: first, keep: first, errors: true });

  await pickFile(page, csvFile('bad-rows.csv', `${HEADERS.catalog}\nbad code!,Thử,Test,2,,,,\nZZIMP02,,Test,0,,,,\nZZIMP03,Thử,Test,2,abc,,,\n`));
  const badRows = await previewNow(page);
  check('import-catalog', 'a file with bad rows is previewed or refused by the server', badRows === 200 || badRows === 400, badRows);
  await look(page, 'import-catalog-bad-rows', { tab: first, keep: first, errors: true });

  await pickFile(page, csvFile('good.csv', `${HEADERS.catalog}\nZZIMP01,Học phần thử nhập CSV,CSV import test course,3,30,0,0,0\nBAA00104,Lịch sử Đảng Cộng sản Việt Nam,History of the Communist Party of Vietnam,2,,,,\n`));
  const good = await previewNow(page);
  check('import-catalog', 'a good file is previewed (200)', good === 200, good);
  await look(page, 'import-catalog-preview', { tab: first, keep: first, errors: null });
  await page.click('[data-test=import-cancel]');
  await settle(page, 500);
  await look(page, 'import-catalog-cancelled', { errors: null });

  const bad = writesOf(page, w).filter((r) => !r.path.endsWith('/imports/preview'));
  check('import-catalog', 'no request other than a preview was sent (nothing confirmed, nothing saved)', bad.length === 0, bad.length ? fmt(bad) : fmt(writesOf(page, w)).slice(0, 300));
}

async function importLinks(page, lang) {
  const first = lang === 'vi';
  const w = mark(page);
  await open(page, `/admin/import?type=group_links&program=${APCS}&cohort=${APCS2024}`);
  await look(page, 'import-links-start', { tab: first, keep: first });
  check('import-links', 'A1 (program administrator) is offered the group-links file type', await page.locator('[data-test=import-type-group_links]').count() === 1);

  await pickFile(page, csvFile('bad-links.csv', `${HEADERS.links}\nNhóm không có thật,CS160\nKiến thức Computer Science (A): bắt buộc,ZZNOPE9\n`));
  const bad = await previewNow(page);
  check('import-links', 'a file with an unknown group and an unknown course gets row errors (200 or 400)', bad === 200 || bad === 400, bad);
  await look(page, 'import-links-bad-rows', { tab: first, keep: first, errors: true });

  await pickFile(page, csvFile('wrong-header.csv', 'group,course\nA,B\n'));
  const wrong = await previewNow(page);
  check('import-links', 'a file with the wrong header is refused (400)', wrong === 400, wrong);
  await look(page, 'import-links-wrong-header', { keep: first, errors: true });

  await pickFile(page, csvFile('same.csv', `${HEADERS.links}\nKiến thức Computer Science (A): bắt buộc,CS160\n`));
  const same = await previewNow(page);
  check('import-links', 'a link that already exists is previewed (200)', same === 200, same);
  await look(page, 'import-links-preview', { tab: first, keep: first, errors: null });
  await page.click('[data-test=import-cancel]');
  await settle(page, 500);

  const other = writesOf(page, w).filter((r) => !r.path.endsWith('/imports/preview'));
  check('import-links', 'no request other than a preview was sent', other.length === 0, other.length ? fmt(other) : 'previews only');
}

const eventCount = async (page) => page.evaluate(async () => {
  const token = sessionStorage.getItem('omnicourse.session');
  const res = await fetch('/api/academic-calendar?program=APCS', { headers: { Authorization: `Bearer ${token}` } });
  return (await res.json()).events.length;
});

async function calendar(page, lang) {
  const first = lang === 'vi';
  const w = mark(page);
  await open(page, '/admin/calendar');
  await page.waitForSelector('[data-test=add-event]', { timeout: 20000 });
  const before = await eventCount(page);
  await look(page, 'calendar-list', { tab: first, keep: first });

  await page.click('[data-test=add-event]');
  await page.waitForSelector('[data-test=calendar-event-dialog] form');
  await sleep(400);
  await look(page, 'calendar-new-dialog', { tab: first, keep: first, root: '[data-test=calendar-event-dialog]', full: false });

  await page.click('[data-test=dialog-save]');
  await settle(page, 800);
  const empty = writesOf(page, w).at(-1);
  check('calendar', 'saving an empty form is refused (400), nothing saved', empty?.status === 400, empty ? `${empty.method} ${empty.path} ${empty.status}` : 'no request');
  await look(page, 'calendar-empty-form', { tab: first, keep: first, errors: true, root: '[data-test=calendar-event-dialog]', full: false });

  await page.fill('[data-test=event-title]', 'ZZ kiểm thử màn hình');
  await page.selectOption('[data-test=event-kind-input]', { index: 1 });
  await page.fill('[data-test=event-academicYear]', '2026');
  await page.fill('[data-test=event-startsOn]', '2026-12-10');
  await page.fill('[data-test=event-endsOn]', '2026-12-01');
  await page.click('[data-test=dialog-save]');
  await settle(page, 800);
  const reversed = writesOf(page, w).at(-1);
  check('calendar', 'an end date before the start date is refused (400), nothing saved', reversed?.status === 400, reversed ? `${reversed.method} ${reversed.path} ${reversed.status}` : 'no request');
  await look(page, 'calendar-end-before-start', { keep: first, errors: true, root: '[data-test=calendar-event-dialog]', full: false });
  await page.click('[data-test=dialog-cancel]');
  await settle(page, 500);

  const after = await eventCount(page);
  check('calendar', 'the event list is unchanged after the run', before === after, `${before} before, ${after} after`);
  const writes = writesOf(page, w);
  check('calendar', 'every write sent was refused with 400', writes.every((r) => r.status === 400), fmt(writes));
}

const MOCK_EVENTS = [
  { id: '00000000-0000-4000-8000-000000000001', academicYear: 2026, term: 1, kind: 'registration', startsOn: '2026-12-20', endsOn: '2026-12-27', title: 'Đăng ký học phần học kỳ 1 năm học 2026–2027 cho sinh viên các khóa đang theo học chương trình', titleEn: 'Course registration for term 1 of 2026–2027 for every cohort that is still enrolled', sourceUrl: 'https://example.com/thong-bao/dang-ky-hoc-phan/hoc-ky-1-nam-hoc-2026-2027/chi-tiet-cac-buoc-thuc-hien-va-luu-y-quan-trong', notes: 'Ghi chú thử nghiệm, rất dài, để kiểm tra việc xuống dòng của màn hình: sinh viên đọc thông báo của trường trước khi đăng ký và không sao chép liên kết dài.', updatedAt: '2026-11-28T00:00:00.000Z' },
  { id: '00000000-0000-4000-8000-000000000002', academicYear: 2026, term: null, kind: 'holiday', startsOn: '2027-01-01', endsOn: '2027-01-01', title: 'Tết Dương lịch', titleEn: null, sourceUrl: null, notes: null, updatedAt: '2026-11-28T00:00:00.000Z' },
  { id: '00000000-0000-4000-8000-000000000003', academicYear: 2026, term: 2, kind: 'exam_period', startsOn: '2027-05-10', endsOn: '2027-06-04', title: 'Thi cuối kỳ học kỳ 2', titleEn: 'Term 2 final exams', sourceUrl: null, notes: null, updatedAt: '2026-11-28T00:00:00.000Z' },
  { id: '00000000-0000-4000-8000-000000000004', academicYear: 2026, term: 3, kind: 'other', startsOn: '2027-07-05', endsOn: '2027-07-05', title: 'Averyveryveryverylongtitlewithoutanyspacetocheckwrappingofthecolumn0123456789', titleEn: null, sourceUrl: null, notes: null, updatedAt: '2026-11-28T00:00:00.000Z' },
];

async function calendarMock(page, lang) {
  const first = lang === 'vi';
  const w = mark(page);
  await page.route(/\/api\/academic-calendar\?program=APCS$/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ program: { id: APCS, code: 'APCS', nameVi: 'Cử nhân ngành Khoa học máy tính - Chương trình Tiên tiến', nameEn: null }, events: MOCK_EVENTS }) }),
  );
  await open(page, '/admin/calendar');
  await page.waitForSelector('[data-test=event-row]', { timeout: 20000 });
  check('calendar-mock', 'the page shows the 4 synthetic events (the GET answer is mocked in the browser; nothing is on staging)', (await page.locator('[data-test=event-row]').count()) === 4);
  await look(page, 'calendar-mock-list', { tab: first, keep: first });
  const edit = page.locator('[data-test=event-edit]').first();
  if (await edit.count()) {
    await edit.click();
    await page.waitForSelector('[data-test=calendar-event-dialog] form');
    await sleep(400);
    await look(page, 'calendar-edit-dialog', { tab: first, keep: first, root: '[data-test=calendar-event-dialog]', full: false });
    await page.click('[data-test=dialog-cancel]');
    await settle(page, 500);
  }
  const del = page.locator('[data-test=event-delete]').first();
  if (await del.count()) {
    await del.click();
    await sleep(600);
    await look(page, 'calendar-delete-dialog', { tab: first, keep: first, root: '[role=alertdialog], [role=dialog]', full: false });
    await page.keyboard.press('Escape');
    await settle(page, 500);
  }


  const writes = writesOf(page, w);
  check('calendar-mock', 'no write was sent', writes.length === 0, fmt(writes) || 'none');
  await page.unroute(/\/api\/academic-calendar\?program=APCS$/);
}

const REAL_EVENTS = [
  { academicYear: 2026, term: 2, kind: 'term_start', startsOn: '2027-02-15', title: 'ZZ #326 Bắt đầu học kỳ 2 năm học 2026–2027 cho sinh viên mọi khóa đang theo học chương trình', titleEn: 'ZZ #326 Term 2 of 2026–2027 starts for every cohort that is still enrolled' },
  { academicYear: 2026, term: 2, kind: 'term_end', startsOn: '2027-06-20', title: 'ZZ #326 Kết thúc học kỳ 2' },
  { academicYear: 2026, term: 2, kind: 'registration', startsOn: '2027-01-11', endsOn: '2027-01-22', title: 'ZZ #326 Đăng ký học phần học kỳ 2', titleEn: 'ZZ #326 Term 2 course registration', sourceUrl: 'https://example.com/thong-bao/dang-ky-hoc-phan/hoc-ky-2-nam-hoc-2026-2027/chi-tiet-cac-buoc-thuc-hien-va-luu-y-quan-trong', notes: 'ZZ ghi chú thử nghiệm, rất dài, để kiểm tra việc xuống dòng của màn hình: sinh viên đọc thông báo của trường trước khi đăng ký và không sao chép liên kết dài.' },
  { academicYear: 2026, term: 2, kind: 'add_drop', startsOn: '2027-02-22', endsOn: '2027-03-05', title: 'ZZ #326 Điều chỉnh đăng ký học phần học kỳ 2', titleEn: 'ZZ #326 Term 2 add/drop' },
  { academicYear: 2026, term: 2, kind: 'exam_period', startsOn: '2027-06-01', endsOn: '2027-06-19', title: 'ZZ #326 Thi cuối kỳ học kỳ 2' },
  { academicYear: 2026, term: null, kind: 'holiday', startsOn: '2027-04-30', endsOn: '2027-05-01', title: 'ZZ #326 Nghỉ lễ 30/4 và 1/5' },
  { academicYear: 2026, term: 3, kind: 'other', startsOn: '2027-07-05', title: 'ZZ#326Averyveryveryverylongtitlewithoutanyspacetocheckwrappingofthecolumn0123456789' },
];
const realIds = [];

async function createRealEvents(page) {
  const token = await pageToken(page);
  for (const body of REAL_EVENTS) {
    const res = await api('POST', `/admin/programs/${APCS}/calendar-events`, token, body);
    check('calendar-real', `a synthetic ${body.kind} event is saved (201)`, res.status === 201, res.status);
    if (res.json?.id) realIds.push(res.json.id);
  }
  log(`  synthetic event ids: ${realIds.join(', ')}`);
}

async function calendarReal(page, lang) {
  const first = lang === 'vi';
  if (!realIds.length) await createRealEvents(page);
  const w = mark(page);
  await open(page, '/admin/calendar');
  await page.waitForSelector('[data-test=event-row]', { timeout: 20000 });
  const kinds = await page.locator('[data-test=event-row]').evaluateAll((rows) => rows.map((r) => r.dataset.kind));
  check('calendar-real', 'the list shows the 7 synthetic events, one of each kind', realIds.length === 7 && new Set(kinds).size === 7, `${kinds.length} rows: ${kinds.join(', ')}`);
  await look(page, 'calendar-real-list', { tab: first, keep: true });
  for (const [action, root] of [['edit', '[data-test=calendar-event-dialog]'], ['delete', '[data-test=confirm-dialog]']]) {
    for (const id of [realIds[0], realIds[2]]) {
      await page.click(`[data-event-id="${id}"] [data-test=event-${action}]`);
      await page.waitForSelector(root);
      await sleep(400);
      await look(page, `calendar-real-${action}-${REAL_EVENTS[realIds.indexOf(id)].kind}`, { tab: first && id === realIds[2], keep: true, root, full: false });
      await page.click(`${root} [data-test=${action === 'edit' ? 'dialog-cancel' : 'confirm-no'}]`);
      await settle(page, 500);
    }
  }
  const writes = writesOf(page, w);
  check('calendar-real', 'opening and cancelling the dialogs sent no write', writes.length === 0, fmt(writes) || 'none');
}

async function calendarRealEditAndDelete(page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await setLang(page, 'vi');
  await open(page, '/admin/calendar');
  const w = mark(page);
  const editId = realIds[2];
  await page.click(`[data-event-id="${editId}"] [data-test=event-edit]`);
  await page.waitForSelector('[data-test=calendar-event-dialog] form');
  await page.fill('[data-test=calendar-event-dialog] textarea', 'ZZ #326 ghi chú đã sửa');
  await page.click('[data-test=dialog-save]');
  await settle(page, 800);
  const edited = writesOf(page, w).at(-1);
  check('calendar-real', 'saving an edit of a real event is accepted (200)', edited?.status === 200, edited ? `${edited.method} ${edited.path} ${edited.status}` : 'no request');
  check('calendar-real', 'the list shows the edited notes', (await page.locator(`[data-event-id="${editId}"] [data-test=event-notes]`).innerText()).includes('ghi chú đã sửa'));
  for (const id of realIds) {
    await page.click(`[data-event-id="${id}"] [data-test=event-delete]`);
    await page.waitForSelector('[data-test=confirm-dialog]');
    await page.click('[data-test=confirm-dialog] [data-test=confirm-yes]');
    await page.waitForSelector(`[data-event-id="${id}"]`, { state: 'detached', timeout: 10000 }).catch(() => {});
    await settle(page, 400);
  }
  const deletes = writesOf(page, w).filter((r) => r.method === 'DELETE');
  check('calendar-real', 'each of the 7 synthetic events is deleted through the dialog (204)', deletes.length === 7 && deletes.every((r) => r.status === 204), fmt(deletes));
  const left = await page.evaluate(async (ids) => {
    const token = sessionStorage.getItem('omnicourse.session');
    const res = await fetch('/api/academic-calendar?program=APCS', { headers: { Authorization: `Bearer ${token}` } });
    return (await res.json()).events.filter((e) => ids.includes(e.id)).length;
  }, realIds);
  check('calendar-real', 'no synthetic event is left on staging', left === 0, `${left} left`);
}

async function noPermission(page, lang) {
  const first = lang === 'vi';
  for (const [route, id] of [['/admin/import', 'import'], ['/admin/calendar', 'calendar']]) {
    await open(page, route);
    await look(page, `a4-${id}`, { tab: first, keep: first, errors: false });
  }
}

/* ---------- run ---------- */

async function pass(browser, email, scenario, after) {
  const page = await newPage(browser, { width: 1280, height: 800, lang: 'vi' });
  await signIn(page, email);
  log(`signed in as ${email}; session token read: ${(await pageToken(page)) ? 'yes (not printed)' : 'no'}`);
  for (const width of WIDTHS) {
    for (const lang of LANGS) {
      log(`=== ${email} · ${width} px · ${lang} ===`);
      await page.setViewportSize({ width, height: width === 360 ? 780 : 800 });
      await setLang(page, lang);
      await scenario(page, lang);
    }
  }
  if (after) await after(page);
  check(email, 'no console error on any page', page.consoleErrors.length === 0, page.consoleErrors.slice(0, 3).join(' | ') || 'none');
  await page.context().close();
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: false, slowMo: SLOW_MS });
log(`Chrome ${browser.version()} (headed, slowMo ${SLOW_MS} ms, playwright-core ${PW_VERSION}) against ${BASE}`);
build = process.env.STAGING_BUILD ?? build;
log(`Staging build: ${build}`);
const only = process.env.ONLY?.split(',');
const runs = [
  ['import-catalog', 'b2-a3@example.com', importCatalog],
  ['import-links', 'b2-a1@example.com', importLinks],
  ['calendar', 'b2-a1@example.com', calendar],
  ['calendar-mock', 'b2-a1@example.com', calendarMock],
  ['a4', 'b2-a4@example.com', noPermission],
  ['calendar-real', 'b2-a1@example.com', calendarReal, calendarRealEditAndDelete],
];
for (const [name, email, scenario, after] of runs) if (only ? only.includes(name) : name !== 'calendar-real') await pass(browser, email, scenario, after);
await browser.close();
log(failureCount() ? `DONE with ${failureCount()} failed check(s)` : 'DONE, every check passed');
process.exit(failureCount() ? 1 : 0);
