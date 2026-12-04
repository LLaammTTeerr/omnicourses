import { describe, expect, it } from 'vitest';
import { isConnectionRefused, unreachableDatabaseHint } from './environment.mjs';

const refused = (message: string) => Object.assign(new Error(message), { code: 'ECONNREFUSED' });

describe('a system test database that is not running', () => {
  it('is recognised from a refused connection', () => {
    expect(isConnectionRefused(refused('connect ECONNREFUSED 127.0.0.1:5432'))).toBe(true);
  });

  it('is recognised when localhost refused both IPv4 and IPv6', () => {
    const both = Object.assign(new AggregateError([refused('127.0.0.1:5432'), refused('::1:5432')]), { code: 'ECONNREFUSED' });
    expect(isConnectionRefused(both)).toBe(true);
  });

  it('is not confused with other database errors', () => {
    expect(isConnectionRefused(Object.assign(new Error('password authentication failed'), { code: '28P01' }))).toBe(false);
  });

  it('gets a hint to run db:up that names the server but not its password', () => {
    const hint = unreachableDatabaseHint('postgres://omnicourse:not-a-real-secret@localhost:5432/pa5_system');
    expect(hint).toContain('npm run db:up');
    expect(hint).toContain('localhost:5432');
    expect(hint).not.toContain('not-a-real-secret');
  });
});
