import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { BrowserContext, Page } from '@playwright/test';
import pg from 'pg';
import { expect, test } from './fixtures.ts';
import { API_URL, BACKEND_DIR, SYSTEM_DATABASE_URL } from './environment.mjs';
import { signUpAndOnboard, syntheticAccount } from './journeys.ts';

const BOOTSTRAP_EMAIL_PREFIX = 'system-pa5-bootstrap-';
const ACCESS_MANAGER_TURN_LOCK = 5_240_021;
const ACCESS_MANAGER_TURN_WAIT_MS = 5 * 60_000;
const runFile = promisify(execFile);
const contextsHoldingTurn = new WeakSet<BrowserContext>();

async function connectFixtureDatabase(): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: SYSTEM_DATABASE_URL });
  await client.connect();
  return client;
}

export async function withFixtureDatabase<T>(work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = await connectFixtureDatabase();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

async function writeFixture(sql: string, values: string[]): Promise<void> {
  await withFixtureDatabase((client) => client.query(sql, values));
}

export async function addFixtureCourse(): Promise<string> {
  const code = `PA5${randomUUID().slice(0, 8).toUpperCase()}`;
  await writeFixture("INSERT INTO courses (code, name_vi, credits) VALUES ($1, 'Synthetic PA5 course', 3)", [code]);
  return code;
}

async function takeAccessManagerTurn(page: Page): Promise<void> {
  const context = page.context();
  if (contextsHoldingTurn.has(context)) return;
  const client = await connectFixtureDatabase();
  context.once('close', () => void client.end());
  const budget = test.info().timeout;
  test.info().setTimeout(budget + ACCESS_MANAGER_TURN_WAIT_MS);
  const waitStarted = Date.now();
  await client.query('SELECT pg_advisory_lock($1)', [ACCESS_MANAGER_TURN_LOCK]);
  test.info().setTimeout(budget + Date.now() - waitStarted);
  contextsHoldingTurn.add(context);
}

export async function openGroupOnPhone(page: Page, group: string): Promise<void> {
  if (test.info().project.use.isMobile) await page.getByRole('button', { name: `Open the group ${group}`, exact: true }).click();
}

export async function makeAdmin(page: Page, permission: 'program_admin' | 'catalog_maintainer' | 'access_manager'): Promise<string> {
  const account = syntheticAccount();
  if (permission === 'access_manager') account.email = account.email.replace(/^system-/, BOOTSTRAP_EMAIL_PREFIX);
  await signUpAndOnboard(page, account);
  await page.goto('/settings');
  const userId = await page.getByLabel('User ID', { exact: true }).inputValue();
  expect(userId).toMatch(/^[\da-f-]{36}$/i);
  if (permission === 'program_admin') {
    await writeFixture('INSERT INTO program_admin_grants (user_id, program_id) SELECT $1, id FROM programs WHERE code = $2', [userId, 'APCS']);
  } else if (permission === 'catalog_maintainer') {
    await writeFixture('INSERT INTO global_admin_grants (user_id, permission) VALUES ($1, $2)', [userId, permission]);
  } else {
    await takeAccessManagerTurn(page);
    await writeFixture(
      `DELETE FROM global_admin_grants USING users
       WHERE global_admin_grants.user_id = users.id AND permission = 'access_manager' AND granted_by IS NULL
         AND users.email LIKE $1`,
      [`${BOOTSTRAP_EMAIL_PREFIX}%@example.com`],
    );
    await runFile(process.execPath, ['dist/curriculum-admin/bootstrap-cli.js', '--user-id', userId], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: SYSTEM_DATABASE_URL },
    });
  }
  return userId;
}

export async function removeFixtureAccount(userId: string): Promise<void> {
  await writeFixture("DELETE FROM users WHERE id = $1 AND email LIKE 'system-%@example.com'", [userId]);
}

export async function createAccessRecipient(page: Page): Promise<string> {
  const response = await page.request.post(`${API_URL}/auth/sign-up`, {
    data: { ...syntheticAccount(), acceptedTerms: true },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).user.id;
}

export async function findAccessAccount(page: Page, userId: string): Promise<void> {
  await page.getByLabel('User ID', { exact: true }).fill(userId);
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(page.getByTestId('access-shown-id')).toHaveText(userId);
}
