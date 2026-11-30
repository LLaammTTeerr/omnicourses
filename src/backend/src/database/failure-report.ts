import { failureKind, stackFrames } from '../common/failure-kind.js';

export const FAILURE_EXIT_CODE = 1;

export function failureReport(error: unknown): string {
  const frames = stackFrames(error);
  return frames ? `${failureKind(error)}\n${frames}` : failureKind(error);
}

export function reportFailureAndExit(error: unknown): void {
  console.error(failureReport(error));
  process.exit(FAILURE_EXIT_CODE);
}
