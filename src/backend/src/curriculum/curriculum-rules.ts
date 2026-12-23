import type { Term, TermNumber } from '../terms/term.js';

export const TRAINING_TYPES = ['advanced', 'joint', 'high_quality', 'standard'] as const;
export type TrainingType = (typeof TRAINING_TYPES)[number];

export const REQUIREMENT_GROUP_KINDS = ['compulsory', 'elective'] as const;
export type RequirementGroupKind = (typeof REQUIREMENT_GROUP_KINDS)[number];

export type GroupTotalField = 'creditsTotal' | 'creditsTotalMin';

const TOTAL_FIELD_OF_KIND: Record<RequirementGroupKind, GroupTotalField> = {
  compulsory: 'creditsTotal',
  elective: 'creditsTotalMin',
};

export const totalFieldOf = (kind: RequirementGroupKind): GroupTotalField => TOTAL_FIELD_OF_KIND[kind];

export interface CurriculumRuleCourse {
  code: string;
  nameVi: string;
  nameEn: string | null;
  credits: number;
  countsTowardTotal: boolean;
  countsTowardGpa: boolean;
}

export interface CurriculumRuleGroup {
  id: string;
  name: string;
  nameEn: string | null;
  kind: RequirementGroupKind;
  creditsTotal: number | null;
  creditsTotalMin: number | null;
  overflowToGroupId: string | null;
  options: string[][];
  courses: CurriculumRuleCourse[];
}

export interface CurriculumRuleCombinedMinimum {
  id: string;
  name: string;
  creditsMin: number;
  officialNotes: string | null;
  groupIds: string[];
}

export interface StudyTerm {
  yearOfStudy: number;
  number: TermNumber;
}

export interface RegistrationCreditMinimum {
  credits: number;
  from: Term;
}

export interface CourseRegistrationRule {
  earliest: StudyTerm | null;
  creditMinimum: RegistrationCreditMinimum | null;
  isInternship: boolean;
  directlyAfter: string | null;
}

export interface CourseRules {
  prerequisites: Map<string, string[]>;
  offeringTerms: Map<string, Term['number'][]>;
  registrationRules: Map<string, CourseRegistrationRule>;
}

export interface CurriculumRules extends CourseRules {
  programCode: string;
  trainingType: TrainingType | null;
  cohortYear: number;
  curriculumCode: string;
  totalCreditsMin: number | null;
  groups: CurriculumRuleGroup[];
  combinedMinimums: CurriculumRuleCombinedMinimum[];
}
