import { QueryFailedError } from 'typeorm';
import { describe, expect, it } from 'vitest';

import { failureReport } from './failure-report.js';

const SECRET_VALUE = 'synthetic-secret-value';

function queryError(): QueryFailedError {
  const driverError = Object.assign(new Error(`duplicate key value ${SECRET_VALUE}`), {
    code: '23505',
    detail: `Key (email)=(${SECRET_VALUE}) already exists.`,
  });
  return new QueryFailedError(`INSERT INTO users (email) VALUES ('${SECRET_VALUE}')`, [SECRET_VALUE], driverError);
}

describe('failureReport', () => {
  it('names the failure kind and the stack frames of a query error', () => {
    const report = failureReport(queryError());
    expect(report).toContain('QueryFailedError, SQLSTATE 23505');
    expect(report).toMatch(/failure-report\.spec\.ts:\d+:\d+/);
  });

  it('holds neither the message, the statement, the parameters nor the driver detail', () => {
    const report = failureReport(queryError());
    expect(report).not.toContain(SECRET_VALUE);
    expect(report).not.toContain('INSERT INTO');
    expect(report).not.toContain('duplicate key');
    expect(report).not.toContain('already exists');
  });

  it('names the kind of a plain error without its message', () => {
    const report = failureReport(new TypeError(SECRET_VALUE));
    expect(report).toContain('TypeError');
    expect(report).not.toContain(SECRET_VALUE);
  });

  it('names the kind of a thrown value that is not an error', () => {
    expect(failureReport(SECRET_VALUE)).toBe('string');
  });
});
