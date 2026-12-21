import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const EVIDENCE_DIR = 'docs/test/evidence/pa5';
const REPORT_DIR = 'report/assignments/PA5';
const FEATURE_MAP = 'feature-map.md';
const RUN_DATE = '2026-12-19';

test('regenerates PA5 results from a feature map checked out with Windows line endings', () => {
  const checkout = mkdtempSync(join(tmpdir(), 'omnicourse-pa5-'));
  try {
    const evidence = join(checkout, EVIDENCE_DIR);
    const report = join(checkout, REPORT_DIR);
    cpSync(join(ROOT, EVIDENCE_DIR, `c4-${RUN_DATE}`), join(evidence, `c4-${RUN_DATE}`), { recursive: true });
    cpSync(join(ROOT, EVIDENCE_DIR, 'c4-tables.mjs'), join(evidence, 'c4-tables.mjs'));
    for (const file of ['README.md', 'AutomatedTestReport.tex']) cpSync(join(ROOT, REPORT_DIR, file), join(report, file));
    const featureMap = readFileSync(join(ROOT, REPORT_DIR, FEATURE_MAP), 'utf8');
    writeFileSync(join(report, FEATURE_MAP), featureMap.replace(/\r?\n/g, '\r\n'));

    const output = execFileSync(process.execPath, [join(evidence, 'c4-tables.mjs')], { encoding: 'utf8' });
    expect(JSON.parse(output)).toMatchObject({ scenarios: 137, useCases: 17, featuresCovered: 11 });
    for (const kind of ['unit', 'browser', 'system']) {
      const file = `${kind}-results-${RUN_DATE}.csv`;
      const actual = readFileSync(join(evidence, file), 'utf8');
      const expected = readFileSync(join(ROOT, EVIDENCE_DIR, file), 'utf8').replace(/\r?\n/g, '\n');
      expect(actual === expected, `${file} matches the committed evidence`).toBe(true);
    }
  } finally {
    rmSync(checkout, { recursive: true, force: true });
  }
});
