import { DataSource, DataSourceOptions } from 'typeorm';
import { connectionOptions, migrate } from '../../src/database/data-source.js';

type SchemaOptions = { entities?: NonNullable<DataSourceOptions['entities']>; uuidExtension?: 'pgcrypto'; installExtensions?: boolean };

type ScratchSchema = { schema: string; dataSource: DataSource; drop: () => Promise<void> };

export function privateSchema(prefix: string): Promise<ScratchSchema> {
  return scratchSchema(prefix, {}, migrate);
}

export function entitySchema(prefix: string, entities: NonNullable<DataSourceOptions['entities']>): Promise<ScratchSchema> {
  const asMigrationsCreateIt = { entities, uuidExtension: 'pgcrypto', installExtensions: false } as const;
  return scratchSchema(prefix, asMigrationsCreateIt, (dataSource) => dataSource.synchronize());
}

async function scratchSchema(
  prefix: string,
  options: SchemaOptions,
  build: (dataSource: DataSource) => Promise<unknown>,
): Promise<ScratchSchema> {
  const schema = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const admin = new DataSource(connectionOptions());
  const dataSource = new DataSource({ ...connectionOptions(), ...options, schema, extra: { options: `-c search_path=${schema}` } });
  const drop = async () => {
    if (dataSource.isInitialized) await dataSource.destroy();
    if (!admin.isInitialized) return;
    await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await admin.destroy();
  };
  try {
    await admin.initialize();
    await admin.query(`CREATE SCHEMA "${schema}"`);
    await dataSource.initialize();
    await build(dataSource);
  } catch (error) {
    await drop();
    throw error;
  }
  return { schema, dataSource, drop };
}
