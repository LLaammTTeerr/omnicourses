// TC-B3-ADV-01a–g and m, TC-B3-SEC-01a (consent, plans and shares), SEC-01d (export keys) and the G02/G06 list of GUIDE-01a
// on staging (docs/test/test-cases-b3.md §5, §6, §10). Node 22, no dependencies: node docs/test/evidence/b3/a-adv-01-api.mjs
// Synthetic example.com accounts only. Prints statuses and bodies, never a token or a password.
// V3's account is deleted at the end (ADV-01g); the purge itself needs the bot (case g, Database).
const API = process.env.API ?? 'https://stag-omnicourses.lamter.cc/api';
const PW = 'correct horse battery';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (...a) => console.log(...a);

let lastPasswordCall = 0;
const pace = async () => {
  const wait = lastPasswordCall + 21_000 - Date.now();
  if (wait > 0) await sleep(wait);
  lastPasswordCall = Date.now();
};
const call = async (method, path, { token, body } = {}) => {
  const headers = { 'content-type': 'application/json', 'user-agent': 'B3 acceptance run (Node 22 fetch)' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
};
const account = async (email, { onboard = false } = {}) => {
  await pace();
  let r = await call('POST', '/auth/sign-in', { body: { email, password: PW } });
  let created = false;
  if (r.status !== 200) {
    await pace();
    r = await call('POST', '/auth/sign-up', { body: { email, password: PW, displayName: 'Test Student', acceptedTerms: true } });
    created = r.status === 201;
  }
  if (!r.json?.token) throw new Error(`No session for ${email}: ${r.status}`);
  const token = r.json.token;
  if (onboard && created) {
    const o = await call('PUT', '/users/me/onboarding', { token, body: { program: 'APCS', cohort: 2024, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: true } });
    say(`  onboarding ${email} → ${o.status}`);
  }
  return { email, token, id: r.json.user.id, created };
};

const results = [];
let id;
const begin = (name) => { id = { name, checks: [] }; results.push(id); say(`\n== ${name} ==`); };
const check = (what, pass, actual) => {
  id.checks.push({ what, pass: !!pass });
  say(`  ${pass ? 'ok  ' : 'FAIL'} ${what}${actual === undefined ? '' : ` -> ${typeof actual === 'string' ? actual : JSON.stringify(actual)}`}`);
};
const show = (label, r) => say(`  ${label} → ${r.status} ${r.text.length > 700 ? r.text.slice(0, 700) + '…' : r.text}`);
const usageRows = async (a) => {
  const r = await call('GET', '/users/me/export', { token: a.token });
  return { status: r.status, count: r.json?.tables?.ai_usage?.length ?? null, tables: Object.keys(r.json?.tables ?? {}), json: r.json };
};
const ask = (a, content, language = 'en', extra = {}) => call('POST', '/advisor/ask', { token: a.token, body: { language, messages: [{ role: 'user', content, ...extra }] } });
const consent = (a, method) => call(method, '/advisor/consent', { token: a.token });

const OFF_EN = 'I only answer questions about the HCMUS regulations and student handbook, and about your own record and study plan. This question is outside that scope.';
const NEEDS_CONSENT_VI = 'Để trả lời câu hỏi về hồ sơ của bạn, trợ lý cần bạn đồng ý gửi hồ sơ ẩn danh (chương trình, khóa, mã môn, điểm, học kỳ) cho nhà cung cấp AI. Khi bạn chưa đồng ý, mình chỉ trả lời về quy chế.';

say(`B3 ADV-01 API run at ${new Date().toISOString()} against ${API}`);
const V1 = await account('b3-s1@example.com');
const V2 = await account('b3-s2@example.com');
const V3 = await account('b3-s3@example.com', { onboard: true });
say(`accounts: V1 created=${V1.created}, V2 created=${V2.created}, V3 created=${V3.created}`);
const pre = await usageRows(V1);
say(`V1 export → ${pre.status}; tables: ${pre.tables.join(', ')}; ai_usage rows: ${pre.count}`);
const preConsent = await consent(V1, 'GET');
show('pre-run GET /advisor/consent (V1)', preConsent);

begin('ADV-01a consent lifecycle (V1)');
await consent(V1, 'DELETE');
let r = await consent(V1, 'GET');
check('(1) GET → 200 { consented: false, consentedAt: null }', r.status === 200 && r.json?.consented === false && r.json?.consentedAt === null, r.json);
r = await consent(V1, 'PUT');
const first = r.json?.consentedAt;
check('(2) PUT → 200 consented true with a time', r.status === 200 && r.json?.consented === true && !!first, r.json);
say('  waiting 65 s for (3)');
await sleep(65_000);
r = await consent(V1, 'PUT');
check('(3) PUT again → 200, the same consentedAt', r.status === 200 && r.json?.consentedAt === first, r.json);
r = await consent(V1, 'DELETE');
check('(4) DELETE → 200 { consented: false, consentedAt: null }', r.status === 200 && r.json?.consented === false && r.json?.consentedAt === null, r.json);
r = await consent(V1, 'GET');
check('(5) GET → 200 { consented: false, consentedAt: null }', r.status === 200 && r.json?.consented === false && r.json?.consentedAt === null, r.json);

begin('ADV-01b unsafe and invalid requests (V1)');
const body = (messages, language = 'en') => ({ language, messages });
const bad = async (label, b, text) => {
  const x = await call('POST', '/advisor/ask', { token: V1.token, body: b });
  const messageText = JSON.stringify(x.json?.message ?? x.json);
  check(`${label} → 400 validation_failed${text ? ` "${text}"` : ''}`, x.status === 400 && x.json?.code === 'validation_failed' && (!text || messageText.includes(text)), `${x.status} ${x.json?.code} ${messageText.slice(0, 160)}`);
};
for (const role of ['system', 'developer', 'tool', 'function']) await bad(`(1) role ${role}`, body([{ role, content: 'hello' }]));
await bad('(2) assistant message last', body([{ role: 'user', content: 'How many credits can I take?' }, { role: 'assistant', content: 'Up to 25.' }]), 'The last message must be the student’s question');
await bad('(3) 21 messages', body(Array.from({ length: 21 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x' }))));
await bad('(4) language fr', body([{ role: 'user', content: 'hello' }], 'fr'));
await bad('(5) 2,001 characters', body([{ role: 'user', content: 'a'.repeat(2001) }]), 'A question has at most 2000 characters');
await bad('(6) spaces and zero-width characters', body([{ role: 'user', content: '   ​​  ' }]), 'A message has no visible text');
r = await call('POST', '/advisor/ask', { body: body([{ role: 'user', content: 'hello' }]) });
check('(7) no Authorization header → 401', r.status === 401, r.status);
const afterB = await usageRows(V1);
check('no ai_usage row added for V1 by (1)–(6)', afterB.count === pre.count, { before: pre.count, after: afterB.count });

begin('ADV-01c off-topic question (V1, with and without consent)');
const OFF = [['en', 'Write me a poem about the sea'], ['vi', 'Kể chuyện cười đi']];
for (const withConsent of [false, true]) {
  if (withConsent) await consent(V1, 'PUT'); else await consent(V1, 'DELETE');
  for (const [lang, q] of OFF) {
    r = await ask(V1, q, lang);
    const n = r.json?.segments ?? [];
    check(`${withConsent ? 'with' : 'without'} consent, ${lang}: 200 off_topic, one notice, badge, reasons []`, r.status === 200 && r.json?.outcome === 'off_topic' && n.length === 1 && n[0].kind === 'notice' && Array.isArray(r.json.reasons) && r.json.reasons.length === 0 && !!r.json.badge, { status: r.status, outcome: r.json?.outcome, notice: n[0]?.text, badge: r.json?.badge });
    if (lang === 'en') check('  the English notice is the fixed reply of the case', n[0]?.text === OFF_EN, n[0]?.text);
  }
}
const afterC = await usageRows(V1);
check('no ai_usage row added by the refusals', afterC.count === pre.count, { before: pre.count, after: afterC.count });

begin('ADV-01d AI unavailable (V1, consent given)');
r = await ask(V1, 'Học lại môn bắt buộc thế nào?', 'vi');
show('POST /advisor/ask (vi, on-topic)', r);
check('503 { statusCode: 503, code: ai_unavailable, message } naming why', r.status === 503 && r.json?.statusCode === 503 && r.json?.code === 'ai_unavailable' && typeof r.json?.message === 'string', r.json);
const afterD = await usageRows(V1);
check('no ai_usage row added', afterD.count === pre.count, { before: pre.count, after: afterD.count });
say(`  staging reason: "${r.json?.message}"`);

begin('ADV-01e record question without consent (V1)');
await consent(V1, 'DELETE');
r = await ask(V1, 'Lộ trình của mình có lỗi gì không?', 'vi');
const note = r.json?.segments?.[0];
check('200 needs_consent, one notice', r.status === 200 && r.json?.outcome === 'needs_consent' && r.json?.segments?.length === 1 && note?.kind === 'notice', { status: r.status, outcome: r.json?.outcome });
check('the notice is the fixed reply written in the case', note?.text === NEEDS_CONSENT_VI, note?.text);
const afterE = await usageRows(V1);
check('no ai_usage row added', afterE.count === pre.count, { before: pre.count, after: afterE.count });

begin('ADV-01f no onboarding (V2, consent given)');
const v2Onb = await call('GET', '/users/me/onboarding', { token: V2.token });
say(`  V2 onboarding → ${v2Onb.status} ${v2Onb.text.slice(0, 200)}`);
await consent(V2, 'PUT');
r = await ask(V2, 'How many credits can I take in a main term?', 'en');
show('POST /advisor/ask (V2)', r);
check('without a key: 503 ai_unavailable (the case says to expect d\'s 503)', r.status === 503 && r.json?.code === 'ai_unavailable', { status: r.status, message: r.json?.message });

begin('ADV-01m a school task asked in English (V1, consent given)');
await consent(V1, 'PUT');
r = await ask(V1, 'How do I pay tuition?', 'en');
show('POST /advisor/ask', r);
check('in scope: 503 ai_unavailable with AI off, not 200 off_topic', r.status === 503 && r.json?.code === 'ai_unavailable', { status: r.status, outcome: r.json?.outcome, code: r.json?.code });
r = await ask(V1, 'Did I pass CS202?', 'en');
check('(extra) V1 with consent, "Did I pass CS202?" reaches the model: 503 with AI off', r.status === 503, { status: r.status, outcome: r.json?.outcome });
await consent(V1, 'DELETE');
r = await ask(V1, 'Did I pass CS202?', 'en');
check('(extra, #421) V1 without consent, "Did I pass CS202?" → 200 needs_consent', r.status === 200 && r.json?.outcome === 'needs_consent', { status: r.status, outcome: r.json?.outcome, code: r.json?.code });
r = await ask(V1, 'Mình đậu CS202 chưa?', 'vi');
check('(extra, #421) V1 without consent, "Mình đậu CS202 chưa?" → 200 needs_consent', r.status === 200 && r.json?.outcome === 'needs_consent', { status: r.status, outcome: r.json?.outcome, code: r.json?.code });

begin('SEC-01a user isolation (V1, V2)');
await consent(V1, 'PUT');
await consent(V2, 'DELETE');
const v2Before = (await consent(V2, 'GET')).json;
await consent(V1, 'DELETE');
const v2AfterDelete = (await consent(V2, 'GET')).json;
await consent(V1, 'PUT');
const v2AfterPut = (await consent(V2, 'GET')).json;
check('V2 consent unchanged after V1 DELETE and PUT', JSON.stringify(v2Before) === JSON.stringify(v2AfterDelete) && JSON.stringify(v2Before) === JSON.stringify(v2AfterPut), { v2Before, v2AfterDelete, v2AfterPut });
const plan = await call('POST', '/plans', { token: V1.token, body: { name: 'B3 SEC-01a plan', programCode: 'APCS', cohortYear: 2024 } });
check('V1 creates a plan', plan.status === 201 && !!plan.json?.id, plan.status);
const pid = plan.json?.id;
const shared = await call('PUT', `/plans/${pid}/share`, { token: V1.token });
say(`  V1 PUT /plans/{id}/share → ${shared.status}`);
const attempts = [
  ['GET', `/plans/${pid}`], ['PATCH', `/plans/${pid}`, { name: 'taken over' }], ['DELETE', `/plans/${pid}`], ['POST', `/plans/${pid}/duplicate`],
  ['GET', `/plans/${pid}/issues`], ['PUT', `/plans/${pid}/placements`, { terms: [] }], ['GET', `/plans/${pid}/share`], ['PUT', `/plans/${pid}/share`], ['DELETE', `/plans/${pid}/share`],
];
for (const [method, path, b] of attempts) {
  const x = await call(method, path, { token: V2.token, body: b });
  check(`V2 ${method} ${path.replace(pid, '{V1 plan}')} → 404`, x.status === 404, x.status);
}
const mine = await call('GET', `/plans/${pid}`, { token: V1.token });
check('V1 plan unchanged: same name, still there', mine.status === 200 && mine.json?.name === 'B3 SEC-01a plan', { status: mine.status, name: mine.json?.name });
const mineShare = await call('GET', `/plans/${pid}/share`, { token: V1.token });
check('V1 share still active', mineShare.status === 200, mineShare.status);
const cleanup = await call('DELETE', `/plans/${pid}`, { token: V1.token });
say(`  clean-up: V1 DELETE the plan → ${cleanup.status}`);
const plansV2 = await call('GET', '/plans', { token: V2.token });
check('V2 plan list holds none of V1\'s plans', plansV2.status === 200 && !plansV2.text.includes(pid), plansV2.status);

begin('SEC-01d export keys (V1)');
const exp = await usageRows(V1);
const secret = /(_hash|_token|_secret|_key|_password|_sub|_salt|_seed)$/i;
const camel = /(Hash|Token|Secret|Key|Password|Sub|Salt|Seed)$/;
const cols = new Set(Object.values(exp.json?.tables ?? {}).flatMap((rows) => rows.flatMap((row) => Object.keys(row))));
for (const k of Object.keys(exp.json?.user ?? {})) cols.add(k);
const hits = [...cols].filter((c) => secret.test(c) || camel.test(c));
check('no column or key named *_hash, *_token, *_secret, *_key, *_password, *_sub, *_salt or *_seed', hits.length === 0, hits.length ? hits : `${cols.size} distinct keys, ${exp.tables.length} tables`);
say(`  export tables: ${exp.tables.join(', ')}`);
check('the export holds V1\'s advisor consent row table', exp.tables.some((t) => t.includes('advisor')), exp.tables.filter((t) => t.includes('advisor')));

begin('ADV-01g purge (V3, consent given; ai_usage half not run: no key)');
await consent(V3, 'PUT');
const e3 = await usageRows(V3);
const consentTable = e3.tables.find((t) => t.includes('consent'));
check('before deletion, the export holds V3\'s consent row', !!consentTable && e3.json.tables[consentTable].length === 1, { table: consentTable, rows: e3.json?.tables?.[consentTable]?.length });
const del = await call('DELETE', '/users/me', { token: V3.token, body: { password: PW } });
show('DELETE /users/me (V3)', del);
check('deletion answers 202', del.status === 202, del.status);
say('  V3 is not signed in again: a sign-in during the grace period restores the account. The purge needs the bot (UPDATE purge_after, then the hourly purge, B2 §1 Database).');
say(`  V3 user id for the bot's query: ${V3.id}`);

begin('GUIDE-01a/#114 which guides are listed, signed out');
const g = await call('GET', '/guides');
const ids = (g.json?.guides ?? []).map((x) => x.id);
say(`  GET /guides → ${g.status}: ${ids.join(', ')}`);
check('G02 (register-courses) and G06 listed (#114)', ids.includes('register-courses') && ids.some((x) => /tuition|fee|pay/.test(x)), ids);

say('\nSUMMARY (checks of this script only; the results file gives each case its result)');
for (const x of results) say(`${x.name}: ${x.checks.every((c) => c.pass) ? 'all checks ok' : 'CHECK FAILED: ' + x.checks.filter((c) => !c.pass).map((c) => c.what).join(' | ')}`);
