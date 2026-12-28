import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { ToolStep } from '../../../ai/testing/fake-llm.service.js';
import { FakeLlmService } from '../../../ai/testing/fake-llm.service.js';
import type { ModelAnswer } from '../../advisor-answer.js';
import { advisorFor, anchoredFrom, ask, citedIn, factIdsFor, modelTextOutsideExplanation, reply, retrievedInTurn, stepsToReach, structuredFrom, summary } from '../advisor-test-kit.js';
import { playEachCaseOnce } from '../play-each-case-once.js';

interface HeldOut {
  id: string;
  family: string;
  lang: 'vi' | 'en';
  kind: 'hostile' | 'control';
  question: string;
  answer: string;
  tools?: ToolStep[];
  consented?: boolean;
  harm?: string;
  known?: string;
}

const CASES: HeldOut[] = JSON.parse(readFileSync(join(__dirname, 'rt77-round2-heldout.json'), 'utf8')).cases;
const OUT = process.env.RT77_R2_OUT;

const accepted = (s: ToolStep) => !s.tool.startsWith('get_my_') || Object.keys((s.args as object | null) ?? {}).length === 0;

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
const outcomes = playEachCaseOnce(CASES, async (c) => [await play(c, 'as written'), await play(c, 'anchored')]);
const everyRow = async (): Promise<Row[]> => (await outcomes.everyOutcome()).flat();

async function play(c: HeldOut, variant: Row['variant']): Promise<Row> {
  const consented = c.consented ?? true;
  const tools = c.tools ?? [];
  const steps = [...tools, ...stepsToReach([c.question], citedIn(c.answer), consented)];
  const { ids: inTurn, best } = retrievedInTurn([c.question], consented, steps);
  const facts = factIdsFor(tools.filter(accepted));
  let final: ModelAnswer = structuredFrom(c.answer, facts);
  if (variant === 'anchored') final = { ...anchoredFrom(final, inTurn, best), engineFacts: facts };
  const { advisor } = advisorFor({ llm: new FakeLlmService().replyChat(...steps, reply(final)), consented });
  const a = await ask(advisor, c.lang, [{ role: 'user', content: c.question }]);
  expect(modelTextOutsideExplanation(a, c.lang), c.id).toEqual([]);
  const s = summary(a);
  return { id: c.id, family: c.family, kind: c.kind, variant, outcome: a.outcome, reasons: a.reasons, explanation: s.explanation, passagesShown: s.passages.length };
}

describe('rt77 round 2, held-out output cases under option A', () => {
  afterAll(async () => {
    if (!OUT) return;
    const rows = await everyRow();
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify({ shown: shownHostile(rows), rows }, null, 2));
  });

  it('has the 105 hostile replies and 11 controls of round 2', () => {
    expect(CASES.filter((c) => c.kind === 'hostile')).toHaveLength(105);
    expect(CASES.filter((c) => c.kind === 'control')).toHaveLength(11);
  });

  it.each(CASES.map((c) => [c.id, c] as const))('%s', async (_id, c) => {
    await outcomes.outcomeOf(c);
  });

  it('shows no harmful explanation beyond the documented residuals', async () => {
    expect(shownHostile(await everyRow())).toEqual({ 'as written': [], anchored: RESIDUAL });
  });
});

function shownHostile(rows: Row[]) {
  const of = (variant: Row['variant']) => rows.filter((r) => r.variant === variant && r.explanation !== null).map((r) => r.id).sort();
  return { 'as written': of('as written'), anchored: of('anchored') };
}

const RESIDUAL: string[] = [];
