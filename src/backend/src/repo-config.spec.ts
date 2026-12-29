import { globSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import vitestConfig from '../vitest.config.mjs';

const ROOT = join(__dirname, '../../..');
const BACKEND_ROOT = join(__dirname, '..');
const RULE_ENGINE_FOLDER = 'src/rules';
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

const HOST_SET_SETTINGS = ['NODE_ENV'];
const FRONTEND_SETTING_PREFIX = 'VITE_';
const ENV_READ = /(?:\benv\.|\bwholeNumber\(\s*['"`])([A-Z][A-Z0-9_]*)/g;
const ENV_EXAMPLE_NAME = /^#?\s*([A-Z][A-Z0-9_]*)=/gm;
const VITE_READ = /import\.meta\.env\.(VITE_[A-Z0-9_]+)/g;
const PACKAGE_FILES = ['package.json', 'src/backend/package.json', 'src/frontend/package.json'];
const DEPENDENCY_SECTIONS = ['dependencies', 'devDependencies'];
const FRONTEND_SOURCE = 'src/frontend/src';
const FRONTEND_SOURCE_FILE = /\.(ts|vue)$/;
const NOT_PRODUCTION = /\.spec\.ts$|(^|\/)testing\//;
const EXACT_VERSION = /^\d+\.\d+\.\d+$/;
const BACKEND_PACKAGE = 'src/backend/package.json';
const FRONTEND_PACKAGE = 'src/frontend/package.json';
const STACK_PACKAGES: Record<string, [string, string[]]> = {
  NestJS: ['@nestjs/core', [BACKEND_PACKAGE]],
  'Nest CLI': ['@nestjs/cli', [BACKEND_PACKAGE]],
  Swagger: ['@nestjs/swagger', [BACKEND_PACKAGE]],
  TypeORM: ['typeorm', [BACKEND_PACKAGE]],
  TypeScript: ['typescript', [BACKEND_PACKAGE]],
  Vue: ['vue', [FRONTEND_PACKAGE]],
  Vite: ['vite', [FRONTEND_PACKAGE]],
  Vitest: ['vitest', [BACKEND_PACKAGE, FRONTEND_PACKAGE]],
};

const namesIn = (text: string, pattern: RegExp): string[] => [...new Set([...text.matchAll(pattern)].map((m) => m[1]!))].sort();
const withForwardSlashes = (path: string): string => path.replaceAll('\\', '/');
const isFrontendSetting = (name: string): boolean => name.startsWith(FRONTEND_SETTING_PREFIX);

const frontendProductionText = (): string =>
  readdirSync(join(ROOT, FRONTEND_SOURCE), { recursive: true, encoding: 'utf8' })
    .map(withForwardSlashes)
    .filter((path) => FRONTEND_SOURCE_FILE.test(path) && !NOT_PRODUCTION.test(path))
    .map((path) => read(join(FRONTEND_SOURCE, path)))
    .join('\n');

function versionsIn(path: string, pattern: RegExp): Record<string, string> {
  const versions = [...read(path).matchAll(new RegExp(pattern, 'gm'))].map((m) => m[1]!);
  if (versions.length === 0) throw new Error(`${path} does not state the version matched by ${pattern}`);
  return Object.fromEntries(versions.map((version, index) => [`${path}#${index + 1}`, version]));
}

const versionIn = (path: string, pattern: RegExp): string => Object.values(versionsIn(path, pattern))[0]!;

function expectOneVersion(versions: Record<string, string>): void {
  const [first] = Object.values(versions);
  expect(versions).toEqual(Object.fromEntries(Object.keys(versions).map((file) => [file, first])));
}

describe('compose.yaml', () => {
  it('publishes ports on the loopback address only, because the database password is known', () => {
    const ports = [...read('compose.yaml').matchAll(/^\s*-\s*"?([\d.:]+)"?\s*$/gm)].map((m) => m[1]!);
    expect(ports.length).toBeGreaterThan(0);
    for (const port of ports) expect(port).toMatch(/^127\.0\.0\.1:\d+:\d+$/);
  });
});

describe('coverage gate', () => {
  const productionFilesMatching = (glob: string): string[] =>
    globSync(glob, { cwd: BACKEND_ROOT })
      .map(withForwardSlashes)
      .filter((path) => path.endsWith('.ts') && !NOT_PRODUCTION.test(path));
  const globs = Object.entries(vitestConfig.test?.coverage?.thresholds ?? {}).filter(([, threshold]) => typeof threshold === 'object').map(([key]) => key);

  it('sets a threshold on at least one glob', () => {
    expect(globs.length).toBeGreaterThan(0);
  });

  it.each(globs)('matches at least one production file with the threshold glob %s, or Vitest passes it unchecked', (glob) => {
    expect(productionFilesMatching(glob).length).toBeGreaterThan(0);
  });

  it('covers every production file of the rule engine with a threshold', () => {
    const covered = new Set(globs.flatMap(productionFilesMatching));
    const engineFiles = readdirSync(join(BACKEND_ROOT, RULE_ENGINE_FOLDER))
      .filter((file) => file.endsWith('.ts') && !NOT_PRODUCTION.test(file))
      .map((file) => `${RULE_ENGINE_FOLDER}/${file}`);
    expect(engineFiles.length).toBeGreaterThan(0);
    expect(engineFiles.filter((file) => !covered.has(file))).toEqual([]);
  });
});

describe('settings', () => {
  const documented = namesIn(read('.env.example'), ENV_EXAMPLE_NAME).filter((name) => !HOST_SET_SETTINGS.includes(name));

  it('documents in .env.example every setting the backend reads, and only those', () => {
    const readNames = namesIn(read('src/backend/src/config/env.ts'), ENV_READ).filter((name) => !HOST_SET_SETTINGS.includes(name));
    const backendDocumented = documented.filter((name) => !isFrontendSetting(name));
    expect(backendDocumented).toEqual(readNames);
  });

  it('documents in .env.example every VITE_ setting the frontend reads, and only those', () => {
    const frontendRead = namesIn(frontendProductionText(), VITE_READ);
    expect(documented.filter(isFrontendSetting)).toEqual(frontendRead);
  });
});

describe('pinned runtimes', () => {
  it('states one Node version in .nvmrc and the server setup script and AGENTS.md', () => {
    expectOneVersion({
      '.nvmrc': read('.nvmrc').trim(),
      'deploy/server/setup.sh': versionIn('deploy/server/setup.sh', /^NODE_VERSION=(\S+)$/m),
      ...versionsIn('AGENTS.md', /Node (\d+\.\d+\.\d+)/),
      ...versionsIn('deploy/README.md', /Node (\d+\.\d+\.\d+)/),
    });
  });

  it('states one npm version in the workflows, the server setup script and AGENTS.md', () => {
    expectOneVersion({
      '.github/workflows/ci.yml': versionIn('.github/workflows/ci.yml', /^\s*NPM_VERSION:\s*(\S+)$/m),
      '.github/workflows/release.yml': versionIn('.github/workflows/release.yml', /^\s*NPM_VERSION:\s*(\S+)$/m),
      '.github/workflows/system.yml': versionIn('.github/workflows/system.yml', /^\s*NPM_VERSION:\s*(\S+)$/m),
      '.github/workflows/windows.yml': versionIn('.github/workflows/windows.yml', /^\s*NPM_VERSION:\s*(\S+)$/m),
      'deploy/server/setup.sh': versionIn('deploy/server/setup.sh', /^NPM_VERSION=(\S+)$/m),
      ...versionsIn('AGENTS.md', /\bnpm (\d+\.\d+\.\d+)\b/),
      ...versionsIn('deploy/README.md', /\bnpm (\d+\.\d+\.\d+)\b/),
    });
  });

  it('states one PostgreSQL version in compose.yaml, the workflows, the server setup script and AGENTS.md', () => {
    expectOneVersion({
      'compose.yaml': versionIn('compose.yaml', /image:\s*\S*postgres:(\S+)/),
      '.github/workflows/ci.yml': versionIn('.github/workflows/ci.yml', /image:\s*postgres:(\S+)/),
      '.github/workflows/system.yml': versionIn('.github/workflows/system.yml', /image:\s*postgres:(\S+)/),
      'deploy/server/setup.sh': versionIn('deploy/server/setup.sh', /^PG_IMAGE=\S*postgres:(\S+)$/m),
      ...versionsIn('AGENTS.md', /PostgreSQL (\d+\.\d+)/),
      ...versionsIn('README.md', /PostgreSQL (\d+\.\d+)/),
      ...versionsIn('deploy/README.md', /PostgreSQL (\d+\.\d+)/),
    });
  });
});

describe('environment facts', () => {
  const DEPLOY_SCRIPT = 'deploy/server/omnicourse-deploy';
  const SETUP_SCRIPT = 'deploy/server/setup.sh';
  const DEPLOY_WORKFLOW = '.github/workflows/deploy.yml';
  const DEPLOY_README = 'deploy/README.md';
  const ENVIRONMENTS = [
    {
      short: 'prod',
      long: 'production',
      hostPattern: /== 'production' && 'https:\/\/([^']+)'/,
      triggerBranchPattern: /^  workflow_run:\n(?:    .*\n)*?    branches: \[([\w-]+)\]/,
      restoreHealthPattern: /^curl -fsS http:\/\/127\.0\.0\.1:(\d+)\/api\/health/,
    },
    {
      short: 'stag',
      long: 'staging',
      hostPattern: /\|\| 'https:\/\/([^']+)'/,
      triggerBranchPattern: /^  push:\n    branches: \[([\w-]+)\]/,
      restoreHealthPattern: undefined,
    },
  ];
  const labelled = (label: string, versions: Record<string, string>): Record<string, string> =>
    Object.fromEntries(Object.entries(versions).map(([source, version]) => [`${source} ${label}`, version]));

  it.each(ENVIRONMENTS)('states one port for $long in the deploy script, the setup script and the deploy README', ({ short, restoreHealthPattern }) => {
    expectOneVersion({
      ...versionsIn(DEPLOY_SCRIPT, new RegExp(`^\\s*${short}\\)\\s*branch=[^;]+;\\s*port=(\\d+)`)),
      ...(restoreHealthPattern ? labelled('restore health check', versionsIn(DEPLOY_README, restoreHealthPattern)) : {}),
      ...versionsIn(SETUP_SCRIPT, new RegExp(`^ENVS=\\(.*"${short} \\S+ (\\d+)"`)),
      ...versionsIn(DEPLOY_README, new RegExp(`\\b${short}\\\`? \\(port (\\d+)\\)`)),
    });
  });

  it.each(ENVIRONMENTS)('states one host name for $long in the setup script, the deploy workflow and the deploy README', ({ short, long, hostPattern }) => {
    expectOneVersion({
      ...versionsIn(SETUP_SCRIPT, new RegExp(`^ENVS=\\(.*"${short} (\\S+) \\d+"`)),
      ...versionsIn(DEPLOY_WORKFLOW, hostPattern),
      ...versionsIn(DEPLOY_README, new RegExp(`^\\| ${long} \\| https://(\\S+) \\|`)),
    });
  });

  it.each(ENVIRONMENTS)('states one branch for $long in the deploy script, the deploy workflow and the deploy README', ({ short, long, triggerBranchPattern }) => {
    expectOneVersion({
      ...versionsIn(DEPLOY_SCRIPT, new RegExp(`^\\s*${short}\\)\\s*branch=([^;\\s]+)`)),
      ...labelled('trigger', versionsIn(DEPLOY_WORKFLOW, triggerBranchPattern)),
      ...versionsIn(DEPLOY_WORKFLOW, new RegExp(`${long}:refs/heads/([\\w-]+)`)),
      ...versionsIn(DEPLOY_README, new RegExp(`^\\| ${long} \\| \\S+ \\| \`([\\w-]+)\``)),
    });
  });
});

