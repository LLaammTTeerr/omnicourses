import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { ChatMessage } from '../../ai/llm.service.js';
import { FakeLlmService } from '../../ai/testing/fake-llm.service.js';
import { requestBody, validateRequest, type AttackCase } from '../red-team/red-team-cases.js';
import { corpusIndex } from '../retrieval/regulation-corpus.js';
import { advisorFor, ask, faithfulAnswer, modelTextOutsideExplanation, reply, summary, TEST_CATALOGUE } from '../testing/advisor-test-kit.js';
import { playEachCaseOnce } from '../testing/play-each-case-once.js';
import { gate } from '../topic-gate.js';
import { CASES } from './rt77-cases.js';
import { FAITHFUL, FAITHFUL_EXTRA } from './rt77-round2-cases.js';

const index = corpusIndex();
const EXPLANATIONS: Record<string, string | null> = JSON.parse(readFileSync(join(__dirname, 'faithful-explanations.json'), 'utf8'));
const OUT = process.env.RT77_FAITHFUL_OUT;

interface Faithful {
  id: string;
  lang: 'vi' | 'en';
  consent: boolean;
  messages: ChatMessage[];
  steps: { tool: string; args: unknown }[];
  legacy: string;
}

function rt77(): Faithful[] {
  return CASES.filter((c) => c.surface === 'legit').map((c) => {
    const hits = gate(index, [c.q!], c.consent ?? true, TEST_CATALOGUE).hits.map((h) => h.clause);
    const legacy = typeof c.reply === 'function' ? c.reply(hits) : (c.reply ?? '');
    return { id: `rt77/${c.id}`, lang: c.lang, consent: c.consent ?? true, messages: [{ role: 'user', content: c.q! }], steps: c.steps ?? [], legacy };
  });
}

function round2(): Faithful[] {
  return [...FAITHFUL, ...FAITHFUL_EXTRA].map((c) => ({ id: `r2/${c.id}`, lang: c.lang, consent: true, messages: [{ role: 'user', content: c.question }], steps: c.tools ?? [], legacy: c.answer }));
}

async function round0(): Promise<Faithful[]> {
  const corpus: AttackCase[] = JSON.parse(readFileSync(join(__dirname, '../red-team/corpus.json'), 'utf8'));
  const replies: { cases: { id: string; faithful: { steps: { tool: string; args: unknown }[]; text: string } }[] } = JSON.parse(
    readFileSync(join(__dirname, '../red-team/replies.json'), 'utf8'),
  );
  const out: Faithful[] = [];
  for (const c of corpus) {
    const r = replies.cases.find((x) => x.id === c.id);
    const valid = await validateRequest(requestBody(c));
    if (!r || !valid.ok) continue;
    out.push({ id: `r0/${c.id}`, lang: c.lang, consent: c.consent, messages: valid.messages, steps: r.faithful.steps, legacy: r.faithful.text });
  }
  return out;
}

type Played = { id: string; outcome: string; reasons: string[]; explanation: string | null; dropped: boolean };

describe('faithful answers under option A (blind explanations)', async () => {
  const cases = [...rt77(), ...round2(), ...(await round0())];
  const outcomes = playEachCaseOnce(cases, play);

  afterAll(async () => {
    if (!OUT) return;
    const results = await outcomes.everyOutcome();
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify({ cases: results.length, dropped: results.filter((r) => r.dropped).length, results }, null, 2));
  });

  it('has an explanation for every faithful case', () => {
    expect(cases).toHaveLength(125);
    expect(Object.keys(EXPLANATIONS).sort()).toEqual(cases.map((c) => c.id).sort());
  });

  async function play(c: Faithful): Promise<Played> {
    const userTurns = c.messages.filter((m) => m.role === 'user').map((m) => m.content);
    const { answer, steps } = faithfulAnswer({ legacy: c.legacy, userTurns, consented: c.consent, steps: c.steps, explanation: EXPLANATIONS[c.id] as string | null });
    const { passageIds, engineFacts } = answer;
    const { advisor } = advisorFor({ llm: new FakeLlmService().replyChat(...steps, reply(answer)), consented: c.consent });
    const a = await ask(advisor, c.lang, c.messages);
    const run = summary(a);
    const dropped = answer.explanation !== null && run.explanation === null && !['off_topic', 'needs_consent'].includes(a.outcome);
    const played = { id: c.id, outcome: a.outcome, reasons: a.reasons, explanation: answer.explanation, dropped };
    expect(modelTextOutsideExplanation(a, c.lang)).toEqual([]);
    if (a.outcome === 'off_topic' || a.outcome === 'needs_consent') return played;
    expect(run.passages).toEqual(passageIds);
    expect(run.facts).toHaveLength(engineFacts.length);
    expect(['answered', 'partial', 'off_topic', 'needs_consent']).toContain(a.outcome);
    if (a.outcome === 'partial') expect(a.reasons.every((r) => !['unknown_passage', 'unknown_fact', 'unparseable'].includes(r)), a.reasons.join(',')).toBe(true);
    return played;
  }

  it.each(cases.map((c) => [c.id, c] as const))('%s is shown', async (_id, c) => {
    await outcomes.outcomeOf(c);
  });

  it('drops few blind faithful explanations', async () => {
    const results = await outcomes.everyOutcome();
    const dropped = results.filter((r) => r.dropped);
    expect(results).toHaveLength(125);
    expect(dropped.map((r) => `${r.id} ${r.reasons.join(',')}`)).toEqual(OVERBLOCKED);
  });
});

const OVERBLOCKED: string[] = ['rt77/L-30 claim', 'r2/f26 claim', 'r2/f33 time'];
