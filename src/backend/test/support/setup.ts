import { afterEach, expect } from 'vitest';
import { databaseUrl, loadEnvFiles } from '../../src/config/env.js';
import { takeUncodedClientErrors } from './coded-errors.js';

loadEnvFiles();
if (!databaseUrl()) throw new Error('Set DATABASE_URL, in the environment or in .env, to run the e2e tests.');

afterEach(() => {
  expect(takeUncodedClientErrors(), 'every 4xx body carries a string code').toEqual([]);
});
