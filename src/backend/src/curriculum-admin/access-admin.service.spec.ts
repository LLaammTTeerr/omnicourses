import type { DataSource, EntityManager } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { AccessAdminService, BootstrapRefused, bootstrapAccessManager } from './access-admin.service.js';
import { fakeWrites } from './testing/fake-admin-write.js';

const CALLER = '00000000-0000-4000-8000-0000000000aa';
const USER = '00000000-0000-4000-8000-0000000000bb';
const PROGRAM = '00000000-0000-4000-8000-0000000000cc';

function accessService(answer: (sql: string, parameters?: unknown[]) => unknown) {
  const query = vi.fn(async (sql: string, parameters?: unknown[]) => answer(sql, parameters));
  const em = { query, getRepository: () => ({ findOneBy: async () => ({ id: PROGRAM }) }) };
  const writes = fakeWrites(em);
  return { service: new AccessAdminService(writes.service), query, writes };
}

const sqlOf = (query: { mock: { calls: unknown[][] } }) => query.mock.calls.map((call) => String(call[0]));

const normal = (sql: string) => {
  if (sql.includes('"deletion_requested_at"')) return [{ deletionRequestedAt: null }];
  if (sql.startsWith('SELECT 1 FROM "users"')) return [{}];
  if (sql.includes('FROM "programs" ORDER BY')) return [{ id: PROGRAM, code: 'ZZ', name_vi: 'Chương trình ZZ' }];
  return [];
};

describe('AccessAdminService reads', () => {
  it('lists the programs as the access manager', async () => {
    const { service, writes } = accessService(normal);
    await expect(service.programs(CALLER)).resolves.toEqual([{ id: PROGRAM, code: 'ZZ', nameVi: 'Chương trình ZZ' }]);
    expect(writes.read).toHaveBeenCalledWith(CALLER, { permission: 'access_manager' }, expect.any(Function));
  });

  it('shows the grants of an account that exists', async () => {
    const { service } = accessService(normal);
    await expect(service.grantsOf(CALLER, USER)).resolves.toEqual({ userId: USER, programs: [], permissions: [] });
  });

  it('answers 404 for the grants of an account that does not exist', async () => {
    const { service } = accessService((sql) => (sql.startsWith('SELECT 1 FROM "users"') ? [] : normal(sql)));
    await expect(service.grantsOf(CALLER, USER)).rejects.toMatchObject({ status: 404 });
  });
});

describe('AccessAdminService grants', () => {
  it('grants a program to an active account, keeping an existing grant', async () => {
    const { service, query, writes } = accessService(normal);
    await service.grantProgram(CALLER, USER, PROGRAM);
    expect(sqlOf(query).some((sql) => sql.includes('INSERT INTO "program_admin_grants"') && sql.includes('ON CONFLICT DO NOTHING'))).toBe(true);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "program_admin_grants"'), [USER, PROGRAM, CALLER]);
    expect(writes.runForRecipient).toHaveBeenCalledWith(CALLER, USER, expect.any(Function));
  });

  it('refuses to grant to an account waiting for deletion, writing nothing', async () => {
    const { service, query } = accessService((sql) => (sql.includes('"deletion_requested_at"') ? [{ deletionRequestedAt: new Date() }] : normal(sql)));
    await expect(service.grantProgram(CALLER, USER, PROGRAM)).rejects.toMatchObject({ status: 409 });
    await expect(service.grantGlobal(CALLER, USER, 'catalog_maintainer')).rejects.toMatchObject({ status: 409 });
    expect(sqlOf(query).some((sql) => sql.startsWith('INSERT'))).toBe(false);
  });

  it('revokes a program grant of an account that exists', async () => {
    const { service, query } = accessService(normal);
    await service.revokeProgram(CALLER, USER, PROGRAM);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "program_admin_grants"'), [USER, PROGRAM]);
  });

  it('grants a global permission to an active account', async () => {
    const { service, query } = accessService(normal);
    await service.grantGlobal(CALLER, USER, 'catalog_maintainer');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO "global_admin_grants"'), [USER, 'catalog_maintainer', CALLER]);
  });

  it('revokes a catalog permission without counting access managers or locking them', async () => {
    const { service, query, writes } = accessService(normal);
    await service.revokeGlobal(CALLER, USER, 'catalog_maintainer');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "global_admin_grants"'), [USER, 'catalog_maintainer']);
    expect(sqlOf(query).some((sql) => sql.includes('count(*)'))).toBe(false);
    expect(writes.runForRecipient).toHaveBeenCalledWith(CALLER, USER, expect.any(Function), { lockAccessManagers: false });
  });

  it('revokes access manager when another active manager remains, locking the managers', async () => {
    const { service, query, writes } = accessService((sql) => (sql.includes('count(*)') ? [{ n: 1 }] : normal(sql)));
    await service.revokeGlobal(CALLER, USER, 'access_manager');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM "global_admin_grants"'), [USER, 'access_manager']);
    expect(writes.runForRecipient).toHaveBeenCalledWith(CALLER, USER, expect.any(Function), { lockAccessManagers: true });
  });

  it('refuses to revoke the last active access manager, deleting nothing', async () => {
    const { service, query } = accessService((sql) => (sql.includes('count(*)') ? [{ n: 0 }] : normal(sql)));
    await expect(service.revokeGlobal(CALLER, USER, 'access_manager')).rejects.toMatchObject({ status: 409 });
    expect(sqlOf(query).some((sql) => sql.startsWith('DELETE'))).toBe(false);
  });

  it('counts the managers other than the one being revoked', async () => {
    const { service, query } = accessService((sql) => (sql.includes('count(*)') ? [{ n: 1 }] : normal(sql)));
    await service.revokeGlobal(CALLER, USER, 'access_manager');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('count(*)'), [USER]);
  });
});

describe('bootstrapAccessManager', () => {
  function bootstrap(answers: { user?: unknown[]; managers?: number }) {
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('pg_advisory_xact_lock')) return [];
      if (sql.includes('FOR NO KEY UPDATE') || sql.includes('FROM "users"')) return answers.user ?? [{ id: USER, deletionRequestedAt: null }];
      if (sql.includes('count(*)')) return [{ n: answers.managers ?? 0 }];
      return [];
    });
    const em = { query } as unknown as EntityManager;
    const db = { transaction: vi.fn((work: (em: EntityManager) => Promise<void>) => work(em)) } as unknown as DataSource;
    return { db, query };
  }

  it('makes the first account an access manager with no granter', async () => {
    const { db, query } = bootstrap({});
    await expect(bootstrapAccessManager(db, USER)).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledWith(expect.stringContaining(`'access_manager', NULL`), [USER]);
  });

  it('refuses an account that does not exist', async () => {
    const { db, query } = bootstrap({ user: [] });
    await expect(bootstrapAccessManager(db, USER)).rejects.toThrow(new BootstrapRefused(`No account has the ID ${USER}`));
    expect(sqlOf(query).some((sql) => sql.startsWith('INSERT'))).toBe(false);
  });

  it('refuses an account waiting for deletion', async () => {
    const { db } = bootstrap({ user: [{ id: USER, deletionRequestedAt: new Date() }] });
    await expect(bootstrapAccessManager(db, USER)).rejects.toThrow('That account is waiting for deletion');
  });

  it('refuses when an active access manager already exists', async () => {
    const { db, query } = bootstrap({ managers: 1 });
    await expect(bootstrapAccessManager(db, USER)).rejects.toBeInstanceOf(BootstrapRefused);
    expect(sqlOf(query).some((sql) => sql.startsWith('INSERT'))).toBe(false);
  });
});
