import { getMetadataArgsStorage } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import '../features.js';

const changed = vi.hoisted(() => ({ MIN_ACADEMIC_YEAR: 1901, MAX_ACADEMIC_YEAR: 1902, TERM_NUMBERS: [7, 8] }));
vi.mock('./term.js', async (importOriginal) => ({ ...(await importOriginal<typeof import('./term.js')>()), ...changed }));

const LIMITS_A_YEAR_OR_TERM_NUMBER = /(?:year|term_number|"term)" (?!IS )/;
const YEARS = `BETWEEN ${changed.MIN_ACADEMIC_YEAR} AND ${changed.MAX_ACADEMIC_YEAR}`;
const NUMBERS = `IN (${changed.TERM_NUMBERS.join(', ')})`;

describe('the table checks', () => {
  it('follow the constants of the request checks when the academic years or the term numbers change', () => {
    const checks = getMetadataArgsStorage().checks.filter(({ expression }) => LIMITS_A_YEAR_OR_TERM_NUMBER.test(expression));
    const unchanged = checks.filter(({ expression }) => !expression.endsWith(YEARS) && !expression.endsWith(NUMBERS));
    expect(checks).not.toEqual([]);
    expect(unchanged.map(({ name }) => name)).toEqual([]);
  });
});
