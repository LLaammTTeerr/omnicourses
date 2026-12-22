import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { contractSchemaNames, withNestedSchemas } from './testing/contract.js';
import { sourceFiles } from './testing/files.js';

const CONTRACT_IMPORT = 'testing/contract.js';
const CHECKED_SCHEMA = /(?:contract\w+\(\s*'|\[\s*'(?=\w+',(?:(?!\n\s*\['|\]\)\()[\s\S])*?satisfies Shape))(\w+)'/g;

const GENERATED_TYPES_IMPORT = /import type \{([^}]*)\} from '[./]+api-contract\.generated\.js'/g;

const NOT_READ_BY_THE_SCREENS = [
  'AccountExportDto',
  'NotificationNotFoundDto',
];

const isSpec = (path: string) => path.endsWith('.spec.ts');
const sourcesOf = (paths: string[]) => paths.filter((path) => path !== import.meta.filename).map((path) => readFileSync(path, 'utf8'));

const checkedSchemas = new Set(
  sourcesOf(sourceFiles('.spec.ts'))
    .filter((source) => source.includes(CONTRACT_IMPORT))
    .flatMap((source) => [...source.matchAll(CHECKED_SCHEMA)].map((match) => match[1]!)),
);

const derivedSchemas = withNestedSchemas(
  sourcesOf(sourceFiles('.ts').filter((path) => !isSpec(path)))
    .flatMap((source) => [...source.matchAll(GENERATED_TYPES_IMPORT)])
    .flatMap((match) => match[1]!.match(/\w+/g) ?? []),
);

const hasAFrontendType = (schema: string) => derivedSchemas.has(schema) || checkedSchemas.has(schema);

describe('the frontend types cover openapi.json', () => {
  it('derives or checks the type of every schema, except the ones no screen reads', () => {
    const uncovered = contractSchemaNames().filter((schema) => !hasAFrontendType(schema) && !NOT_READ_BY_THE_SCREENS.includes(schema));
    expect(uncovered).toEqual([]);
  });

  it('lists only schemas that exist and have no type, so the list cannot go stale', () => {
    const existing = contractSchemaNames();
    expect(NOT_READ_BY_THE_SCREENS.filter((schema) => !existing.includes(schema) || hasAFrontendType(schema))).toEqual([]);
  });

  it('finds the derived types and the checks of the files it reads', () => {
    expect(derivedSchemas).toContain('NotificationEventDto');
    expect(checkedSchemas).toContain('ImpactConfirmationDto');
  });
});
