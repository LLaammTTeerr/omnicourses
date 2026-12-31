import { groupBy } from '../../common/collections.js';
import type { CatalogCourse, CatalogDecision, CurriculumSeed, PrintedRow } from './seed-types.js';

const CATALOG_FIELDS = [
  'name_vi',
  'name_en',
  'credits',
  'theory_periods',
  'lab_periods',
  'exercise_periods',
  'project_periods',
] as const satisfies readonly (keyof Omit<CatalogCourse, 'code'>)[];

export function rowToCourse(seed: CurriculumSeed, row: PrintedRow): CatalogCourse {
  const appendix = seed.appendix.find((a) => a.code === row.code);
  return {
    code: row.code,
    name_vi: row.name_vi,
    name_en: appendix?.name_en ?? null,
    credits: row.credits,
    theory_periods: row.theory_periods,
    lab_periods: row.lab_periods,
    exercise_periods: row.exercise_periods,
    project_periods: row.project_periods,
  };
}

interface Sighting {
  course: CatalogCourse;
  label: string;
}

export interface CatalogConflict {
  code: string;
  field: string;
  values: { where: string; value: unknown }[];
}

export const conflictText = (conflict: CatalogConflict): string =>
  `${conflict.code}.${conflict.field}: ` + conflict.values.map((v) => `${JSON.stringify(v.value)} (${v.where})`).join(' vs ');

export class CatalogConflictError extends Error {
  constructor(readonly conflicts: CatalogConflict[]) {
    super(
      `Course catalog conflict: ${conflicts.length} value(s) differ for the same course code. ` +
        'Resolve each in the seed data or with an explicit catalog decision; the seed never lets the last write win.\n' +
        conflicts.map((c) => `  ${conflictText(c)}`).join('\n'),
    );
    this.name = 'CatalogConflictError';
  }
}

export function seedLabel(seed: CurriculumSeed): string {
  return `${seed.program.code} ${seed.curriculum.cohort_year}`;
}

const sightingsIn = (seed: CurriculumSeed): Sighting[] =>
  seed.groups.flatMap((group) => group.rows.map((row) => ({ course: rowToCourse(seed, row), label: `${seedLabel(seed)} p.${row.page}` })));

function settles(decision: CatalogDecision | undefined, printed: readonly unknown[]): decision is CatalogDecision {
  if (!decision) return false;
  const considered = new Set<unknown>(decision.printed.map(({ value }) => value));
  return [...printed, decision.catalog_value].every((value) => considered.has(value));
}

export function buildCatalog(seeds: CurriculumSeed[], decisions: CatalogDecision[]): Map<string, CatalogCourse> {
  const conflicts: CatalogConflict[] = [];
  const catalog = new Map<string, CatalogCourse>();
  for (const [code, sightings] of groupBy(seeds.flatMap(sightingsIn), ({ course }) => course.code)) {
    const values = CATALOG_FIELDS.map((field) => {
      const printed = [...new Set(sightings.map(({ course }) => course[field]).filter((value) => value !== null))];
      if (printed.length <= 1) return [field, printed[0] ?? null];
      const decision = decisions.find((d) => d.code === code && d.field === field);
      if (settles(decision, printed)) return [field, decision.catalog_value];
      conflicts.push({ code, field, values: sightings.map(({ course, label }) => ({ where: label, value: course[field] })) });
      return [field, printed[0]];
    });
    catalog.set(code, { ...sightings[0]!.course, ...Object.fromEntries(values) });
  }
  if (conflicts.length) throw new CatalogConflictError(conflicts);
  return catalog;
}
