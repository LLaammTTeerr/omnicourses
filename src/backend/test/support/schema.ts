import { DataSource, DataSourceOptions } from 'typeorm';
import { connectionOptions, migrate } from '../../src/database/data-source.js';

type SchemaOptions = { entities?: NonNullable<DataSourceOptions['entities']>; uuidExtension?: 'pgcrypto'; installExtensions?: boolean };

type ScratchSchema = { schema: string; dataSource: DataSource; drop: () => Promise<void> };

type DefinitionQueries = Record<string, string>;

export const MIGRATIONS_TABLE = 'migrations';

export const TABLE_DEFINITIONS: DefinitionQueries = {
  constraints: `SELECT format('constraint %s %s %s', c.relname, k.conname, pg_get_constraintdef(k.oid)) AS d
    FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = $1 AND c.relname <> '${MIGRATIONS_TABLE}'`,
  indexes: `SELECT format('index %s %s', c.relname, replace(pg_get_indexdef(i.indexrelid), n.nspname || '.', '')) AS d
    FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = $1 AND c.relname <> '${MIGRATIONS_TABLE}'`,
  columns: `SELECT format('column %s.%s %s(%s,%s,%s) nullable=%s default=%s', table_name, column_name, udt_name,
                character_maximum_length, numeric_precision, numeric_scale, is_nullable, column_default) AS d
    FROM information_schema.columns
   WHERE table_schema = $1 AND table_name <> '${MIGRATIONS_TABLE}'`,
};

export async function definitionsOf(dataSource: DataSource, schema: string, queries: DefinitionQueries): Promise<Record<string, string[]>> {
  const definitions: Record<string, string[]> = {};
  for (const [kind, sql] of Object.entries(queries)) definitions[kind] = ((await dataSource.query(sql, [schema])) as { d: string }[]).map((row) => row.d).sort();
  return definitions;
}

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
