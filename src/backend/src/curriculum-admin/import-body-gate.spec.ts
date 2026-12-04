import type { DataSource } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../auth/auth.service.js';
import { ImportBodyGate } from './import-body-limit.js';

const PROGRAM = '00000000-0000-4000-8000-0000000000bb';

function gate(options: { found: boolean; programs?: string[]; permissions?: string[] }) {
  const authenticateHeader = vi.fn().mockResolvedValue(options.found ? { user: { id: 'u1' } } : null);
  const query = vi.fn(async (sql: string) =>
    sql.includes('program_admin_grants') ? (options.programs ?? []).map((program_id) => ({ program_id })) : (options.permissions ?? []).map((permission) => ({ permission })),
  );
  const db = { manager: { query } } as unknown as DataSource;
  return { gate: new ImportBodyGate({ authenticateHeader } as unknown as AuthService, db), authenticateHeader, query };
}

describe('ImportBodyGate.allows', () => {
  it('refuses a caller with no valid session without reading any grant', async () => {
    const { gate: g, query } = gate({ found: false });
    await expect(g.allows(undefined, { permission: 'catalog_maintainer' })).resolves.toBe(false);
    expect(query).not.toHaveBeenCalled();
  });

  it('allows a catalog maintainer on a catalog import, and refuses a user with no grant', async () => {
    await expect(gate({ found: true, permissions: ['catalog_maintainer'] }).gate.allows('Bearer t', { permission: 'catalog_maintainer' })).resolves.toBe(true);
    await expect(gate({ found: true }).gate.allows('Bearer t', { permission: 'catalog_maintainer' })).resolves.toBe(false);
  });

  it('allows an admin of the program on a cohort import, and refuses one of another program', async () => {
    await expect(gate({ found: true, programs: [PROGRAM] }).gate.allows('Bearer t', { program: PROGRAM })).resolves.toBe(true);
    await expect(gate({ found: true, programs: ['other'] }).gate.allows('Bearer t', { program: PROGRAM })).resolves.toBe(false);
  });

  it('hands the Authorization header to the session check as it came', async () => {
    const { gate: g, authenticateHeader } = gate({ found: true });
    await g.allows('Bearer synthetic', { permission: 'catalog_maintainer' });
    expect(authenticateHeader).toHaveBeenCalledWith('Bearer synthetic');
  });
});
