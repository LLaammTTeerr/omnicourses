import { DataSource, QueryRunner } from 'typeorm';
import { expect, vi } from 'vitest';

export const STILL_WAITING = 'still waiting';
const BLOCKED_WAIT_MS = 5_000;
const CONNECTIONS_QUEUED_BEHIND = `
  WITH RECURSIVE queued(pid) AS (
    SELECT pid FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))
    UNION
    SELECT activity.pid FROM pg_stat_activity activity JOIN queued ON queued.pid = ANY(pg_blocking_pids(activity.pid))
  )
  SELECT count(*)::int AS waiting FROM queued`;

export async function backendPid(runner: QueryRunner): Promise<number> {
  const [{ pid }] = await runner.query('SELECT pg_backend_pid() AS pid');
  return pid;
}

export async function waitUntilConnectionsQueuedBehind(db: DataSource, pid: number, atLeast = 1): Promise<void> {
  await vi.waitFor(async () => {
    const [{ waiting }] = await db.query(CONNECTIONS_QUEUED_BEHIND, [pid]);
    expect(waiting).toBeGreaterThanOrEqual(atLeast);
  }, { timeout: BLOCKED_WAIT_MS });
}

export async function within<T>(work: Promise<T>, limitMs: number): Promise<T | typeof STILL_WAITING> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<typeof STILL_WAITING>((resolve) => {
    timer = setTimeout(() => resolve(STILL_WAITING), limitMs);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}
