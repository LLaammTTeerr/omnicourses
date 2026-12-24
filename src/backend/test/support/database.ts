import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { databaseUrl } from '../../src/config/env.js';

const MAINTENANCE_DATABASE = 'postgres';
const NAME_PREFIX = 'omnicourse_e2e_';
const NAME = new RegExp(`^${NAME_PREFIX}(?<createdAt>\\d+)_`);
const RANDOM_LENGTH = 8;
const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;

export interface OwnDatabase {
  name: string;
  url: string;
  drop: () => Promise<void>;
}

function serverUrl(): string {
  const url = databaseUrl();
  if (!url) throw new Error('Set DATABASE_URL, in the environment or in .env, to run the e2e tests.');
  return url;
}

function urlOf(database: string): string {
  const url = new URL(serverUrl());
  url.pathname = `/${database}`;
  return url.toString();
}

async function onServer<Row extends pg.QueryResultRow>(sql: string, values: string[] = []): Promise<Row[]> {
  const client = new pg.Client({ connectionString: urlOf(MAINTENANCE_DATABASE) });
  await client.connect();
  try {
    return (await client.query<Row>(sql, values)).rows;
  } finally {
    await client.end();
  }
}

async function drop(name: string): Promise<void> {
  await onServer(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
}

async function create(name: string, template: string): Promise<OwnDatabase> {
  await onServer(`CREATE DATABASE "${name}" TEMPLATE "${template}"`);
  return { name, url: urlOf(name), drop: () => drop(name) };
}

const random = () => randomUUID().slice(0, RANDOM_LENGTH);

export const createTemplate = (): Promise<OwnDatabase> => create(`${NAME_PREFIX}${Date.now()}_${random()}`, 'template1');

export const createCopy = (template: string): Promise<OwnDatabase> => create(`${template}_${random()}`, template);

async function ownDatabases(prefix: string): Promise<string[]> {
  const rows = await onServer<{ datname: string }>(
    'SELECT datname FROM pg_database WHERE starts_with(datname, $1) AND pg_get_userbyid(datdba) = current_user',
    [prefix],
  );
  return rows.map(({ datname }) => datname);
}

export async function dropWithCopies(template: string): Promise<void> {
  for (const name of await ownDatabases(template)) await drop(name);
}

export async function dropDatabasesOfKilledRuns(): Promise<void> {
  for (const name of await ownDatabases(NAME_PREFIX)) {
    const createdAt = Number(NAME.exec(name)?.groups?.createdAt);
    if (Date.now() - createdAt > ABANDONED_AFTER_MS) await drop(name);
  }
}
