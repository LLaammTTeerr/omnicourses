#!/usr/bin/env node
import { inEachWorkspace, npmRun, runAlone, runTogether } from './steps.mjs';

const EACH_ON_ONE_CORE = [npmRun('lint'), ...inEachWorkspace('typecheck'), ...inEachWorkspace('build')];
const EACH_ON_ALL_CORES = inEachWorkspace('test');

const passed = (await runTogether(EACH_ON_ONE_CORE)) && EACH_ON_ALL_CORES.map(runAlone).every(Boolean);
process.exitCode = passed ? 0 : 1;
