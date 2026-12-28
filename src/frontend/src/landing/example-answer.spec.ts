import { describe, expect, it } from 'vitest';
import { ADVISOR_BADGE } from '../../../backend/src/advisor/advisor-prompt.js';
import regulation from '../../../backend/src/advisor/regulations/qd-1175-2021.json';
import { LANGUAGES, type Lang } from '../locale.js';
import { exampleAnswer } from './example-answer.js';

describe.each(Object.keys(LANGUAGES) as Lang[])('the example advisor answer in %s', (lang) => {
  const answer = exampleAnswer(lang);

  it('quotes the regulation word for word', () => {
    const passage = answer.segments.find((segment) => segment.kind === 'passage')!;
    const clause = regulation.clauses.find((candidate) => candidate.id === passage.citation?.id);
    expect(passage.text).toBe(clause?.text);
    expect(passage.citation).toMatchObject({ label: clause?.label, pages: clause?.pages });
  });

  it('carries the badge that the advisor puts on every explanation', () => {
    expect(answer.badge).toBe(ADVISOR_BADGE[lang]);
  });
});
