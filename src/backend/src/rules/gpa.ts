import { fourPointTenths, TENTHS_PER_POINT, toTenths } from './grades.js';

export interface WeightedGrade {
  grade: number;
  credits: number;
}

const HUNDREDTHS = 100;

function toHundredths(numerator: number, denominator: number): number {
  return Math.floor((numerator * 2 * HUNDREDTHS + denominator) / (2 * denominator)) / HUNDREDTHS;
}

function weighted(items: readonly WeightedGrade[], tenthsOf: (grade: number) => number): number | null {
  const credits = items.reduce((sum, i) => sum + i.credits, 0);
  if (credits === 0) return null;
  const numerator = items.reduce((sum, i) => sum + tenthsOf(i.grade) * i.credits, 0);
  return toHundredths(numerator, credits * TENTHS_PER_POINT);
}

export function weightedAverage(items: readonly WeightedGrade[]): number | null {
  return weighted(items, toTenths);
}

export function fourPointAverage(items: readonly WeightedGrade[]): number | null {
  return weighted(items, fourPointTenths);
}
