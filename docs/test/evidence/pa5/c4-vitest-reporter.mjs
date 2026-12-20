import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const OUTPUT_FILE_VARIABLE = 'C4_RESULTS_FILE';
const EXPECTED_FAILURE = 'expected failure';
const MODULE_TYPE = 'module';

function caseName(test) {
  const names = [];
  for (let node = test; node.type !== MODULE_TYPE; node = node.parent) names.unshift(node.name);
  return names.join(' ');
}

function outcome(test) {
  const { state } = test.result();
  return state === 'passed' && test.options.fails ? EXPECTED_FAILURE : state;
}

function firstErrorLine(test) {
  const [error] = test.result().errors ?? [];
  return error ? String(error.message).split('\n')[0] : '';
}

function record(testModule, test) {
  return {
    project: testModule.project.name,
    script: path.relative(REPO_ROOT, testModule.moduleId),
    name: caseName(test),
    result: outcome(test),
    error: firstErrorLine(test),
  };
}

export default class C4ResultsReporter {
  onTestRunEnd(testModules) {
    const cases = testModules.flatMap((testModule) => [...testModule.children.allTests()].map((test) => record(testModule, test)));
    const file = process.env[OUTPUT_FILE_VARIABLE];
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(cases, null, 1)}\n`);
  }
}
