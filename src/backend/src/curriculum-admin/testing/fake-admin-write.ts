import type { EntityManager } from 'typeorm';
import { vi } from 'vitest';
import type { AdminWriteService } from '../../admin-access/admin-write.service.js';

type Write<T> = (em: EntityManager) => Promise<T>;

export function fakeWrites(em: unknown) {
  const manager = em as EntityManager;
  const run = vi.fn((_caller: string, _need: unknown, write: Write<unknown>) => write(manager));
  const read = vi.fn((_caller: string, _need: unknown, write: Write<unknown>) => write(manager));
  const runForRecipient = vi.fn((_caller: string, _recipient: string, write: Write<unknown>, _options?: unknown) => write(manager));
  return { run, read, runForRecipient, service: { run, read, runForRecipient } as unknown as AdminWriteService };
}

export const repoOf = (methods: Record<string, unknown>) => ({ getRepository: vi.fn(() => methods) });
