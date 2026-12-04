import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { assertPrivateDatabase, maintenanceUrl, quoteIdentifier } from '../src/frontend/system/environment.mjs';
import { hasV8Dumps, recordSkip, summaryLine } from './coverage-summary.mjs';

const REPORT = { name: 'System, backend', dir: 'coverage/system/backend' };
let root;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'coverage-summary-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('hasV8Dumps', () => {
  it('is false for a missing folder, an empty one and one without coverage-*.json', () => {
    const dumps = path.join(root, 'raw');
    assert.equal(hasV8Dumps(dumps), false);
    mkdirSync(dumps);
    assert.equal(hasV8Dumps(dumps), false);
    writeFileSync(path.join(dumps, 'notes.json'), '{}');
    assert.equal(hasV8Dumps(dumps), false);
  });

  it('is true once V8 has written a dump', () => {
    const dumps = path.join(root, 'raw');
    mkdirSync(dumps);
    writeFileSync(path.join(dumps, 'coverage-123-456-0.json'), '{}');
    assert.equal(hasV8Dumps(dumps), true);
  });
});

describe('summaryLine', () => {
  it('shows the skip reason and no percentage when a report was skipped', () => {
    recordSkip(path.join(root, REPORT.dir), 'no backend coverage dumps');
    const line = summaryLine(REPORT, root);
    assert.match(line, /skipped: no backend coverage dumps/);
    assert.doesNotMatch(line, /%/);
  });

  it('says there is no report, with no percentage, when the folder has none', () => {
    const line = summaryLine(REPORT, root);
    assert.match(line, /no report \(coverage\/system\/backend\)/);
    assert.doesNotMatch(line, /%/);
  });

  it('prints statements, branches and functions from the summary', () => {
    const dir = path.join(root, REPORT.dir);
    mkdirSync(dir, { recursive: true });
    const total = { statements: { pct: 38.5 }, branches: { pct: 60.91 }, functions: { pct: 31.45 } };
    writeFileSync(path.join(dir, 'coverage-summary.json'), JSON.stringify({ total }));
    assert.match(summaryLine(REPORT, root), /statements 38.5%, branches 60.91%, functions 31.45%/);
  });
});

describe('system test database', () => {
  it('refuses the shared databases and accepts a private one', () => {
    assert.throws(() => assertPrivateDatabase('postgres://u:p@localhost:5432/omnicourse'), /refuse the shared database/);
    assert.throws(() => assertPrivateDatabase('postgres://u:p@localhost:5432/postgres'), /refuse the shared database/);
    assert.doesNotThrow(() => assertPrivateDatabase('postgres://u:p@localhost:5432/pa5_system'));
  });

  it('quotes the name it creates and connects to the maintenance database to do it', () => {
    assert.equal(quoteIdentifier('pa5_system'), '"pa5_system"');
    assert.equal(quoteIdentifier('odd"name'), '"odd""name"');
    assert.equal(maintenanceUrl('postgres://u:p@localhost:5432/pa5_system'), 'postgres://u:p@localhost:5432/postgres');
  });
});
