import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { handbookIds, readHandbookSource } from './handbook-files.js';

describe('handbookIds', () => {
  let dir = '';
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('lists the id of every handbook source file, sorted, and skips the other files', () => {
    dir = mkdtempSync(join(tmpdir(), 'zz-sources-'));
    for (const name of ['zz-b.source.json', 'zz-longer-id.source.json', 'zz-a.source.json', 'zz-c.source.json', 'zz-a.json', 'zz-a.overrides.json', 'notes.txt']) writeFileSync(join(dir, name), '{}');
    expect(handbookIds(dir)).toEqual(['zz-a', 'zz-b', 'zz-c', 'zz-longer-id']);
  });

  it('refuses a source file whose id is not its file name', () => {
    dir = mkdtempSync(join(tmpdir(), 'zz-sources-'));
    writeFileSync(join(dir, 'zz-a.source.json'), JSON.stringify({ id: 'zz-b' }));
    expect(() => readHandbookSource('zz-a', dir)).toThrow('zz-a.source.json has id zz-b');
  });
});
