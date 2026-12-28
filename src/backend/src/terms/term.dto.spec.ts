import { describe, expect, it } from 'vitest';
import { fieldErrorsOf, validateStrict } from '../common/api-requests.js';
import { TermDto } from './term.dto.js';

const failedRules = async (year: unknown) => fieldErrorsOf((await validateStrict(TermDto, { year, number: 1 })).errors ?? []).map((error) => error.rule);

describe('AcademicYear', () => {
  it('lists the failed rules of a year in the order the API has always sent them', async () => {
    expect(await failedRules(2026)).toEqual([]);
    expect(await failedRules(1999.5)).toEqual(['min', 'isInt']);
    expect(await failedRules(2100.5)).toEqual(['max', 'isInt']);
    expect(await failedRules('2026')).toEqual(['max', 'min', 'isInt']);
  });
});
