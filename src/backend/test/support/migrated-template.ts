import { DataSource } from 'typeorm';
import type { TestProject } from 'vitest/node';
import { loadEnvFiles } from '../../src/config/env.js';
import { dataSourceOptions, migrate } from '../../src/database/data-source.js';
import { createTemplate, dropDatabasesOfKilledRuns, dropWithCopies } from './database.js';

declare module 'vitest' {
  export interface ProvidedContext {
    migratedTemplate: string;
  }
}

async function migrateAt(url: string): Promise<void> {
  const dataSource = await new DataSource({ ...dataSourceOptions, url }).initialize();
  try {
    await migrate(dataSource);
  } finally {
    await dataSource.destroy();
  }
}

export default async function createMigratedTemplate(project: TestProject): Promise<() => Promise<void>> {
  loadEnvFiles();
  await dropDatabasesOfKilledRuns();
  const { name, url, drop } = await createTemplate();
  try {
    await migrateAt(url);
  } catch (error) {
    await drop();
    throw error;
  }
  project.provide('migratedTemplate', name);
  return () => dropWithCopies(name);
}
