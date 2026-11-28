import { describe, expect, it } from 'vitest';
import contract from '../../../backend/openapi.json';
import { contractEnum, contractMaxItems, contractMaxLength, contractMaximum, contractMinimum, contractNullable, contractShape, nullableKeys, type Shape } from '../testing/contract.js';
import { TERM_NUMBERS, TRANSCRIPT_RESULTS, type Term, type Transcript, type TranscriptRow } from './api.js';
import { MAX_CREDITS, MAX_GRADE, MAX_NAME_LENGTH, MAX_ROWS, MAX_YEAR, MIN_YEAR } from './rows.js';

const schemas = contract.components.schemas;

const NULLABLE: Record<string, string[]> = {
  TranscriptRowDto: nullableKeys<TranscriptRow>({ grade: true }),
};

describe('transcript types against the contract (ADR 0007, ADR 0009)', () => {
  it.each([
    ['TranscriptDto', { rows: 'required' } satisfies Shape<Transcript>],
    [
      'TranscriptRowDto',
      { courseCode: 'required', courseName: 'required', credits: 'required', result: 'required', grade: 'optional', term: 'required' } satisfies Shape<TranscriptRow>,
    ],
    ['TermDto', { year: 'required', number: 'required' } satisfies Shape<Term>],
  ])('has the fields of %s', (schema, shape) => {
    expect(contractShape(schema)).toEqual(shape);
    expect(contractNullable(schema)).toEqual(NULLABLE[schema] ?? []);
  });

  it('has the results and term numbers of the contract', () => {
    expect([...TRANSCRIPT_RESULTS].sort()).toEqual(contractEnum('TranscriptRowDto', 'result'));
    expect([...TERM_NUMBERS].sort()).toEqual(contractEnum('TermDto', 'number'));
  });

  it('limits a row where the contract does', () => {
    expect(MAX_ROWS).toBe(contractMaxItems('TranscriptDto', 'rows'));
    expect(MAX_CREDITS).toBe(contractMaximum('TranscriptRowDto', 'credits'));
    expect(MAX_GRADE).toBe(contractMaximum('TranscriptRowDto', 'grade'));
    expect(MAX_NAME_LENGTH).toBe(contractMaxLength('TranscriptRowDto', 'courseName'));
    expect([MIN_YEAR, MAX_YEAR]).toEqual([contractMinimum('TermDto', 'year'), contractMaximum('TermDto', 'year')]);
  });

  it('checks the bounds the API checks', () => {
    expect(schemas.TranscriptRowDto.properties.credits).toMatchObject({ minimum: 0 });
    expect(schemas.TranscriptDto.properties.rows.description).toContain(`at most ${MAX_ROWS} rows`);
  });
});
