import { describe, expect, it } from 'vitest';
import { insertSql } from './insert-sql.js';

describe('insertSql', () => {
  it('numbers the values of several rows in the order of the first row’s columns', () => {
    const rows = [{ code: 'ZZ001', credits: 4 }, { credits: 3, code: 'ZZ002' }] as const;
    expect(insertSql('courses', rows, 'RETURNING *')).toEqual([
      'INSERT INTO "courses" ("code", "credits") VALUES ($1, $2), ($3, $4) RETURNING *',
      ['ZZ001', 4, 'ZZ002', 3],
    ]);
  });
});
