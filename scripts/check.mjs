#!/usr/bin/env node
import { inEachWorkspace, npmRun, runTogether } from './steps.mjs';

const passed = await runTogether([npmRun('lint'), ...inEachWorkspace('typecheck'), ...inEachWorkspace('test:changed')]);
process.exitCode = passed ? 0 : 1;
