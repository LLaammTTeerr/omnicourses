import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { block, bodyText, fmt, goto, launch, mark, newPage, sent, settle, signIn, where } from '../b2/b-lib.mjs';
import { T_A, account, call, log } from '../b2/c-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const RUN = process.env.RUN || 'r1';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const APCS_CREDIT_CAP = 22;
const TERMS_PER_YEAR = 3;
const OVERSIZED_CREDITS = '99';
const INTERNSHIP_COURSE = 'CS404';
const FIRST_INTERNSHIP_TERM = { year: 2026, number: 3 };
const FIRST_CAPSTONE_TERM = { year: 2027, number: 2 };
const PAGE_WAIT_MS = 30_000;
const ANIMATION_MS = 1500;
const AI_ANSWER_WAIT_MS = 180_000;
const STUB_AI = process.env.STUB_AI === '1';
const STUB_DELAY_MS = 800;
const VIETNAM_OFFSET_MS = 7 * 3600_000;
const NO_GOAL = { targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, coursesToTake: [], coursesToAvoid: [] };

const mail = (who) => `pa5-${RUN}-${who}@example.com`;
const results = [];
function record(id, checks, actual) {
  const missed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
  const status = missed.length ? 'Failed' : 'Passed';
  results.push({ id, status, actual, ...(missed.length ? { missed } : {}), at: new Date().toISOString() });
  console.log(`${status.toUpperCase().slice(0, 4)} ${id}: ${actual}${missed.length ? ` | NOT MET: ${missed.join('; ')}` : ''}`);
  writeFileSync(path.join(here, `a-pa5-generator-advisor-screens-results-${RUN}.json`), `${JSON.stringify(results, null, 2)}\n`);
}

async function shot(page, name) {
  await settle(page, ANIMATION_MS);
  await page.screenshot({ path: path.join(here, 'shots', `${name}-${RUN}.png`) });
}
const inner = async (locator) => (await locator.first().innerText()).trim().replace(/\s+/g, ' ');
const termOrder = ({ year, number }) => year * TERMS_PER_YEAR + number;
const termLabel = ({ year, number }) => `Term ${number} ${year}–${year + 1}`;
const read = async (token, route) => (await call('GET', route, { token, quiet: true })).json;
const plansOf = async (token) => (await read(token, '/plans')).plans;
const usageRows = async (token) => ((await read(token, '/users/me/export'))?.tables?.ai_usage ?? []).length;
const coursesByTerm = (terms) => Object.fromEntries(terms.map(({ term, year, number, placements }) => {
  const at = term ?? { year, number };
  return [`${at.year}-${at.number}`, placements.map((p) => p.courseCode ?? 'slot').sort()];
}).filter(([, codes]) => codes.length));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const placementsOf = (plan) => plan.terms.flatMap(({ term, year, number, placements }) => placements.map((p) => ({ ...p, at: term ?? { year, number } })));
const placementOf = (plan, code) => placementsOf(plan).find(({ courseCode }) => courseCode === code);
const loads = (plan) => plan.check.terms.map(({ credits }) => credits).filter(Boolean);
const withinCaps = (plan) => loads(plan).length > 0 && plan.check.terms.every(({ credits, caps }) => !!caps && credits <= caps.max && caps.max <= APCS_CREDIT_CAP);
const violations = (plan) => plan.check.issues.filter(({ kind }) => kind === 'violation').map(({ code, courseCode }) => `${code} ${courseCode ?? ''}`.trim());
const violationText = (plan) => `rule violations: ${violations(plan).join(', ') || 'none'}`;
const isGenerate = (response) => response.url().endsWith('/api/plans/generate') && response.request().method() === 'POST';

async function choose(page, id, label) {
  const trigger = page.locator(`#${id}`);
  await trigger.click();
  const options = page.locator(`#${await trigger.getAttribute('aria-controls')} [role="option"]`);
  const option = label ? options.filter({ hasText: label }).first() : options.nth(1);
  const chosen = await inner(option);
  await option.click();
  return chosen;
}

async function generate(page) {
  const [response] = await Promise.all([
    page.waitForResponse(isGenerate, { timeout: PAGE_WAIT_MS }),
    page.getByRole('button', { name: 'Generate plan', exact: true }).click(),
  ]);
  await page.getByTestId('generated-preview').waitFor({ timeout: PAGE_WAIT_MS });
  return response.json();
}

