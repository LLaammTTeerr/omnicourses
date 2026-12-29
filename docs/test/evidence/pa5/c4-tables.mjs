import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../../../..');
const RUN_DATE = '2026-12-29';
const RUN_DIR = path.join(HERE, `c4-${RUN_DATE}`);
const REPORT_FILE = path.join(REPO_ROOT, 'report/assignments/PA5/AutomatedTestReport.tex');
const FEATURE_MAP_FILE = path.join(REPO_ROOT, 'report/assignments/PA5/feature-map.md');
const PA5_README_FILE = path.join(REPO_ROOT, 'report/assignments/PA5/README.md');
const UNIT_SIDES = ['backend', 'frontend'];
const BROWSERS = ['chromium', 'firefox', 'webkit'];
const PROJECTS = [
  { name: 'chromium', label: 'C' },
  { name: 'firefox', label: 'F' },
  { name: 'webkit', label: 'W' },
  { name: 'phone-chromium', label: 'PC' },
  { name: 'phone-webkit', label: 'PW' },
];
const COVERAGE_REPORTS = [
  { file: 'coverage-unit-backend.json', label: 'Unit, backend' },
  { file: 'coverage-unit-frontend.json', label: 'Unit, frontend' },
  { file: 'coverage-system-backend.json', label: 'System, backend' },
  { file: 'coverage-system-backend-including-unloaded.json', label: 'System, backend, with the unloaded files' },
  { file: 'coverage-system-frontend.json', label: 'System, frontend' },
];
const RAW_COVERAGE_DIRS = {
  'coverage-unit-backend.json': 'cov-unit-backend',
  'coverage-unit-frontend.json': 'cov-unit-frontend',
  'coverage-system-backend.json': 'cov-system-backend',
  'coverage-system-backend-including-unloaded.json': 'cov-system-backend-including-unloaded',
  'coverage-system-frontend.json': 'cov-system-frontend',
};
const COVERAGE_SUMMARY_FILE = 'coverage-summary.json';
const METRICS = ['statements', 'branches', 'functions'];
const SYSTEM_DIR = 'src/frontend/system/';
const INFRASTRUCTURE_SCRIPTS = new Set(['accessibility.scenario.ts', 'page-errors.scenario.ts']);
const EVERY_SCREEN = 'All';
const TOP_LEVEL = 'Top-level files and setup';
const SHARED_RULE_USE_CASE = 'UC-19';
const PASSED = 'passed';
const FAILED = 'failed';
const SKIPPED = 'skipped';
const EXPECTED_FAILURE = 'expected failure';
const CELL = { [PASSED]: 'P', [FAILED]: '\\textbf{X}', [SKIPPED]: '--' };
const ERROR_LINE_LIMIT = 200;
const ANSI_PATTERN = /\u001b\[[0-9;]*m/g;
const SCENARIO_ROW_PATTERN = /^\| `([^`]+)` › (.+?) \| (.+?) \| (.+?) \|$/;
const FEATURE_ROW_PATTERN = /^\| (F\d+) \| (.+?) \| (.+?) \| (.+?) \|$/;
const USE_CASE_PATTERN = /(UC-\d+) ([^,]+)/g;
const MUTATION_SCORE_PATTERN = /it was ([\d.]+) %/;
const MUTATION_THRESHOLD_PATTERN = /fails below (\d+) %/;
const NOT_BUILT = 'not built';
const PERCENT_DIGITS = 1;
const CAUSES = [
  { pattern: /has been closed|crashed|Target closed|browser has disconnected/i, text: 'the browser stopped' },
  { pattern: /uncaught|page error/i, text: 'an uncaught page error' },
  { pattern: /Timeout|timed out/i, text: 'a timeout' },
];
const OTHER_CAUSE = 'an assertion failed';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const runFile = (name) => path.join(RUN_DIR, name);
const sum = (values) => values.reduce((total, value) => total + value, 0);
const countBy = (items, predicate) => items.filter(predicate).length;
const groupBy = (items, key) => items.reduce((groups, item) => groups.set(key(item), [...(groups.get(key(item)) ?? []), item]), new Map());
const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const thousands = (value) => value.toLocaleString('en-US');
const percent = (part, whole) => (whole === 0 ? '--' : ((100 * part) / whole).toFixed(PERCENT_DIGITS));
const csvField = (value) => (/[",\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value));
const csvLine = (fields) => fields.map(csvField).join(',');
const latex = (text) => String(text).replace(/[\\&%$#_{}~^]/g, (character) => (character === '\\' ? '\\textbackslash{}' : `\\${character}`));
const row = (cells) => `${cells.join(' & ')}\\\\`;
const firstLine = (text) => String(text ?? '').replace(ANSI_PATTERN, '').split('\n').find((line) => line.trim()) ?? '';
const shortError = (text) => firstLine(text).replaceAll(`${REPO_ROOT}/`, '').trim().slice(0, ERROR_LINE_LIMIT);

function playwrightSpecs(suite) {
  return [...(suite.specs ?? []), ...(suite.suites ?? []).flatMap(playwrightSpecs)];
}

function projectStatus(test) {
  const last = test.results.at(-1);
  if (test.status === SKIPPED || !last) return SKIPPED;
  return last.status === PASSED ? PASSED : FAILED;
}

function compactPlaywright(report) {
  return report.suites.flatMap(playwrightSpecs).flatMap((spec) =>
    spec.tests.map((test) => ({
      script: `${SYSTEM_DIR}${spec.file}`,
      scenario: spec.title,
      project: test.projectName,
      result: projectStatus(test),
      error: shortError(test.results.at(-1)?.error?.message),
    })),
  );
}

function relativeCoverage(summary) {
  return Object.fromEntries(
    Object.entries(summary).map(([file, figures]) => [file === 'total' ? file : path.relative(REPO_ROOT, file), Object.fromEntries(METRICS.map((metric) => [metric, figures[metric]]))]),
  );
}

function extract(rawDir) {
  mkdirSync(RUN_DIR, { recursive: true });
  for (const name of ['unit-backend.json', 'unit-frontend.json', 'browser.json', 'browser-rerun.json']) copyFileSync(path.join(rawDir, name), runFile(name));
  for (const name of ['system.json', 'system-rerun.json']) writeFileSync(runFile(name), `${JSON.stringify(compactPlaywright(readJson(path.join(rawDir, `playwright-${name}`))), null, 1)}\n`);
  for (const [name, dir] of Object.entries(RAW_COVERAGE_DIRS)) writeFileSync(runFile(name), `${JSON.stringify(relativeCoverage(readJson(path.join(rawDir, dir, COVERAGE_SUMMARY_FILE))), null, 1)}\n`);
}

function componentOf(file, side) {
  const [folder, ...rest] = path.relative(`src/${side}/src`, file).split(path.sep);
  return folder.startsWith('..') || rest.length === 0 ? TOP_LEVEL : folder;
}

function coverageByComponent(summary, side) {
  const files = Object.entries(summary).filter(([file]) => file !== 'total');
  return groupBy(files, ([file]) => componentOf(file, side));
}

function coverageCells(entries) {
  return METRICS.map((metric) => percent(sum(entries.map(([, figures]) => figures[metric].covered)), sum(entries.map(([, figures]) => figures[metric].total))));
}

function componentOrder(a, b) {
  if (a === TOP_LEVEL || b === TOP_LEVEL) return a === TOP_LEVEL ? -1 : 1;
  return a.localeCompare(b, 'en');
}

const componentLabel = (component) => (component === TOP_LEVEL ? component : `\\texttt{${latex(component)}}`);

function unitRows(cases, summary, side) {
  const tests = groupBy(cases, (test) => componentOf(test.script, side));
  const coverage = coverageByComponent(summary, side);
  const components = [...new Set([...tests.keys(), ...coverage.keys()])].sort(componentOrder);
  const lines = components.map((component) => {
    const own = tests.get(component) ?? [];
    return row([componentLabel(component), new Set(own.map((test) => test.script)).size, own.length, ...coverageCells(coverage.get(component) ?? [])]);
  });
  const total = METRICS.map((metric) => summary.total[metric].pct.toFixed(PERCENT_DIGITS));
  return [...lines, row(['\\textbf{Total}', new Set(cases.map((test) => test.script)).size, cases.length, ...total])];
}

function browserRows(cases) {
  const perComponent = groupBy(cases, (test) => componentOf(test.script, 'frontend'));
  const cell = (own, browser) => {
    const runs = own.filter((test) => test.project === browser);
    const failed = countBy(runs, (test) => test.result === FAILED);
    const skipped = countBy(runs, (test) => test.result === SKIPPED);
    const notes = [failed && `${failed} \\textbf{X}`, skipped && `${skipped} skipped`].filter(Boolean);
    const passed = countBy(runs, (test) => test.result === PASSED);
    return notes.length ? `${passed} (${notes.join(', ')})` : String(passed);
  };
  const line = (label, own) => row([label, new Set(own.map((test) => test.script)).size, own.length / BROWSERS.length, ...BROWSERS.map((browser) => cell(own, browser))]);
  const components = [...perComponent.keys()].sort(componentOrder);
  return [...components.map((component) => line(componentLabel(component), perComponent.get(component))), line('\\textbf{Total}', cases)];
}

function readFeatureMap() {
  const lines = readFileSync(FEATURE_MAP_FILE, 'utf8').split(/\r?\n/);
  const scenarios = new Map();
  const features = [];
  for (const line of lines) {
    const scenario = line.match(SCENARIO_ROW_PATTERN);
    if (scenario) scenarios.set(scenarioKey(scenario[1], scenario[2]), { useCases: [...scenario[3].matchAll(USE_CASE_PATTERN)].map(([, id, name]) => ({ id, name: name.trim() })), features: scenario[4].split(',').map((feature) => feature.trim()) });
    const feature = line.match(FEATURE_ROW_PATTERN);
    if (feature) features.push({ id: feature[1], name: feature[2], useCases: feature[3], built: !feature[4].includes(NOT_BUILT) });
  }
  return { scenarios, features };
}

function scenarioKey(script, title) {
  return `${path.basename(script)} › ${title.toLowerCase()}`;
}

function systemScenarios(runs, rerun, map) {
  const rerunResult = new Map(rerun.map((run) => [`${run.script} ${run.scenario} ${run.project}`, run]));
  const scenarios = [...groupBy(runs, (run) => `${run.script} ${run.scenario}`).values()].map((projectRuns) => {
    const { script, scenario } = projectRuns[0];
    const infrastructure = INFRASTRUCTURE_SCRIPTS.has(path.basename(script));
    const mapped = map.scenarios.get(scenarioKey(script, scenario));
    const results = Object.fromEntries(projectRuns.map((run) => [run.project, run]));
    const reruns = projectRuns.filter((run) => run.result === FAILED).map((run) => ({ first: run, again: rerunResult.get(`${run.script} ${run.scenario} ${run.project}`) }));
    return { script, scenario, infrastructure, useCases: mapped?.useCases ?? [], features: mapped?.features ?? [], results, reruns };
  });
  const unmapped = scenarios.filter((scenario) => !scenario.infrastructure && scenario.useCases.length === 0);
  if (unmapped.length) throw new Error(`feature-map.md has no row for:\n${unmapped.map((scenario) => scenarioKey(scenario.script, scenario.scenario)).join('\n')}`);
  return scenarios.sort((a, b) => a.script.localeCompare(b.script, 'en') || a.scenario.localeCompare(b.scenario, 'en'));
}

const useCaseText = (scenario) => (scenario.infrastructure ? EVERY_SCREEN : scenario.useCases.map((useCase) => useCase.id).join(', '));

function scenarioRows(scenarios) {
  const lines = [];
  let script = '';
  scenarios.forEach((scenario, index) => {
    if (scenario.script !== script) {
      script = scenario.script;
      lines.push(`\\multicolumn{${PROJECTS.length + 3}}{@{}l}{\\headingfont\\color{ocNavy}\\scriptsize\\texttt{${latex(path.basename(script))}}}\\\\*`);
    }
    lines.push(row([index + 1, latex(capitalise(scenario.scenario)), useCaseText(scenario), ...PROJECTS.map((project) => CELL[scenario.results[project.name]?.result ?? SKIPPED])]));
  });
  return lines;
}

function causeOf(error) {
  return (CAUSES.find((cause) => cause.pattern.test(error)) ?? { text: OTHER_CAUSE }).text;
}

function rerunText(again) {
  if (!again) return 'not rerun';
  return again.result === PASSED ? 'passed' : `failed again: ${causeOf(again.error)}`;
}

function rerunRows(scenarios) {
  const reruns = scenarios.flatMap((scenario) => scenario.reruns.map((rerun) => ({ scenario, ...rerun })));
  if (reruns.length === 0) return [row(['No run failed, so nothing was rerun.', '--', '--', '--'])];
  const label = (project) => PROJECTS.find((candidate) => candidate.name === project).label;
  return reruns.map(({ scenario, first, again }) => row([latex(capitalise(scenario.scenario)), label(first.project), causeOf(first.error), rerunText(again)]));
}

function passingScenario(scenario) {
  return Object.values(scenario.results).some((run) => run.result === PASSED);
}

function featureCoverage(scenarios, map) {
  return map.features.map((feature) => {
    const own = scenarios.filter((scenario) => scenario.features.includes(feature.id));
    const useCases = [...new Set(own.flatMap((scenario) => scenario.useCases.map((useCase) => useCase.id)))].sort();
    return { ...feature, useCases: useCases.length ? useCases.join(', ') : feature.useCases, scenarios: own.length, covered: own.some(passingScenario) };
  });
}

function featureRows(features) {
  return features.map((feature) => row([feature.id, latex(feature.name), feature.useCases, feature.scenarios || '--', feature.built ? (feature.covered ? 'yes' : 'no') : NOT_BUILT]));
}

function useCaseCoverage(scenarios) {
  const useCases = new Map();
  for (const scenario of scenarios)
    for (const useCase of scenario.useCases) {
      const entry = useCases.get(useCase.id) ?? { ...useCase, scenarios: 0, covered: false };
      useCases.set(useCase.id, { ...entry, scenarios: entry.scenarios + 1, covered: entry.covered || passingScenario(scenario) });
    }
  return [...useCases.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function useCaseRows(useCases) {
  return useCases.map((useCase) => row([useCase.id, latex(useCase.name), useCase.scenarios]));
}

function coverageRows(coverage) {
  return COVERAGE_REPORTS.map((report) => row([report.label, ...METRICS.map((metric) => coverage[report.file].total[metric].pct.toFixed(2))]));
}

function mutationScore() {
  const readme = readFileSync(PA5_README_FILE, 'utf8');
  return { score: readme.match(MUTATION_SCORE_PATTERN)[1], threshold: readme.match(MUTATION_THRESHOLD_PATTERN)[1] };
}

function headline({ unit, browser, browserRerun, scenarios, features, useCases, coverage }) {
  const runs = scenarios.flatMap((scenario) => Object.values(scenario.results));
  const reruns = scenarios.flatMap((scenario) => scenario.reruns);
  const built = features.filter((feature) => feature.built);
  const pct = (report, metric) => coverage[report].total[metric].pct.toFixed(2);
  return {
    unitBackend: unit.backend.length,
    unitFrontend: unit.frontend.length,
    expectedFailures: countBy([...unit.backend, ...unit.frontend], (test) => test.result === EXPECTED_FAILURE),
    unitFailed: countBy([...unit.backend, ...unit.frontend], (test) => test.result === FAILED),
    browserFiles: new Set(browser.map((test) => test.script)).size,
    browserCases: browser.length / BROWSERS.length,
    browserRuns: browser.length,
    browserPassed: countBy(browser, (test) => test.result === PASSED),
    browserFailed: countBy(browser, (test) => test.result === FAILED),
    browserSkipped: countBy(browser, (test) => test.result === SKIPPED),
    browserRerunPassed: countBy(browserRerun, (test) => test.result === PASSED),
    browserRerunFailed: countBy(browserRerun, (test) => test.result === FAILED),
    scenarios: scenarios.length,
    runs: runs.length,
    executed: countBy(runs, (run) => run.result !== SKIPPED),
    passed: countBy(runs, (run) => run.result === PASSED),
    failed: countBy(runs, (run) => run.result === FAILED),
    skipped: countBy(runs, (run) => run.result === SKIPPED),
    failedByProject: Object.fromEntries(PROJECTS.map((project) => [project.name, countBy(runs, (run) => run.project === project.name && run.result === FAILED)])),
    rerunPassed: countBy(reruns, (rerun) => rerun.again?.result === PASSED),
    rerunFailed: countBy(reruns, (rerun) => rerun.again?.result === FAILED),
    featuresBuilt: built.length,
    featuresCovered: countBy(built, (feature) => feature.covered),
    features: features.length,
    useCasesCovered: countBy(useCases, (useCase) => useCase.covered),
    useCases: useCases.length,
    unitStatements: [pct('coverage-unit-backend.json', 'statements'), pct('coverage-unit-frontend.json', 'statements')],
    systemStatements: [pct('coverage-system-backend.json', 'statements'), pct('coverage-system-frontend.json', 'statements')],
    mutation: mutationScore(),
  };
}

function summaryRows(figures) {
  const share = (part, whole) => `${part} of ${whole} (${percent(part, whole)}\\%)`;
  return [
    row(['Unit test cases, backend', thousands(figures.unitBackend)]),
    row(['Unit test cases, frontend', thousands(figures.unitFrontend)]),
    row(['Browser-mode component test cases', figures.browserCases]),
    row(['Browser-mode runs in three browsers, skipped runs left out', thousands(figures.browserPassed + figures.browserFailed)]),
    row(['\\quad passed', thousands(figures.browserPassed)]),
    row(['\\quad failed', figures.browserFailed]),
    row(['System scenarios', figures.scenarios]),
    row(['System scenario runs in five browser projects, skipped runs left out', figures.executed]),
    row(['\\quad passed', figures.passed]),
    row(['\\quad failed', figures.failed]),
    row(['Functional coverage, features built', share(figures.featuresCovered, figures.featuresBuilt)]),
    row(['Functional coverage, all Vision features', share(figures.featuresCovered, figures.features)]),
    row(['Use cases covered, of those built', `${figures.useCasesCovered} of ${figures.useCases}`]),
    row(['Unit statement coverage, backend and frontend', figures.unitStatements.map((value) => `${value}\\%`).join(' and ')]),
    row(['System statement coverage, backend and frontend', figures.systemStatements.map((value) => `${value}\\%`).join(' and ')]),
    row(['Mutation score, rule engine', `${figures.mutation.score}\\% (threshold ${figures.mutation.threshold}\\%)`]),
  ];
}

function splice(tex, anchor, rows) {
  const start = tex.indexOf(anchor);
  if (start < 0 || tex.indexOf(anchor, start + 1) >= 0) throw new Error(`the report needs exactly one "${anchor}"`);
  const end = tex.indexOf('\\end{', start);
  const head = tex.indexOf('\\endhead', start);
  const bodyStart = head >= 0 && head < end ? tex.indexOf('\n', head) + 1 : tex.indexOf('\n', tex.indexOf('\\hdrline', start)) + 1;
  return `${tex.slice(0, bodyStart)}${rows.join('\n')}\n${tex.slice(end)}`;
}

function unitCsv(unit) {
  const lines = UNIT_SIDES.flatMap((side) => unit[side].map((test) => csvLine([side, componentOf(test.script, side), test.name, test.script, test.result])));
  return [csvLine(['side', 'component', 'test case', 'script', 'result']), ...lines].join('\n');
}

function browserCsv(browser) {
  const cases = [...groupBy(browser, (test) => `${test.script} ${test.name}`).values()];
  const result = (runs, project) => runs.find((run) => run.project === project)?.result ?? SKIPPED;
  const lines = cases.map((runs) => csvLine([componentOf(runs[0].script, 'frontend'), runs[0].name, runs[0].script, ...BROWSERS.map((project) => result(runs, project)), runs.map((run) => run.error && `${run.project}: ${run.error}`).filter(Boolean).join('; ')]));
  return [csvLine(['component', 'test case', 'script', ...BROWSERS, 'error']), ...lines].join('\n');
}

function systemCsv(scenarios) {
  const errors = (runs) => runs.map((run) => `${run.project}: ${run.error}`).join('; ');
  const lines = scenarios.map((scenario) =>
    csvLine([
      scenario.script,
      scenario.scenario,
      useCaseText(scenario),
      scenario.infrastructure ? EVERY_SCREEN : scenario.features.join(', '),
      ...PROJECTS.map((project) => scenario.results[project.name]?.result ?? SKIPPED),
      scenario.reruns.map((rerun) => `${rerun.first.project}: ${rerun.again?.result ?? 'not rerun'}`).join('; '),
      errors(scenario.reruns.map((rerun) => rerun.first)),
      errors(scenario.reruns.map((rerun) => rerun.again).filter((again) => again?.result === FAILED)),
    ]),
  );
  const header = ['script', 'scenario', 'use case', 'feature', ...PROJECTS.map((project) => project.name), 'rerun of the failed runs', 'error in the first run', 'error in the rerun'];
  return [csvLine(header), ...lines].join('\n');
}

function render() {
  const unit = Object.fromEntries(UNIT_SIDES.map((side) => [side, readJson(runFile(`unit-${side}.json`))]));
  const browser = readJson(runFile('browser.json'));
  const browserRerun = readJson(runFile('browser-rerun.json'));
  const coverage = Object.fromEntries(COVERAGE_REPORTS.map((report) => [report.file, readJson(runFile(report.file))]));
  const map = readFeatureMap();
  const scenarios = systemScenarios(readJson(runFile('system.json')), readJson(runFile('system-rerun.json')), map);
  const features = featureCoverage(scenarios, map);
  const useCases = useCaseCoverage(scenarios);
  const figures = headline({ unit, browser, browserRerun, scenarios, features, useCases, coverage });
  writeFileSync(path.join(HERE, `unit-results-${RUN_DATE}.csv`), `${unitCsv(unit)}\n`);
  writeFileSync(path.join(HERE, `browser-results-${RUN_DATE}.csv`), `${browserCsv(browser)}\n`);
  writeFileSync(path.join(HERE, `system-results-${RUN_DATE}.csv`), `${systemCsv(scenarios)}\n`);
  const tables = [
    ['\\hcell{Measure} & \\hcell{Result}', summaryRows(figures)],
    ['\\subsection{Backend}', unitRows(unit.backend, coverage['coverage-unit-backend.json'], 'backend')],
    ['\\subsection{Frontend}', unitRows(unit.frontend, coverage['coverage-unit-frontend.json'], 'frontend')],
    ['\\subsection{Frontend, browser mode}', browserRows(browser)],
    ['\\hcell{No.} & \\hcell{Feature}', featureRows(features)],
    ['\\hcell{Use case} & \\hcell{Name}', useCaseRows(useCases)],
    ['\\hcell{No.} & \\hcell{Scenario}', scenarioRows(scenarios)],
    ['\\hcell{Scenario} & \\hcell{Browser}', rerunRows(scenarios)],
    ['\\hcell{Report} & \\hcell{Statements', coverageRows(coverage)],
  ];
  writeFileSync(REPORT_FILE, tables.reduce((tex, [anchor, rows]) => splice(tex, anchor, rows), readFileSync(REPORT_FILE, 'utf8')));
  console.log(JSON.stringify(figures, null, 2));
}

const [command, rawDir] = process.argv.slice(2);
if (command === 'extract') extract(path.resolve(rawDir));
render();
