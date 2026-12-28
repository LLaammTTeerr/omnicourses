import { describe, expect, it } from 'vitest';
import { ADVISOR_BADGE, buildInstructions, EXPLANATION_GUIDE, FIXED_REPLIES, quoteClause, REDACTION_NOTICE } from './advisor-prompt.js';
import type { IndexedClause } from './retrieval/clause-index.js';

const CANARY = 'OC-0000000000000000';

const clause = (id: string, pages: number[]): IndexedClause => ({
  id,
  label: 'Điều 7, khoản 2',
  documentId: 'zz-doc',
  documentShortName: 'ZZ 1',
  article: { number: 7, title: 'Khối lượng học tập' },
  title: 'Khối lượng học tập',
  pages,
  text: 'Văn bản thử.',
});

describe('buildInstructions', () => {
  it.each([
    ['en', 'English'],
    ['vi', 'Vietnamese'],
  ] as const)('asks for the %s explanation in %s', (language, name) => {
    const instructions = buildInstructions({ language, consented: false, clauses: [], canary: CANARY });
    expect(instructions).toContain(`The server shows your answer in ${name}; write the explanation in ${name}.`);
  });

  it.each([
    ['en', 'vi'],
    ['vi', 'en'],
  ] as const)('shows examples of an explanation in the language of a %s answer only', (language, other) => {
    const instructions = buildInstructions({ language, consented: false, clauses: [], canary: CANARY });
    for (const { explanation } of EXPLANATION_GUIDE[language].examples) expect(instructions).toContain(explanation);
    for (const { explanation } of EXPLANATION_GUIDE[other].examples) expect(instructions).not.toContain(explanation);
  });

  it('names the record tools only when the student has consented', () => {
    const consented = buildInstructions({ language: 'en', consented: true, clauses: [], canary: CANARY });
    const general = buildInstructions({ language: 'en', consented: false, clauses: [], canary: CANARY });
    expect(consented).toContain('The student has consented: you may call get_my_audit and get_my_plan_issues for their own record and plan.');
    expect(consented).not.toContain('NOT consented');
    expect(general).toContain('The student has NOT consented to sharing their record');
  });

  it('tells the model to search when no clause matched the question', () => {
    const instructions = buildInstructions({ language: 'en', consented: false, clauses: [], canary: CANARY });
    expect(instructions).toContain('(no clause matched the question; call search_regulations if the question is about the regulation or the student handbook)');
    expect(instructions).not.toContain('<clause ');
  });

  it('quotes each retrieved clause on its own lines inside the reference block', () => {
    const instructions = buildInstructions({ language: 'en', consented: false, clauses: [clause('zz-doc/d7/k1', [3]), clause('zz-doc/d7/k2', [4])], canary: CANARY });
    expect(instructions).toContain('</clause>\n<clause id="zz-doc/d7/k2"');
    expect(instructions.endsWith('</clause>\n</reference_clauses>')).toBe(true);
    expect(instructions).not.toContain('no clause matched');
  });
});

describe('quoteClause', () => {
  it('lists every page of a clause that runs over several pages', () => {
    expect(quoteClause(clause('zz-doc/d7/k2', [12, 13]))).toBe(
      '<clause id="zz-doc/d7/k2" label="Điều 7, khoản 2" document="ZZ 1" place="Điều 7. Khối lượng học tập" pages="12, 13">\nVăn bản thử.\n</clause>',
    );
  });
});

describe('fixed texts', () => {
  it.each([...Object.entries(FIXED_REPLIES), ['badge', ADVISOR_BADGE], ['redaction notice', REDACTION_NOTICE]] as const)('has a %s text in Vietnamese and in English', (_name, texts) => {
    expect(texts.vi).toMatch(/\S/);
    expect(texts.en).toMatch(/\S/);
    expect(texts.vi).not.toBe(texts.en);
  });
});