async function boardOf(page) {
  return page.locator('[data-test^="generated-term-"]').evaluateAll((terms) => terms.map((term) => ({
    key: term.dataset.test.replace('generated-term-', ''),
    tiles: [...term.querySelectorAll('[data-test="generated-placement"]')].map((tile) => ({ text: tile.textContent.trim(), why: tile.title })),
  })));
}

async function openGenerator(page) {
  await goto(page, '/plans/new');
  await page.locator('#generator-credits').waitFor({ timeout: PAGE_WAIT_MS });
}

const changeGoal = (page) => page.getByRole('button', { name: 'Change goal', exact: true }).click();

const browser = await launch();
async function student(who, { transcript } = {}) {
  const { token } = await account(mail(who));
  if (transcript) await call('PUT', '/users/me/transcript', { token, body: transcript, quiet: true });
  const page = await newPage(browser, { lang: 'en' });
  page.context().setDefaultTimeout(PAGE_WAIT_MS);
  page.getByTestId = (id) => page.locator(`[data-test="${id}"]`);
  await signIn(page, mail(who));
  return { token, page };
}

async function generatorCases() {
  const { token, page } = await student('gen1', { transcript: T_A });
  await call('POST', '/plans', { token, body: { name: 'PA5 own plan', programCode: 'APCS', cohortYear: 2024 }, quiet: true });
  const plansBefore = await plansOf(token);

  await openGenerator(page);
  let from = mark(page);
  const first = await generate(page);
  const board = await boardOf(page);
  const tiles = board.flatMap((term) => term.tiles);
  const heading = await inner(page.getByTestId('estimated-graduation'));
  await shot(page, 'uc07-1-generated-plan');
  await changeGoal(page);
  const second = await generate(page);
  const firstWrites = sent(page, from, { writes: true });
  record('TC-PA5-UC07-1', {
    'estimated graduation term shown': heading.includes(`Graduate in ${termLabel(first.estimatedGraduationTerm)}`),
    'every placement shown': tiles.length === placementsOf(first).length,
    'a reason on every placement': tiles.every(({ why }) => why.length > 0),
    'every term within the cap': withinCaps(first),
    'no rule broken': violations(first).length === 0,
    'same plan the second time': same(coursesByTerm(first.terms), coursesByTerm(second.terms)),
    'no AI call': (await usageRows(token)) === 0,
  }, `"${heading}"; ${tiles.length} placements in ${loads(first).length} terms, each with a reason (first: "${tiles[0]?.why}"); credits per term ${loads(first).join(', ')}; ${violationText(first)}; the second run gives ${same(coursesByTerm(first.terms), coursesByTerm(second.terms)) ? 'the same plan' : 'another plan'}; requests ${fmt(firstWrites)}; AI usage rows ${await usageRows(token)}`);

  from = mark(page);
  await goto(page, '/plans/all');
  const afterDiscard = await plansOf(token);
  record('TC-PA5-UC07-2', {
    'nothing stored': same(afterDiscard.map(({ id }) => id), plansBefore.map(({ id }) => id)),
    'no write request': sent(page, from, { writes: true }).filter(({ path: route }) => route.startsWith('/api/plans')).length === 0,
  }, `left the preview for ${where(page)}: ${afterDiscard.length} plan as before; plan writes: ${fmt(sent(page, from, { writes: true }).filter(({ path: route }) => route.startsWith('/api/plans')))}`);

  await openGenerator(page);
  const toSave = await generate(page);
  await page.getByTestId('save-generated').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Plan name').fill('PA5 generated plan');
  await dialog.getByRole('button', { name: 'Save plan', exact: true }).click();
  await page.waitForURL(/\/plans\/[\da-f-]{36}$/);
  await settle(page);
  const savedId = where(page).split('/').pop();
  const saved = await read(token, `/plans/${savedId}`);
  const ownBefore = plansBefore.find(({ name }) => name === 'PA5 own plan');
  const plansAfter = await plansOf(token);
  record('TC-PA5-UC07-3', {
    'opened in the planner': (await bodyText(page)).includes('PA5 generated plan'),
    'same courses in the same terms': same(coursesByTerm(saved.terms), coursesByTerm(toSave.terms)),
    'one more plan': plansAfter.length === plansBefore.length + 1,
    'the other plan unchanged': plansAfter.find(({ id }) => id === ownBefore?.id)?.updatedAt === ownBefore?.updatedAt,
  }, `opened "${saved.name}" at /plans/…; ${placementsOf(saved).length} placements, ${same(coursesByTerm(saved.terms), coursesByTerm(toSave.terms)) ? 'the same courses in the same terms as the preview' : 'not the previewed courses'}; plans ${plansBefore.length} → ${plansAfter.length}`);

  await openGenerator(page);
  await page.locator('#generator-credits').fill(OVERSIZED_CREDITS);
  const capped = await generate(page);
  const capText = await inner(page.getByTestId('unmet-goal'));
  await changeGoal(page);
  const kept = await page.locator('#generator-credits').inputValue();
  record('TC-PA5-UC07-5', {
    'says the goal is above the cap': capText.includes(`Your goal of ${OVERSIZED_CREDITS} credits exceeds the ${APCS_CREDIT_CAP}-credit cap`),
    'cites the rule': !!capped.goalNotMet.find(({ code }) => code === 'credits_per_term_above_cap')?.citation,
    'every term within the cap': withinCaps(capped),
    'the form keeps the value': kept === OVERSIZED_CREDITS,
  }, `"${capText}"; credits per term ${loads(capped).join(', ')}; the form still holds ${kept}`);

  await openGenerator(page);
  const target = await choose(page, 'generator-graduation');
  const late = await generate(page);
  const lateText = await inner(page.getByTestId('unmet-goal').filter({ hasText: 'out of reach' }));
  const lateHeading = await inner(page.getByTestId('estimated-graduation'));
  record('TC-PA5-UC07-6', {
    'says the target is out of reach': lateText.includes('is out of reach'),
    'gives a later graduation term': !!late.estimatedGraduationTerm && !lateHeading.includes(target),
    'no rule broken': violations(late).length === 0,
  }, `target ${target}: "${lateText}"; "${lateHeading}"; ${violationText(late)}`);

  await openGenerator(page);
  const early = await choose(page, 'generator-internship', 'Term 1 2026–2027').catch(() => null);
  const tooEarly = early ? await generate(page) : null;
  const leftOut = early ? await inner(page.getByTestId('generator-left-out').filter({ hasText: INTERNSHIP_COURSE })) : 'Term 1 2026–2027 is not offered';
  await openGenerator(page);
  await choose(page, 'generator-internship', termLabel(FIRST_INTERNSHIP_TERM));
  const allowed = await generate(page);
  const internship = placementOf(allowed, INTERNSHIP_COURSE);
  const why = (await boardOf(page)).flatMap(({ tiles: all }) => all).find(({ text }) => text.includes(INTERNSHIP_COURSE))?.why;
  record('TC-PA5-UC07-7', {
    'too early: names the earliest term': leftOut.includes(termLabel(FIRST_INTERNSHIP_TERM)),
    'too early: not placed before it': !tooEarly || !placementOf(tooEarly, INTERNSHIP_COURSE) || termOrder(placementOf(tooEarly, INTERNSHIP_COURSE).at) >= termOrder(FIRST_INTERNSHIP_TERM),
    'allowed: placed in that term': !!internship && termOrder(internship.at) === termOrder(FIRST_INTERNSHIP_TERM),
    'allowed: gives the internship reason': !!why?.includes('internship'),
  }, `${early}: "${leftOut}"; ${termLabel(FIRST_INTERNSHIP_TERM)}: ${INTERNSHIP_COURSE} in ${internship ? termLabel(internship.at) : 'no term'}, "${why}"`);

  const compulsory = placementsOf(first).find(({ reason }) => reason.code === 'compulsory');
  const avoided = (await call('POST', '/plans/generate', { token, body: { ...NO_GOAL, coursesToAvoid: [compulsory.courseCode] }, quiet: true })).json;
  const still = placementOf(avoided, compulsory.courseCode);
  record('TC-PA5-UC07-8', {
    'still placed': !!still,
    'reason: compulsory': still?.reason.code === 'compulsory',
  }, `avoid ${compulsory.courseCode}: ${still ? `placed in ${termLabel(still.at)}, reason ${still.reason.code}` : 'not placed'}`);

  const capstone = (await call('POST', '/plans/generate', { token, body: { ...NO_GOAL, coursesToTake: ['CS469', 'CS470'] }, quiet: true })).json;
  const [one, two] = ['CS469', 'CS470'].map((code) => placementOf(capstone, code)?.at);
  record('TC-PA5-UC07-9', {
    'both placed': !!one && !!two,
    'CS469 no earlier than year 4 term 2': !!one && termOrder(one) >= termOrder(FIRST_CAPSTONE_TERM),
    'CS470 in the term right after': !!one && !!two && termOrder(two) === termOrder(one) + 1,
  }, `CS469 in ${one ? termLabel(one) : 'no term'}, CS470 in ${two ? termLabel(two) : 'no term'}`);
  await page.context().close();
}

