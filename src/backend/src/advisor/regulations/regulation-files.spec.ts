import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { regulationIds } from './regulation-files.js';

describe('regulationIds', () => {
  let dir = '';
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('lists the id of every regulation source file, sorted, and skips the other files', () => {
    dir = mkdtempSync(join(tmpdir(), 'zz-sources-'));
    for (const name of ['zz-b.source.json', 'zz-longer-id.source.json', 'zz-a.source.json', 'zz-c.source.json', 'zz-a.json', 'zz-a.overrides.json', 'notes.txt']) writeFileSync(join(dir, name), '{}');
    expect(regulationIds(dir)).toEqual(['zz-a', 'zz-b', 'zz-c', 'zz-longer-id']);
  });

  it('finds the committed regulation in its default folder', () => {
    expect(regulationIds()).toContain('qd-1175-2021');
  });
});
