import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const SKIP_REASON_FILE = 'SKIPPED.txt';
const SUMMARY_FILE = 'coverage-summary.json';
const V8_DUMP_PATTERN = /^coverage-.*\.json$/;
const METRICS = ['statements', 'branches', 'functions'];
const LABEL_WIDTH = 18;

export const hasV8Dumps = (dir) => existsSync(dir) && readdirSync(dir).some((name) => V8_DUMP_PATTERN.test(name));

export function recordSkip(reportDir, reason) {
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(path.join(reportDir, SKIP_REASON_FILE), `${reason}\n`);
}

export function summaryLine({ name, dir }, root) {
  const label = name.padEnd(LABEL_WIDTH);
  const skipped = path.join(root, dir, SKIP_REASON_FILE);
  if (existsSync(skipped)) return `${label} skipped: ${readFileSync(skipped, 'utf8').trim()}`;
  const summary = path.join(root, dir, SUMMARY_FILE);
  if (!existsSync(summary)) return `${label} no report (${dir})`;
  const total = JSON.parse(readFileSync(summary, 'utf8')).total;
  const figures = METRICS.map((metric) => `${metric} ${total[metric].pct}%`).join(', ');
  return `${label} ${figures}  ->  ${path.join(dir, 'index.html')}`;
}
