import { PLAN_ISSUE_TABLE, type PlanIssue, type PlanIssueCode } from './types.js';

type IssueValues = Partial<Omit<PlanIssue, 'code' | 'kind' | 'citation'>> & Pick<PlanIssue, 'message'>;
type UsuallyCitedCode = { [Code in PlanIssueCode]: (typeof PLAN_ISSUE_TABLE)[Code]['usualCitation'] extends string ? Code : never }[PlanIssueCode];

export const issueCiting = (citation: string, code: PlanIssueCode, values: IssueValues): PlanIssue => ({
  term: null,
  position: null,
  courseCode: null,
  requirementGroupId: null,
  combinedMinimumId: null,
  missingCourseCodes: [],
  offeredTermNumbers: [],
  credits: null,
  limit: null,
  requiredTerm: null,
  afterCourseCode: null,
  code,
  kind: PLAN_ISSUE_TABLE[code].kind,
  citation,
  ...values,
});

export const issue = (code: UsuallyCitedCode, values: IssueValues): PlanIssue => issueCiting(PLAN_ISSUE_TABLE[code].usualCitation, code, values);
