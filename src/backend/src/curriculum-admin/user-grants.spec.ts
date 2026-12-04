import type { EntityManager } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { userGrants } from './user-grants.js';

const GRANTED_AT = new Date('2026-12-01T00:00:00Z');
const MANAGER = '00000000-0000-4000-8000-0000000000aa';

describe('userGrants', () => {
  it('maps program grants and global permissions of a user', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ program_id: 'p1', code: 'ZZ', granted_at: GRANTED_AT, granted_by: MANAGER }])
      .mockResolvedValueOnce([{ permission: 'catalog_maintainer', granted_at: GRANTED_AT, granted_by: null }]);
    await expect(userGrants({ query } as unknown as EntityManager, 'u1')).resolves.toEqual({
      userId: 'u1',
      programs: [{ programId: 'p1', programCode: 'ZZ', grantedAt: GRANTED_AT, grantedBy: MANAGER }],
      permissions: [{ permission: 'catalog_maintainer', grantedAt: GRANTED_AT, grantedBy: null }],
    });
    expect(query.mock.calls.map((call) => call[1])).toEqual([['u1'], ['u1']]);
  });

  it('is empty for a user with no grant', async () => {
    const query = vi.fn().mockResolvedValue([]);
    await expect(userGrants({ query } as unknown as EntityManager, 'u1')).resolves.toEqual({ userId: 'u1', programs: [], permissions: [] });
  });
});
