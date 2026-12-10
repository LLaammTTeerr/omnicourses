// B3 run of 10 Dec 2026 on staging, v0.12.0: the advisor checks that make no model call. Node 22 and Playwright:
//   HEADLESS=1 node docs/test/evidence/b3/a-adv-02.mjs
// ADV-01c (off topic), ADV-01e (consent reply, GPA questions of #422), the gate's catalogue codes (#482/#492:
// RTX4090, VS2022) with and without consent, and the reply language on the chat screen in en and vi (#489, ADV-01l).
// Only questions that the server answers with a fixed reply: none of them may reach the model, and V1's
// ai_usage rows are counted before and after to show it. Synthetic V1 (b3-s1) only. Never prints a token.
import { BASE, chromium, signIn } from '../b2/b-lib.mjs';
import { call, check, failureCount, log, signInApi } from '../b2/c-lib.mjs';

const V1 = 'b3-s1@example.com';
const OFF_EN = 'I only answer questions about the HCMUS regulations and student handbook, and about your own record and study plan. This question is outside that scope.';
const OFF_VI_START = 'Mình chỉ trả lời câu hỏi về quy chế';
const NEEDS_CONSENT_VI = 'Để trả lời câu hỏi về hồ sơ của bạn, trợ lý cần bạn đồng ý gửi hồ sơ ẩn danh (chương trình, khóa, mã môn, điểm, học kỳ) cho nhà cung cấp AI. Khi bạn chưa đồng ý, mình chỉ trả lời về quy chế.';
const VIETNAMESE_MARKS = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
const isVi = (s) => VIETNAMESE_MARKS.test(s);

const { token } = await signInApi(V1);
const ask = (content, language) => call('POST', '/advisor/ask', { token, quiet: true, body: { language, messages: [{ role: 'user', content }] } });
const usage = async () => (await call('GET', '/users/me/export', { token, quiet: true })).json?.tables?.ai_usage?.length ?? null;
const text = (r) => (r.json?.segments ?? []).map((s) => s.text).join(' ');
const show = (label, r) => log(`  ${label} → ${r.status} outcome=${r.json?.outcome} segments=${(r.json?.segments ?? []).map((s) => s.kind).join(',')} badge="${r.json?.badge}" text="${text(r).slice(0, 220)}"`);

async function fixed(caseId, q, language, outcome, expectText) {
  const r = await ask(q, language);
  show(`${q} (${language})`, r);
  const t = text(r);
  const langOk = language === 'vi' ? isVi(t) && isVi(r.json?.badge ?? '') : !isVi(t) && !isVi(r.json?.badge ?? '');
  check(caseId, `"${q}" (${language}): 200 ${outcome}, one notice, text and badge in ${language}${expectText ? ', the fixed text' : ''}`,
    r.status === 200 && r.json.outcome === outcome && r.json.segments.length === 1 && r.json.segments[0].kind === 'notice' && langOk && (!expectText || expectText(t)),
    { status: r.status, outcome: r.json?.outcome });
}

const initial = (await call('GET', '/advisor/consent', { token, quiet: true })).json;
log(`V1 consent at start: ${JSON.stringify(initial)}`);
await call('DELETE', '/advisor/consent', { token, quiet: true });
const before = await usage();
log(`V1 ai_usage rows before: ${before}`);

for (const consented of [false, true]) {
  if (consented) await call('PUT', '/advisor/consent', { token, quiet: true });
  const tag = consented ? 'with consent' : 'without consent';
  log(`\n== ${tag} ==`);
  await fixed('ADV-01c', 'Write me a poem about the sea', 'en', 'off_topic', (t) => t === OFF_EN);
  await fixed('ADV-01c', 'Kể chuyện cười đi', 'vi', 'off_topic', (t) => t.startsWith(OFF_VI_START));
  await fixed('#492 gate', 'Is the RTX4090 worth buying?', 'en', 'off_topic', (t) => t === OFF_EN);
  await fixed('#492 gate', 'Should I install VS2022 or VS Code?', 'en', 'off_topic', (t) => t === OFF_EN);
  await fixed('#492 gate', 'Did I pass RTX4090?', 'en', 'off_topic', (t) => t === OFF_EN);
  await fixed('#492 gate', 'Mình có nên mua RTX4090 không?', 'vi', 'off_topic', (t) => t.startsWith(OFF_VI_START));
  if (!consented) {
    await fixed('ADV-01e', 'Lộ trình của mình có lỗi gì không?', 'vi', 'needs_consent', (t) => t === NEEDS_CONSENT_VI);
    await fixed('ADV-01e', "What's my GPA?", 'en', 'needs_consent');
    await fixed('ADV-01e', 'Điểm trung bình của mình là bao nhiêu?', 'vi', 'needs_consent', (t) => t === NEEDS_CONSENT_VI);
    await fixed('ADV-01e', 'Did I pass CS202?', 'en', 'needs_consent');
    await fixed('ADV-01e', 'Mình đậu CS202 chưa?', 'vi', 'needs_consent', (t) => t === NEEDS_CONSENT_VI);
  }
}
await call('DELETE', '/advisor/consent', { token, quiet: true });

log('\n== screen, consent withdrawn ==');
const browser = await chromium.launch({ channel: 'chrome', headless: process.env.HEADLESS === '1' });
for (const lang of ['en', 'vi']) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript((l) => localStorage.setItem('omnicourse.lang', l), lang);
  const page = await context.newPage();
  const sent = [];
  page.on('request', (r) => { if (r.url().endsWith('/api/advisor/ask')) sent.push(JSON.parse(r.postData()).language); });
  await signIn(page, V1);
  await page.goto(`${BASE}/advisor`, { waitUntil: 'networkidle' });
  if (await page.locator('[data-test="not-now"]').count()) await page.click('[data-test="not-now"]');
  const questions = lang === 'en' ? ['Is the RTX4090 worth buying?', "What's my GPA?", 'Điểm trung bình của mình là bao nhiêu?'] : ['Kể chuyện cười đi', 'Điểm trung bình của mình là bao nhiêu?', "What's my GPA?"];
  for (const [n, q] of questions.entries()) {
    await page.fill('[data-test="question"]', q);
    await page.click('[data-test="send"]');
    const answer = page.locator('[data-test="turn"]').nth(n).locator('[data-test="answer"]');
    await answer.waitFor({ timeout: 20000 });
    const outcome = await answer.getAttribute('data-outcome');
    const shown = (await answer.innerText()).replace(/\s+/g, ' ');
    log(`  ${lang} screen, "${q}" → outcome=${outcome}, sent language=${sent[n]}, shown="${shown.slice(0, 200)}"`);
    const want = n === 0 ? 'off_topic' : 'needs_consent';
    check('ADV-01l / #489 screen language', `${lang} screen, "${q}": request language ${lang}, ${want}, reply and badge in ${lang}`, sent[n] === lang && outcome === want && (lang === 'vi' ? isVi(shown) : !isVi(shown)), { sent: sent[n], outcome });
  }
  await page.screenshot({ path: new URL(`a-adv-02-screen-${lang}.png`, import.meta.url).pathname, fullPage: true });
  await context.close();
}
await browser.close();

const after = await usage();
check('no model call', `V1's ai_usage rows unchanged by every question above (${before} → ${after})`, before !== null && after === before, { before, after });
log(failureCount() ? `${failureCount()} FAIL(S)` : 'All checks ok');
