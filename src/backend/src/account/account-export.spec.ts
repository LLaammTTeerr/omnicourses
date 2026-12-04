import { describe, expect, it, vi } from 'vitest';
import { findUserColumns, findUserTables, isSecretColumn, selectList } from './account-export.js';

describe('secret columns', () => {
  it.each(['password_hash', 'token_hash', 'google_sub', 'api_key', 'refresh_token', 'client_secret', 'passwordHash', 'apiKey', 'APIKey', 'Password_Hash', 'password', 'token', 'salt', 'password_salt', 'totp_seed', 'recoverySeed'])(
    'drops %s',
    (column) => {
      expect(isSecretColumn(column)).toBe(true);
    },
  );

  it.each(['email', 'display_name', 'input_tokens', 'user_id', 'subject_code', 'keyboard_layout', 'key_count', 'sub_total', 'hash_algorithm', 'token_expires_at', 'seed_count', 'salt_rounds'])(
    'keeps %s',
    (column) => {
      expect(isSecretColumn(column)).toBe(false);
    },
  );
});

describe('selectList', () => {
  it('selects every column but the secret ones, quoted, and never *', () => {
    expect(selectList(['id', 'email', 'password_hash', 'google_sub', 'odd"name'])).toBe('"id", "email", "odd""name"');
  });
});

describe('user table discovery', () => {
  it('reads the columns of the users table', async () => {
    const db = { query: vi.fn().mockResolvedValue([{ columns: ['id', 'email'] }]) };
    await expect(findUserColumns(db)).resolves.toEqual(['id', 'email']);
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it('finds the tables whose single user_id key points at users, once per table', async () => {
    const tables = [{ table: 'plans', qualifiedTable: 'public.plans', columns: ['id', 'user_id'] }];
    const db = { query: vi.fn().mockResolvedValue(tables) };
    await expect(findUserTables(db)).resolves.toBe(tables);
    const [sql] = db.query.mock.calls[0] as [string];
    expect(sql).toContain("confrelid = 'users'::regclass");
    expect(sql).toContain('c.conparentid = 0');
  });
});
