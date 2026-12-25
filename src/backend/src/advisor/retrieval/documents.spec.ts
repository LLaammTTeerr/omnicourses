import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { documentIds, HANDBOOK_DIR, readDocument, REGULATIONS_DIR } from './documents.js';

describe('documentIds', () => {
  let dir = '';
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('lists the id of every JSON file, sorted, and skips the other files', () => {
    dir = mkdtempSync(join(tmpdir(), 'zz-documents-'));
    for (const name of ['zz-b.json', 'zz-longer-id.json', 'zz-a.json', 'zz-c.json', 'README.md', 'notes.txt']) writeFileSync(join(dir, name), '{}');
    expect(documentIds(dir)).toEqual(['zz-a', 'zz-b', 'zz-c', 'zz-longer-id']);
  });

  it.each([
    ['qd-1175-2021', REGULATIONS_DIR],
    ['so-tay-2024-2025', HANDBOOK_DIR],
  ])('finds %s in its committed folder, each document there under its own id', (committed, folder) => {
    expect(documentIds(folder)).toContain(committed);
    for (const id of documentIds(folder)) expect(readDocument<{ id: string }>(folder, id).id).toBe(id);
  });
});
