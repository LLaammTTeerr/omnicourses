import { AUDIT_UNAVAILABLE_CODES } from '../rules/types.js';
import type { AdvisorLanguage } from './advisor-prompt.js';
import type { Term } from '../terms/term.js';

export interface AdvisorRecord {
  program: string | null;
  cohort: number | null;
  courses: { code: string; credits: number; result: string; grade: number | null; term: Term }[];
}

export abstract class RecordSource {
  abstract recordFor(userId: string): Promise<AdvisorRecord>;
}

export const ENGINE_GAPS = [...AUDIT_UNAVAILABLE_CODES, 'check_failed'] as const;
export type EngineGap = (typeof ENGINE_GAPS)[number];

export type EngineResult<T> = { engine: 'available'; result: T } | { engine: 'unavailable'; reason: EngineGap };

export abstract class AuditSource {
  abstract auditFor(userId: string): Promise<EngineResult<unknown>>;
}

export abstract class PlanIssuesSource {
  abstract issuesFor(userId: string): Promise<EngineResult<unknown>>;
}

export interface PublishedGuideText {
  title: string;
  keywords: string[];
  version: number;
  outOfDate: boolean;
}

export interface PublishedGuide {
  id: string;
  texts: Partial<Record<AdvisorLanguage, PublishedGuideText>>;
}

export abstract class GuideSource {
  abstract published(): Promise<PublishedGuide[]>;
}

export abstract class CourseSource {
  abstract find(code: string): Promise<unknown | null>;
  abstract inCatalogue(codes: readonly string[]): Promise<ReadonlySet<string>>;
}