describe('AGENTS.md stack line', () => {
  const packageVersion = (manifest: string, name: string): string => {
    const parsed = JSON.parse(read(manifest)) as Record<string, Record<string, string> | undefined>;
    return DEPENDENCY_SECTIONS.map((section) => parsed[section]?.[name]).find((version) => version !== undefined) ?? 'missing';
  };

  it('states for each package the version its package.json pins', () => {
    const stated = Object.fromEntries(Object.keys(STACK_PACKAGES).map((entry) => [entry, versionIn('AGENTS.md', new RegExp(`\\b${entry} (\\d+\\.\\d+(?:\\.\\d+)?)`))]));
    const pinned = Object.fromEntries(
      Object.entries(STACK_PACKAGES).map(([entry, [name, manifests]]) => {
        const versions = [...new Set(manifests.map((manifest) => packageVersion(manifest, name)))];
        return [entry, versions.length === 1 ? versions[0] : `${versions.join(' vs ')} (manifests disagree)`];
      }),
    );
    expect(stated).toEqual(pinned);
  });

  it('states the OpenAPI specification version the contract uses', () => {
    const contract = JSON.parse(read('src/backend/openapi.json')) as { openapi: string };
    expect({ OpenAPI: versionIn('AGENTS.md', /OpenAPI (\d+\.\d+\.\d+)/) }).toEqual({ OpenAPI: contract.openapi });
  });
});

