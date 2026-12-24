import { describe, expect, it } from 'vitest';
import { isConnectionRefused, ownedBy, unreachableDatabaseHint } from './environment.mjs';

const FIRST_PORT_LINUX_GIVES_TO_CLIENTS = 32_768;
const LAST_PRIVILEGED_PORT = 1_023;

describe('what a checkout owns', () => {
  const main = ownedBy('/home/student/omnicourses');
  const worktree = ownedBy('/home/student/omnicourses/.claude/worktrees/a');

  it('differs between two checkouts, so their system tests can run at the same time', () => {
    expect(new Set([main.backendPort, main.frontendPort, worktree.backendPort, worktree.frontendPort]).size).toBe(4);
    expect(main.database).not.toBe(worktree.database);
  });

  it('stays the same for one checkout, so a second run there meets the first one instead of sharing its files', () => {
    expect(ownedBy('/home/student/omnicourses')).toEqual(main);
  });

  it('never is a port the system hands out, nor a database a person made', () => {
    for (let i = 0; i < 1_000; i++) {
      const { backendPort, frontendPort, database } = ownedBy(`/checkouts/${i}`);
      expect(backendPort).toBeGreaterThan(LAST_PRIVILEGED_PORT);
      expect(frontendPort).toBeLessThan(FIRST_PORT_LINUX_GIVES_TO_CLIENTS);
      expect(database).toMatch(/^pa5_system_[0-9a-f]{8}$/);
    }
  });
});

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
