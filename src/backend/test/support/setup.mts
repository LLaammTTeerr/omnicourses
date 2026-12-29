import { afterAll, afterEach, expect, inject } from 'vitest';
import { loadEnvFiles } from '../../src/config/env.js';
import { takeUncodedClientErrors } from './coded-errors.js';
import { createCopy } from './database.js';

loadEnvFiles();
const database = await createCopy(inject('migratedTemplate'));
process.env.DATABASE_URL = database.url;
process.env.SMTP_HOST = '';
afterAll(database.drop);

afterEach(() => {
  expect(takeUncodedClientErrors(), 'every 4xx body carries a string code').toEqual([]);
});