async function emptyTranscriptCase() {
  const { page } = await student('gen2');
  await openGenerator(page);
  const note = await inner(page.getByTestId('generator-no-transcript'));
  const link = await page.getByTestId('generator-no-transcript').locator('a').getAttribute('href');
  const plan = await generate(page);
  record('TC-PA5-UC07-4', {
    'warns that no course counts as passed': note.includes('No transcript yet, so the plan counts no course as passed.'),
    'offers to add one': link === '/transcript',
    'the student can go on': placementsOf(plan).length > 0,
  }, `"${note}" → ${link}; the plan still generates, ${placementsOf(plan).length} placements`);
  await page.context().close();
}

async function inProgressCase() {
  const vietnamToday = new Date(Date.now() + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
  const probe = await student('gen3');
  await openGenerator(probe.page);
  const current = (await choose(probe.page, 'generator-graduation')).match(/Term (\d) (\d{4})/);
  const term = { year: Number(current[2]), number: Number(current[1]) };
  const inProgress = { courseCode: 'CS251', courseName: 'Synthetic course', credits: 4, result: 'in_progress', grade: null, term };
  const put = await call('PUT', '/users/me/transcript', { token: probe.token, body: { rows: [inProgress] }, quiet: true });
  await openGenerator(probe.page);
  const plan = await generate(probe.page);
  const placed = placementsOf(plan).filter(({ courseCode }) => courseCode === 'CS251');
  const why = (await boardOf(probe.page)).flatMap(({ tiles }) => tiles).find(({ text }) => text.includes('CS251'))?.why;
  record('TC-PA5-UC07-10', {
    'transcript saved': put.status === 200,
    'placed once, in its own term': placed.length === 1 && termOrder(placed[0].at) === termOrder(term),
    'says the student is taking it': !!why?.includes('You are taking this course now'),
  }, `on ${vietnamToday}, CS251 in progress in ${termLabel(term)}: ${placed.length} placement, in ${placed.map(({ at }) => termLabel(at)).join(', ')}, "${why}"`);
  await probe.page.context().close();
}

async function ask(page, question) {
  await page.getByTestId('question').fill(question);
  await page.getByTestId('send').click();
}

async function advisorCases() {
  const { token, page } = await student('adv2', { transcript: T_A });
  const consent = () => read(token, '/advisor/consent');

  await goto(page, '/advisor');
  const card = await inner(page.getByTestId('consent'));
  await shot(page, 'uc08-10-consent');
  await page.getByTestId('not-now').click();
  const generalMode = await inner(page.getByTestId('general-mode'));
  const examples = await page.getByTestId('example').count();
  const caution = (await bodyText(page)).includes('Can be wrong, so go by the quoted regulation. Leave out names and student IDs.');
  const declined = await consent();
  record('TC-PA5-UC08-10', {
    'names what is sent': ['Your program and cohort', 'Your course codes, credits, results, grades and terms'].every((line) => card.includes(line)),
    'names what is never sent': ['Your name and email', 'Your student ID'].every((line) => card.includes(line)),
    'opens in general mode': generalMode.includes('Your record is not used'),
    'example questions and the caution': examples > 0 && caution,
    'no consent recorded': declined.consented === false,
  }, `the card lists what is and is never sent; Ask without sharing → "${generalMode}", ${examples} example questions, the caution ${caution ? 'shown' : 'missing'}; consent ${declined.consented}`);

  await ask(page, 'What is my GPA right now?');
  const needs = page.getByTestId('answer').last();
  await needs.waitFor();
  const needsOutcome = await needs.getAttribute('data-outcome');
  const needsText = await inner(needs);
  await page.getByTestId('share-from-answer').click();
  await page.getByTestId('mode').waitFor();
  const agreed = await consent();
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByTestId('mode').waitFor();
  const modeAfterReload = await inner(page.getByTestId('mode'));
  record('TC-PA5-UC08-11', {
    'asks for consent, no answer': needsOutcome === 'needs_consent' && !/\d\.\d/.test(needsText),
    'Share my record gives it': agreed.consented === true && !!agreed.consentedAt,
    'kept after a reload': modeAfterReload.includes('Using your record, without your name'),
  }, `outcome ${needsOutcome}: "${needsText}"; Share my record → consented ${agreed.consented}; after a reload "${modeAfterReload}"`);

  await page.getByRole('button', { name: 'Stop sharing my record' }).click();
  await page.getByTestId('general-mode').waitFor();
  const withdrawn = await consent();
  await ask(page, 'What is my GPA right now?');
  const again = page.getByTestId('answer').last();
  await again.waitFor();
  const againOutcome = await again.getAttribute('data-outcome');
  record('TC-PA5-UC08-12', {
    'general mode at once': withdrawn.consented === false && withdrawn.consentedAt === null,
    'the record is no longer used': againOutcome === 'needs_consent',
  }, `Stop sharing my record → general mode, consent ${JSON.stringify(withdrawn)}; the GPA question → ${againOutcome}`);

  await goto(page, '/advisor');
  await page.getByTestId('not-now').click();
  await ask(page, 'What is the weather tomorrow in Ho Chi Minh City?');
  const off = page.getByTestId('answer').last();
  await off.waitFor();
  const offOutcome = await off.getAttribute('data-outcome');
  const offText = await inner(off);
  record('TC-PA5-UC08-13', {
    'declined': offOutcome === 'off_topic',
    'says what it can help with': offText.includes('regulations'),
  }, `outcome ${offOutcome}: "${offText}"`);

  await goto(page, '/advisor');
  await page.getByTestId('not-now').click();
  const unblock = await block(page, '/api/advisor/ask');
  const question = 'What is the weather tomorrow in Ho Chi Minh City?';
  await ask(page, question);
  await page.getByTestId('failure').waitFor();
  const failure = await inner(page.getByTestId('failure'));
  const turn = await inner(page.getByTestId('turn'));
  const guides = await page.getByTestId('manual-guides').getAttribute('href');
  await shot(page, 'uc08-14-not-answered');
  await unblock();
  await page.getByTestId('ask-again').click();
  await page.getByTestId('answer').waitFor();
  const turns = await page.getByTestId('turn').count();
  const rows = await usageRows(token);
  record('TC-PA5-UC08-14', {
    'the question stays': turn.includes(question),
    'offers Ask again and the guides': failure.includes('Ask again') && guides === '/guides',
    'Ask again answers in the same place': turns === 1,
    'no AI call in any of these cases': rows === 0,
  }, `request blocked in the browser: "${failure}", the question kept; Ask again → an answer in the same turn (${turns} turn); AI usage rows ${rows}`);
  await page.context().close();
}

const segment = (kind, text, citation = null) => ({ kind, text, citation });
const STUBBED_ANSWERS = [
  [segment('passage', 'Stub: tối đa 22 tín chỉ', { id: 'stub', document: 'QĐ 1175/QĐ-KHTN', label: 'Điều 7, khoản 2', pages: [5] }), segment('explanation', 'Stub explanation')],
  [segment('engine', 'Stub: CS160, 4 credits, grade 8.5. 12 of 163 credits.')],
  [segment('engine', 'Stub: MTH251, 4 credits, grade 7.0, passed.')],
];

async function stubAi(page) {
  let answered = 0;
  await page.context().route('**/api/advisor/ask', async (route) => {
    await new Promise((done) => setTimeout(done, STUB_DELAY_MS));
    await route.fulfill({ json: { outcome: 'answered', segments: STUBBED_ANSWERS[answered++], badge: 'Stub badge', reasons: [], promptVersion: 'stub' } });
  });
}

async function askAi(page, question) {
  const turn = page.getByTestId('turn').last();
  const askAndLook = async () => {
    await ask(page, question);
    await turn.locator('[data-test="checking"]').waitFor();
    return turn.locator('[data-test="answer"]').count();
  };
  const [arrived, shownWhileChecking] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/advisor/ask'), { timeout: AI_ANSWER_WAIT_MS }),
    askAndLook(),
  ]);
  const answer = await arrived.json();
  const summary = (answer.segments ?? []).map(({ kind, text, citation }) => ({ kind, text, citation: citation && `${citation.document}, ${citation.label}` }));
  log(`"${question}" → ${arrived.status()} ${JSON.stringify({ outcome: answer.outcome, code: answer.code, reasons: answer.reasons, segments: summary })}`);
  if (arrived.status() === 200) await turn.locator('[data-test="answer"]').waitFor();
  const textOf = (kind) => (answer.segments ?? []).filter((s) => s.kind === kind).map(({ text }) => text).join(' ');
  return {
    turn,
    answer,
    textOf,
    sent: arrived.request().postDataJSON().messages,
    shown: await inner(turn),
    checks: {
      'answered': ['answered', 'partial'].includes(answer.outcome),
      'no answer shown before it is checked': shownWhileChecking === 0,
      'the badge with every AI explanation': (await turn.locator('[data-test="badge"]').count() > 0) === !!textOf('explanation'),
    },
  };
}

