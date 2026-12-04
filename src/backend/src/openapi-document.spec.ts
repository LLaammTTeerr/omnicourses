import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEATURE_MODULES } from './features.js';
import { buildOpenApiDocument, serializeOpenApi } from './openapi-document.js';

describe('openapi.json', () => {
  it('matches the contract the code builds (run `npm run build && npm run openapi -w src/backend` after an API change)', async () => {
    const committed = readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8');
    expect(serializeOpenApi(await buildOpenApiDocument())).toBe(committed);
  });

  it('does not depend on the order of the feature modules', async () => {
    const committed = readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8');
    expect(serializeOpenApi(await buildOpenApiDocument([...FEATURE_MODULES].reverse()))).toBe(committed);
  });

  it('lists the paths and the component schemas sorted by name', async () => {
    const document = await buildOpenApiDocument();
    const sorted = (keys: string[]) => [...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    expect(Object.keys(document.paths)).toEqual(sorted(Object.keys(document.paths)));
    const schemas = Object.keys(document.components?.schemas ?? {});
    expect(schemas).toEqual(sorted(schemas));
    expect(Object.keys(document.paths['/api/users/me'] ?? {})).toEqual(['get', 'delete', 'patch']);
  });

  it('gives every 4xx response of the committed contract a JSON body schema', () => {
    const document = JSON.parse(readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8')) as { paths: Record<string, object> };
    const without = Object.entries(document.paths).flatMap(([path, item]) =>
      Object.entries(item ?? {}).flatMap(([method, operation]) =>
        Object.entries((operation as { responses?: Record<string, { content?: Record<string, { schema?: object }> }> }).responses ?? {})
          .filter(([status, response]) => status.startsWith('4') && !response.content?.['application/json']?.schema)
          .map(([status]) => `${method.toUpperCase()} ${path} ${status}`),
      ),
    );
    expect(without).toEqual([]);
  });

  it('promises refresh only the 401 `unauthorized` that the guard sends', async () => {
    const committed = JSON.parse(readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8')) as Awaited<ReturnType<typeof buildOpenApiDocument>>;
    const refreshRefusal = (document: typeof committed) => document.paths['/api/auth/refresh']?.post?.responses?.['401'] as { description?: string };
    for (const document of [await buildOpenApiDocument(), committed]) {
      expect(refreshRefusal(document).description).toBe('`unauthorized`: missing, expired or revoked token');
    }
  });

  it('documents only 200 and 401 for the two administration reads every signed-in user may call (#160)', async () => {
    const document = await buildOpenApiDocument();
    const answers = (path: string) => Object.keys(document.paths[path]?.get?.responses ?? {}).sort();
    expect(answers('/api/admin/grants')).toEqual(['200', '401']);
    expect(answers('/api/admin/programs')).toEqual(['200', '401']);
  });
});
