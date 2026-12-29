import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { runTogether } from './steps.mjs';

const nodeStep = (name, code) => ({ name, command: process.execPath, args: ['--eval', code] });
let printed;

beforeEach(() => {
  printed = [];
  for (const method of ['log', 'error']) mock.method(console, method, (line) => printed.push(line));
});

afterEach(() => mock.restoreAll());

describe('runTogether', () => {
  it('passes when every step passes, and prints one line for each instead of its output', async () => {
    assert.equal(await runTogether([nodeStep('lint', 'console.log("all is well")'), nodeStep('build', '')]), true);
    assert.equal(printed.length, 2);
    assert.doesNotMatch(printed.join('\n'), /all is well/);
  });

  it('fails when one step fails, prints all that step wrote, and still lets the others finish', async () => {
    const slowPass = nodeStep('build', 'setTimeout(() => {}, 300)');
    const quickFailure = nodeStep('typecheck', 'console.log("TS2322 here"); console.error("and there"); process.exit(2)');
    assert.equal(await runTogether([quickFailure, slowPass]), false);
    assert.match(printed[0], /^FAILED typecheck/);
    assert.match(printed[1], /^ok {5}build/);
    assert.match(printed[2], /=== typecheck ===\nTS2322 here\nand there/);
    assert.equal(printed.length, 3);
  });
});