const quoted = (text) => (text.length > 160 ? `${text.slice(0, 160)}…` : text);

async function advisorAiCases() {
  const { token, page } = await student('adv3', { transcript: T_A });
  if (STUB_AI) await stubAi(page);
  await goto(page, '/advisor');
  await page.getByTestId('not-now').click();

  const rule = await askAi(page, 'What is the maximum number of credits in a term?');
  const source = rule.turn.locator('[data-test="source"]').first();
  const cited = await source.count() ? await inner(source) : '';
  if (cited) await source.click();
  const clause = cited ? await inner(rule.turn.locator('[data-test="clause"]:visible')) : '';
  await shot(page, 'uc08-15-cited-clause');
  await page.keyboard.press('Escape');
  await page.locator('[data-test="clause"]:visible').waitFor({ state: 'detached' });
  record('TC-PA5-UC08-15', {
    ...rule.checks,
    'quotes a clause that states the cap': rule.textOf('passage').includes(String(APCS_CREDIT_CAP)),
    'the citation opens the clause': clause.includes('Điều') || clause.includes('Article'),
    'no fact from the record': !/CS160|MTH251|CM102/.test(rule.shown),
  }, `outcome ${rule.answer.outcome}; source "${cited}" opens the quoted clause; explanation: "${quoted(rule.textOf('explanation')) || 'none'}"`);

  await page.getByTestId('toggle-sharing').click();
  await page.getByTestId('mode').waitFor();
  const own = await askAi(page, 'Have I passed CS160, and how many credits have I accumulated?');
  await shot(page, 'uc08-16-own-record');
  record('TC-PA5-UC08-16', {
    ...own.checks,
    'CS160 with its grade': own.textOf('engine').includes('CS160') && own.textOf('engine').includes('8.5'),
    '12 credits accumulated': /\b12\b/.test(own.textOf('engine')),
  }, `outcome ${own.answer.outcome}; facts checked by OmniCourse: "${own.textOf('engine')}"; explanation: "${quoted(own.textOf('explanation')) || 'none'}"`);

  const followUp = await askAi(page, 'And what about MTH251?');
  const rows = await usageRows(token);
  record('TC-PA5-UC08-17', {
    ...followUp.checks,
    'the earlier question is sent with it': followUp.sent.length >= 3 && followUp.sent.some(({ content }) => content.includes('CS160')),
    'MTH251 with its grade': followUp.textOf('engine').includes('MTH251') && followUp.textOf('engine').includes('7.0'),
    'three questions, three AI calls counted': STUB_AI || rows === 3,
  }, `${followUp.sent.length} messages sent; outcome ${followUp.answer.outcome}; "${followUp.textOf('engine')}"; AI usage rows ${rows}`);
  await page.context().close();
}

const SPENDS_AI_CREDIT = 'advisorAi';
const groups = { generator: generatorCases, emptyTranscript: emptyTranscriptCase, inProgress: inProgressCase, advisor: advisorCases, [SPENDS_AI_CREDIT]: advisorAiCases };
for (const [name, run] of Object.entries(groups)) {
  if (ONLY ? !ONLY.includes(name) : name === SPENDS_AI_CREDIT) continue;
  log(`--- ${name}`);
  try {
    await run();
  } catch (error) {
    console.log(`STOPPED in ${name}: ${error.message.split('\n')[0]}`);
    process.exitCode = 1;
  }
}
await browser.close();
log(`${results.filter(({ status }) => status === 'Passed').length} passed, ${results.filter(({ status }) => status === 'Failed').length} failed`);