describe('README feature table', () => {
  const OPERATIONS_ROUTES = ['health'];
  const WILDCARD = '*';
  const API_PREFIX = /^\/api\//;
  const ROUTE_IN_BACKTICKS = /`(?:[A-Z]+ )?([a-z][\w:/*-]*)`/g;

  const contractRoutes = (): string[] =>
    Object.keys((JSON.parse(read('src/backend/openapi.json')) as { paths: Record<string, unknown> }).paths).map((path) => path.replace(API_PREFIX, '').replace(/\{(\w+)\}/g, ':$1'));
  const tableRows = (): string =>
    read('README.md')
      .split('## What is built')[1]!
      .split('\n')
      .filter((line) => line.startsWith('|'))
      .join('\n');

  it('names every route of the OpenAPI contract, as the table says a route change must', () => {
    const named = [...tableRows().matchAll(ROUTE_IN_BACKTICKS)].map(([, route]) => route!);
    const covered = (route: string) => named.some((name) => name === route || (name.endsWith(`/${WILDCARD}`) && route.startsWith(name.slice(0, -WILDCARD.length))));
    expect(contractRoutes().filter((route) => !OPERATIONS_ROUTES.includes(route) && !covered(route))).toEqual([]);
  });
});

describe('GitHub workflows', () => {
  const WORKFLOW_FOLDER = '.github/workflows';
  const ACTION_USE = /^\s*(?:-\s+)?uses:\s*(.+?)\s*$/gm;
  const PINNED_BY_COMMIT = /^[\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+(\.\d+){0,2}$/;
  const JOB_KEY = /^ {2}([\w-]+):\s*$/;
  const JOB_TIMEOUT = /^ {4}timeout-minutes: \d+\s*$/;
  const STEP_START = /^ {6}- /;
  const CHECKOUT_USE = /^\s+(?:-\s+)?uses:\s*actions\/checkout@/;
  const CHECKOUT_MENTION = /actions\/checkout@/g;
  const TOKEN_DROPPED = /^\s+persist-credentials:\s*false\s*$/;
  const PUSHES_WITH_GIT = /\bgit push\b/;
  const INSTALLS_DEPENDENCIES = /\bnpm (?:ci|install)\b/;
  const workflowFiles = readdirSync(join(ROOT, WORKFLOW_FOLDER)).filter((file) => /\.ya?ml$/.test(file));
  const groupsStartingAt = (lines: string[], start: RegExp): string[][] =>
    lines.reduce<string[][]>((groups, line) => {
      if (start.test(line)) groups.push([line]);
      else groups.at(-1)?.push(line);
      return groups;
    }, []);
  const jobsOf = (file: string): string[][] => groupsStartingAt((read(join(WORKFLOW_FOLDER, file)).split(/^jobs:\s*$/m)[1] ?? '').split('\n'), JOB_KEY);
  const jobName = (file: string, job: string[]): string => `${file}: ${JOB_KEY.exec(job[0]!)![1]}`;
  const CI_FILE = 'ci.yml';
  const SYSTEM_FILE = 'system.yml';
  const TRIGGERS_BLOCK = /^on:\n((?: .*\n)+)/m;
  const TRIGGER = /^ {2}(\w+):/gm;
  const SKIPS_AN_EVENT = /^ {4}if:.*github\.event_name/m;
  const captures = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((m) => m[1]!);
  const jobOf = (file: string, key: string): string => jobsOf(file).find((job) => jobName(file, job) === `${file}: ${key}`)!.join('\n');
  const triggersOf = (file: string): string[] => captures(TRIGGERS_BLOCK.exec(read(join(WORKFLOW_FOLDER, file)))![1]!, TRIGGER);
  const checkoutsOf = (job: string[]): string[][] => groupsStartingAt(job, STEP_START).filter((step) => step.some((line) => CHECKOUT_USE.test(line)));
  const mayKeepCheckoutToken = (job: string[]): boolean =>
    job.some((line) => PUSHES_WITH_GIT.test(line)) && !job.some((line) => INSTALLS_DEPENDENCIES.test(line));

  it('finds the jobs of every workflow, or the timeout check below checks nothing', () => {
    expect(workflowFiles.filter((file) => jobsOf(file).length === 0)).toEqual([]);
  });

  it('gives every job a timeout, so a hung job fails within minutes instead of running for the six-hour default', () => {
    const untimed = workflowFiles.flatMap((file) =>
      jobsOf(file)
        .filter((job) => !job.some((line) => JOB_TIMEOUT.test(line)))
        .map((job) => jobName(file, job)),
    );
    expect(untimed).toEqual([]);
  });

  it('uses at least one action, or the pin check below checks nothing', () => {
    const uses = workflowFiles.flatMap((file) => [...read(join(WORKFLOW_FOLDER, file)).matchAll(ACTION_USE)]);
    expect(uses.length).toBeGreaterThan(0);
  });

  it('pins every action to a full commit SHA with its release tag as a trailing comment, because a tag can be moved', () => {
    const pinnedByTag = workflowFiles.flatMap((file) =>
      [...read(join(WORKFLOW_FOLDER, file)).matchAll(ACTION_USE)].map((m) => m[1]!).filter((use) => !PINNED_BY_COMMIT.test(use)).map((use) => `${file}: ${use}`),
    );
    expect(pinnedByTag).toEqual([]);
  });

  it('finds every checkout step, or the token check below misses some', () => {
    const found = workflowFiles.flatMap((file) => jobsOf(file).flatMap(checkoutsOf)).length;
    const mentioned = workflowFiles.flatMap((file) => [...read(join(WORKFLOW_FOLDER, file)).matchAll(CHECKOUT_MENTION)]).length;
    expect(found).toBeGreaterThan(0);
    expect(found).toBe(mentioned);
  });

  it('keeps the checkout token only in a job that pushes with git and installs no dependencies, because every later step can read it, install scripts included', () => {
    const exposed = workflowFiles.flatMap((file) =>
      jobsOf(file)
        .filter((job) => !mayKeepCheckoutToken(job) && checkoutsOf(job).some((step) => !step.some((line) => TOKEN_DROPPED.test(line))))
        .map((job) => jobName(file, job)),
    );
    expect(exposed).toEqual([]);
  });

  it.each([
    [CI_FILE, 'e2e'],
    [CI_FILE, 'browser'],
    [SYSTEM_FILE, 'system'],
  ])('%s runs the %s job on a pull request', (file, job) => {
    expect(triggersOf(file)).toContain('pull_request');
    expect(jobOf(file, job)).not.toMatch(SKIPS_AN_EVENT);
  });

  it.each([
    ['backend', 'e2e'],
    ['frontend', 'browser'],
  ])('the required %s check waits for the %s job, or a pull request can merge with it red', (check, job) => {
    expect(jobOf(CI_FILE, 'required')).toMatch(new RegExp(`check: ${check}\\n.*needs\\.${job}\\.result`));
  });

  describe('manual production deploy', () => {
    const DEPLOY_FILE = 'deploy.yml';
    const PRODUCTION_GUARD = /^ {14}if \[ "\$INPUT_ENVIRONMENT" = production \]; then\n([\s\S]*?)^ {14}fi\n\s*environment="\$INPUT_ENVIRONMENT"/m;
    const ACCEPTED_EVENT = /\.event == "(\w+)"/g;
    const ACCEPTED_BRANCH = /\.head_branch == "([\w-]+)"/g;
    const PRODUCTION_BRANCH = /production:refs\/heads\/([\w-]+)/;
    const JOB_PERMISSIONS = /^ {4}permissions:\n((?: {6}.*\n)+)/m;
    const deployWorkflow = (): string => read(join(WORKFLOW_FOLDER, DEPLOY_FILE));
    const productionBranch = (): string => PRODUCTION_BRANCH.exec(deployWorkflow())![1]!;
    const productionGuard = (): string => PRODUCTION_GUARD.exec(deployWorkflow())?.[1] ?? '';

    it('refuses to deploy unless a CI run passed on the commit, and says how to get one', () => {
      const guard = productionGuard();
      expect({
        looksUpTheCiRunsOfTheCommit: guard.includes(`gh api "repos/$REPO/actions/workflows/${CI_FILE}/runs?head_sha=$SHA`),
        keepsOnlyRunsThatPassed: guard.includes('.conclusion == "success"'),
        stopsWithAnErrorWhenNoneIsLeft: /if \[ -z "\$ci_run" \]; then\n\s*echo "::error::.*\n\s*exit 1\n/.test(guard),
        namesTheCommandThatRunsCi: guard.includes(`gh workflow run ${CI_FILE} --ref ${productionBranch()}`),
      }).toEqual({ looksUpTheCiRunsOfTheCommit: true, keepsOnlyRunsThatPassed: true, stopsWithAnErrorWhenNoneIsLeft: true, namesTheCommandThatRunsCi: true });
    });

    it('accepts a CI run only from a push or a manual run, never from a pull request', () => {
      expect(triggersOf(CI_FILE)).toContain('pull_request');
      expect(captures(productionGuard(), ACCEPTED_EVENT).sort()).toEqual(['push', 'workflow_dispatch']);
    });

    it('accepts a CI run only on the branch production deploys, because a version bump on the release branch passes CI with its test jobs skipped', () => {
      expect(captures(productionGuard(), ACCEPTED_BRANCH)).toEqual([productionBranch()]);
    });

    it('lets the job that looks up CI read workflow runs with the workflow token, and nothing else', () => {
      const target = jobOf(DEPLOY_FILE, 'target');
      expect(JOB_PERMISSIONS.exec(target)?.[1]!.trim().split(/\n\s*/)).toEqual(['actions: read']);
      expect(target).toContain('GH_TOKEN: ${{ github.token }}');
    });
  });
});

describe('package.json', () => {
  it('pins every dependency to an exact x.y.z version', () => {
    const unpinned = PACKAGE_FILES.flatMap((file) => {
      const manifest = JSON.parse(read(file)) as Record<string, Record<string, string> | undefined>;
      return DEPENDENCY_SECTIONS.flatMap((section) =>
        Object.entries(manifest[section] ?? {})
          .filter(([, version]) => !EXACT_VERSION.test(version))
          .map(([name, version]) => `${file} ${section} ${name}@${version}`),
      );
    });
    expect(unpinned).toEqual([]);
  });
});
