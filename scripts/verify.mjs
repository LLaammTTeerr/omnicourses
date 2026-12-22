#!/usr/bin/env node
import { npmRun, runAlone, runTogether } from './steps.mjs';

const WORKSPACES = ['src/backend', 'src/frontend'];
const inEachWorkspace = (script) => WORKSPACES.map((workspace) => npmRun(script, workspace));

const EACH_ON_ONE_CORE = [npmRun('lint'), ...inEachWorkspace('typecheck'), ...inEachWorkspace('build')];
const EACH_ON_ALL_CORES = inEachWorkspace('test');

const passed = (await runTogether(EACH_ON_ONE_CORE)) && EACH_ON_ALL_CORES.map(runAlone).every(Boolean);
process.exitCode = passed ? 0 : 1;
