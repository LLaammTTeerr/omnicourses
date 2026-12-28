import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIXED_REPLIES } from './advisor-prompt.js';
import type { AdvisorRecord } from './advisor-sources.js';
import { advisorTools, type ToolDeps, TurnEvidence } from './advisor-tools.js';

type FieldSent = Exclude<keyof AdvisorRecord, 'courses'> | keyof AdvisorRecord['courses'][number];

const WORDS_BY_FIELD: Record<FieldSent, string> = {
  program: 'program',
  cohort: 'cohort',
  code: 'course codes',
  credits: 'credits',
  result: 'results',
  grade: 'grades',
  term: 'terms',
};
const WORDS_BY_RECORD_TOOL: Record<string, string> = {
  get_my_audit: 'degree audit',
  get_my_plan_issues: 'your plans and the problems in them',
};

const advisorMessages = readFileSync(join(__dirname, '../../../frontend/src/advisor/messages.ts'), 'utf8');
const consentCard = advisorMessages.match(/sent: \['What you type'.*\]/)?.[0] ?? '';

const toolNames = (consented: boolean): string[] =>
  advisorTools({} as ToolDeps, 'synthetic-student', consented, new TurnEvidence(), async () => consented).map(({ name }) => name);

describe('what the student agrees to send', () => {
  it.each([
    ['consent card', consentCard],
    ['reply that asks for consent', FIXED_REPLIES.needsConsent.en],
  ])('is named in full in the %s', (_place, text) => {
    const words = [...Object.values(WORDS_BY_FIELD), ...Object.values(WORDS_BY_RECORD_TOOL)];
    expect(words.filter((word) => !text.includes(word))).toEqual([]);
  });

  it('covers every tool that reads the record', () => {
    const withoutConsent = toolNames(false);
    expect(toolNames(true).filter((name) => !withoutConsent.includes(name))).toEqual(Object.keys(WORDS_BY_RECORD_TOOL));
  });
});
