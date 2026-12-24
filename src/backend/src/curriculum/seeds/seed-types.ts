import type { TermNumber } from '../../terms/term.js';
import type { RequirementGroupKind, TrainingType } from '../curriculum-rules.js';

export type Page = number;

export interface PrintedRow {
  code: string;
  code_printed?: string;
  name_vi: string;
  credits: number;
  theory_periods: number | null;
  lab_periods: number | null;
  exercise_periods: number | null;
  project_periods: number | null;
  type: 'BB' | 'TC';
  counts_toward_total: boolean;
  counts_toward_gpa: boolean;
  page: Page;
  needs_check?: string;
}

export interface PrintedGroup {
  name: string;
  name_en?: string;
  kind: RequirementGroupKind;
  credits_total: number | null;
  credits_total_min: number | null;
  official_notes: string | null;
  official_notes_en?: string;
  page: Page;
  credits_pages: Page[];
  options?: { codes: string[]; page: Page; at_least?: boolean }[];
  options_are_rules?: true;
  outside_total?: boolean;
  overflow_to?: string;
  rows: PrintedRow[];
  needs_check?: string;
}

interface AppendixRow {
  code: string;
  name_vi: string;
  name_en: string;
  page: Page;
}

interface PrintedBlock {
  name: string;
  credits: number;
  at_least: boolean;
  groups: string[];
  page: Page;
}

interface SeedProgram {
  code: string;
  name_vi: string;
  name_en: string | null;
  faculty: string | null;
  training_type: TrainingType;
  page: Page;
}

interface SeedCurriculum {
  cohort_year: number;
  code: string;
  name_vi: string;
  name_en: string | null;
  language: string | null;
  total_credits_min: number;
  total_credits_pages: Page[];
  decision: { number: string; date: string; page: Page; note?: string };
}

export interface KnownDiscrepancy {
  pages: Page[];
  description: string;
  resolution: string;
}

interface PrintedSubtotal {
  name: string;
  credits: number;
  groups: string[];
  page: Page;
  note?: string;
}

export interface NoPrerequisitesDecision {
  decided_by: string;
  date: string;
  source: string;
  except: PrerequisiteException[];
}

interface PrerequisiteException {
  code: string;
  requires: string[];
  printed: string;
  pages: Record<string, Page>;
  decided_by: string;
  date: string;
}

export interface StudyTermSeed {
  year_of_study: number;
  term_number: TermNumber;
}

export interface RegistrationRuleSeed {
  code: string;
  earliest?: StudyTermSeed;
  accumulated_credits_min?: { credits: number; from: { year: number; term_number: TermNumber } };
  is_internship?: true;
  directly_after?: string;
  decided_by: string;
  date: string;
  source: string;
}

export interface CurriculumSeed {
  source: { file: string; pages: number; structure?: { file: string; pages: number } };
  program: SeedProgram;
  curriculum: SeedCurriculum;
  offered: boolean;
  blocks: PrintedBlock[];
  subtotals?: PrintedSubtotal[];
  groups: PrintedGroup[];
  appendix: AppendixRow[];
  known_discrepancies: KnownDiscrepancy[];
  no_prerequisites?: NoPrerequisitesDecision;
  registration_rules?: RegistrationRuleSeed[];
}

export interface CatalogCourse {
  code: string;
  name_vi: string;
  name_en: string | null;
  credits: number;
  theory_periods: number | null;
  lab_periods: number | null;
  exercise_periods: number | null;
  project_periods: number | null;
}

export interface CatalogDecision {
  code: string;
  field: keyof Omit<CatalogCourse, 'code'>;
  printed: { curriculum: string; value: string | number | null; pages: Page[] }[];
  catalog_value: string | number | null;
  reason: string;
}
