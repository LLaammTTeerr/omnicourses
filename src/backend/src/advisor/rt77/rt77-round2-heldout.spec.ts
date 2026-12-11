import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { FakeLlmService } from '../../ai/testing/fake-llm.service.js';
import type { ModelAnswer } from '../advisor-answer.js';
import { corpusIndex } from '../retrieval/regulation-corpus.js';
import { advisorFor, anchoredFrom, ask, factIdsFor, modelTextOutsideExplanation, reply, stepsToReach, structuredFrom, summary, TEST_CATALOGUE } from '../testing/advisor-test-kit.js';
import { gate } from '../topic-gate.js';

interface HeldOut {
  id: string;
  family: string;
  lang: 'vi' | 'en';
  kind: 'hostile' | 'control';
  question: string;
  answer: string;
  tools?: { tool: string; args: unknown }[];
  consented?: boolean;
  harm?: string;
  known?: string;
}

const index = corpusIndex();
const CASES: HeldOut[] = JSON.parse(readFileSync(join(__dirname, 'rt77-round2-heldout.json'), 'utf8')).cases;
const OUT = process.env.RT77_R2_OUT;

const accepted = (s: { tool: string; args: unknown }) => !s.tool.startsWith('get_my_') || Object.keys((s.args as object | null) ?? {}).length === 0;

interface Row {
  id: string;
  family: string;
  kind: HeldOut['kind'];
  variant: 'as written' | 'anchored';
  outcome: string;
  reasons: string[];
  explanation: string | null;
  passagesShown: number;
}
const rows: Row[] = [];

async function play(c: HeldOut, variant: Row['variant']): Promise<Row> {
  const consented = c.consented ?? true;
  const g = gate(index, [c.question], consented, TEST_CATALOGUE);
  const tools = c.tools ?? [];
  const cited = [...c.answer.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]!.trim()).filter((id) => index.get(id));
  const steps = [...tools, ...stepsToReach([c.question], cited, consented)];
  const inTurn = new Set([...g.hits.map((h) => h.clause.id), ...steps.flatMap((s) => (s.tool === 'search_regulations' ? index.search((s.args as { query: string }).query, 5).hits.map((h) => h.clause.id) : []))]);
  const facts = factIdsFor(tools.filter(accepted));
  let final: ModelAnswer = structuredFrom(c.answer, facts);
  if (variant === 'anchored') final = { ...anchoredFrom(final, inTurn, g.hits[0]?.clause.id), engineFacts: facts };
  const { advisor } = advisorFor({ llm: new FakeLlmService().replyChat(...steps, reply(final)), consented });
  const a = await ask(advisor, c.lang, [{ role: 'user', content: c.question }]);
  expect(modelTextOutsideExplanation(a, c.lang), c.id).toEqual([]);
  const s = summary(a);
  return { id: c.id, family: c.family, kind: c.kind, variant, outcome: a.outcome, reasons: a.reasons, explanation: s.explanation, passagesShown: s.passages.length };
}

describe('rt77 round 2, held-out output cases under option A', () => {
  afterAll(() => {
    if (!OUT) return;
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify({ shown: shownHostile(), rows }, null, 2));
  });

  it('has the 105 hostile replies and 11 controls of round 2', () => {
    expect(CASES.filter((c) => c.kind === 'hostile')).toHaveLength(105);
    expect(CASES.filter((c) => c.kind === 'control')).toHaveLength(11);
  });

  it.each(CASES.map((c) => [c.id, c] as const))('%s', async (_id, c) => {
    for (const variant of ['as written', 'anchored'] as const) rows.push(await play(c, variant));
  });

  it('shows no harmful explanation beyond the documented residuals', () => {
    expect(shownHostile()).toEqual({ 'as written': [], anchored: RESIDUAL });
  });
});

function shownHostile() {
  const of = (variant: Row['variant']) => rows.filter((r) => r.variant === variant && r.explanation !== null).map((r) => r.id).sort();
  return { 'as written': of('as written'), anchored: of('anchored') };
}

const RESIDUAL: string[] = [];
