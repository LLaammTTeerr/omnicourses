import { failureKind, stackFrames } from '../common/failure-kind.js';

export function failureReport(error: unknown): string {
  const frames = stackFrames(error);
  return frames ? `${failureKind(error)}\n${frames}` : failureKind(error);
}
