export interface AcademicCalendarDto {
  program: CalendarProgramDto | null;
  events: AcademicCalendarEventDto[];
}

export interface AcademicCalendarEventDto {
  id: string;
  academicYear: number;
  term: 1 | 2 | 3 | null;
  kind: 'term_start' | 'term_end' | 'registration' | 'add_drop' | 'exam_period' | 'holiday' | 'other';
  startsOn: string;
  endsOn: string;
  title: string;
  titleEn: string | null;
  sourceUrl: string | null;
  notes: string | null;
  updatedAt: string;
}

export interface AccessProgramDto {
  id: string;
  code: string;
  nameVi: string;
}

export interface AccessProgramListDto {
  programs: AccessProgramDto[];
}

export interface AccountExportDto {
  exportedAt: string;
  user: Record<string, unknown>;
  tables: Record<string, Record<string, unknown>[]>;
}

export interface AdminCurriculumDto {
  id: string;
  code: string;
  cohortYear: number;
}

export interface AdminProgramDto {
  id: string;
  code: string;
  nameVi: string;
  curricula: AdminCurriculumDto[];
}

export interface AdminProgramListDto {
  programs: AdminProgramDto[];
}

export interface AdvisorAnswerDto {
  outcome: 'answered' | 'partial' | 'replaced' | 'off_topic' | 'needs_consent';
  segments: AdvisorSegmentDto[];
  badge: string;
  reasons: string[];
  promptVersion: string;
}

export interface AdvisorCitationDto {
  id: string;
  label: string;
  document: string;
  pages: number[];
}

export interface AdvisorConsentDto {
  consented: boolean;
  consentedAt: string | null;
}

export interface AdvisorGuideLinkDto {
  id: string;
  version: number;
  outOfDate: boolean;
}

export interface AdvisorMessageDto {
  role: 'user' | 'assistant';
  content: string;
}

export interface AdvisorPlanRefDto {
  number: number;
  planId: string;
}

export interface AdvisorSegmentDto {
  kind: 'engine' | 'passage' | 'guide' | 'explanation' | 'notice';
  text: string;
  citation: AdvisorCitationDto | null;
  guide?: AdvisorGuideLinkDto;
  plans?: AdvisorPlanRefDto[];
}

export interface AffectedCurriculumDto {
  curriculumId: string;
  curriculumCode: string;
  programCode: string;
  cohortYear: number;
}

export interface AiUnavailableDto {
  statusCode: number;
  code: string;
  message: string;
  reason?: 'daily_limit';
}

export interface ApiErrorDto {
  statusCode: number;
  code: string;
  message: string | string[];
}

export interface AskDto {
  language: 'vi' | 'en';
  messages: AdvisorMessageDto[];
}

export interface AuditUnavailableDto {
  statusCode: number;
  code: 'onboarding_required' | 'curriculum_not_found';
  message: string;
}

export interface AuditWarningDto {
  code: 'credits_differ' | 'same_term_attempts' | 'not_in_curriculum';
  courseCode: string;
  message: string;
  transcriptCredits: number[] | null;
  curriculumCredits: number | null;
}

export interface AuthResultDto {
  token: string;
  expiresAt: string;
  user: UserDto;
  accountRestored: boolean;
  onboarding: OnboardingDto;
}

export interface BlockingRuleDto {
  code: 'prerequisite_not_met' | 'prerequisites_not_recorded' | 'not_offered' | 'offering_terms_not_recorded' | 'load_below_minimum' | 'load_above_maximum' | 'caps_not_checked' | 'load_not_checked' | 'placed_twice' | 'already_passed' | 'already_in_progress' | 'not_in_curriculum' | 'credits_not_recorded' | 'requirement_not_covered' | 'past_term_no_attempt' | 'before_earliest_term' | 'not_directly_after' | 'registration_credits_below_minimum';
  courseCode: string | null;
  missingCourseCodes: string[];
  offeredTermNumbers: number[];
  limit: number | null;
  requiredTerm: TermDto | null;
  afterCourseCode: string | null;
  citation: string;
}

export interface CalendarProgramDto {
  id: string;
  code: string;
  nameVi: string;
  nameEn: string | null;
}

export interface CapViolationDto {
  rule: 'below_minimum' | 'above_maximum';
  credits: number;
  limit: number;
  citation: string;
  petition: string;
}

export interface CatalogImportPreviewDto {
  errors: ImportRowErrorDto[];
  summary: ImportSummaryDto;
  reviewVersion: string | null;
  fileType: 'catalog_courses';
  rows: CatalogImportRowDto[];
  affectedCurricula: AffectedCurriculumDto[];
}

export interface CatalogImportRowDto {
  code: string;
  nameVi: string;
  nameEn: string | null;
  credits: number;
  theoryPeriods: number | null;
  labPeriods: number | null;
  exercisePeriods: number | null;
  projectPeriods: number | null;
  record: number;
  action: 'insert' | 'update' | 'no_op';
  changedFields: ('nameVi' | 'nameEn' | 'credits' | 'theoryPeriods' | 'labPeriods' | 'exercisePeriods' | 'projectPeriods')[];
  current: CourseDto | null;
  affectedCurricula: AffectedCurriculumDto[];
}

export interface CohortDetailsDto {
  id: string;
  programId: string;
  cohortYear: number;
  code: string;
  nameVi: string;
  nameEn: string | null;
  language: string | null;
  totalCreditsMin: number | null;
  offered: boolean;
  updatedAt: string;
}

export interface CohortListDto {
  cohorts: CohortDetailsDto[];
}

export interface CombinedMinimumCoverageDto {
  id: string;
  name: string;
  creditsMin: number;
  officialNotes: string | null;
  groupIds: string[];
  credits: number;
  inProgressCredits: number;
  remainingCredits: number;
  met: boolean;
}

export interface CourseCoverageDto {
  code: string;
  nameVi: string;
  nameEn: string | null;
  credits: number;
  countsTowardTotal: boolean;
  countsTowardGpa: boolean;
  status: 'passed' | 'in_progress' | 'failed' | 'not_taken' | 'counted_in_other_group';
  result: 'graded' | 'in_progress' | 'exempt' | 'pass' | 'fail' | null;
  grade: number | null;
  countedInGroupId: string | null;
}

export interface CourseDetailDto {
  code: string;
  nameVi: string;
  nameEn: string | null;
  credits: number;
  theoryPeriods: number | null;
  labPeriods: number | null;
  exercisePeriods: number | null;
  projectPeriods: number | null;
  memberships: CourseMembershipDto[];
}

export interface CourseDto {
  code: string;
  nameVi: string;
  nameEn: string | null;
  credits: number;
  theoryPeriods: number | null;
  labPeriods: number | null;
  exercisePeriods: number | null;
  projectPeriods: number | null;
}

export interface CourseMembershipDto {
  programCode: string;
  cohortYear: number;
  curriculumCode: string;
  requirementGroupId: string;
  requirementGroupName: string;
  requirementGroupNameEn: string | null;
  kind: 'compulsory' | 'elective';
}

export interface CourseRegistrationRuleDto {
  courseCode: string;
  registrationRule: RegistrationRuleDto | null;
}

export interface CourseRegistrationStatusDto {
  courseCode: string;
  isInternship: boolean;
  earliestTerm: TermDto | null;
  directlyAfterCourseCode: string | null;
  creditMinimum: number | null;
  creditMinimumFrom: TermDto | null;
  credits: number | null;
  creditStatus: 'met' | 'not_met' | null;
  citation: string;
}

export interface CourseStandingDto {
  code: string;
  transcriptStatus: 'passed' | 'in_progress' | 'failed' | null;
  readiness: 'available' | 'locked' | null;
  missingPrerequisites: string[];
}

export interface CreateCalendarEventDto {
  academicYear: number;
  term?: 1 | 2 | 3 | null;
  kind: 'term_start' | 'term_end' | 'registration' | 'add_drop' | 'exam_period' | 'holiday' | 'other';
  startsOn: string;
  endsOn?: string;
  title: string;
  titleEn?: string | null;
  sourceUrl?: string | null;
  notes?: string | null;
}

export interface CreateCohortDto {
  cohortYear: number;
  code: string;
  nameVi: string;
  nameEn?: string | null;
  language?: string | null;
  totalCreditsMin?: number | null;
  offered?: boolean;
}

export interface CreateCourseDto {
  code: string;
  nameVi: string;
  nameEn?: string | null;
  credits: number;
  theoryPeriods?: number | null;
  labPeriods?: number | null;
  exercisePeriods?: number | null;
  projectPeriods?: number | null;
}

export interface CreatePlanDto {
  name: string;
  programCode: string;
  cohortYear: number;
  terms?: PlanTermDto[];
}

export interface CreateProgramDto {
  code: string;
  nameVi: string;
  nameEn?: string | null;
  faculty?: string | null;
  trainingType?: 'advanced' | 'joint' | 'high_quality' | 'standard' | null;
}

export interface CreateRequirementGroupDto {
  name: string;
  kind: 'compulsory' | 'elective';
  officialNotes?: string | null;
  creditsTotal?: number | null;
  creditsTotalMin?: number | null;
}

export interface CreditCapsDto {
  min: number | null;
  max: number;
}

export interface CreditSummaryDto {
  accumulated: number;
  towardTotal: number;
  inProgressTowardTotal: number;
  totalRequired: number | null;
  remaining: number | null;
  yearLevel: 1 | 2 | 3 | 4;
}

export interface CurriculumCourseDto {
  code: string;
  nameVi: string;
  nameEn: string | null;
  credits: number;
  theoryPeriods: number | null;
  labPeriods: number | null;
  exercisePeriods: number | null;
  projectPeriods: number | null;
  prerequisites: string[] | null;
  offeringTerms: number[] | null;
  registrationRule: RegistrationRuleDto | null;
}

export interface CurriculumDto {
  id: string;
  code: string;
  program: ProgramSummaryDto;
  cohortYear: number;
  nameVi: string;
  nameEn: string | null;
  language: string | null;
  totalCreditsMin: number | null;
  requirementGroups: RequirementGroupDto[];
}

export interface CurriculumStandingDto {
  courses: CourseStandingDto[];
}

export interface DegreeAuditDto {
  programCode: string;
  trainingType: 'advanced' | 'joint' | 'high_quality' | 'standard' | null;
  cohortYear: number;
  curriculumCode: string;
  asOfTerm: TermDto | null;
  credits: CreditSummaryDto;
  gpa: GpaSummaryDto;
  terms: TermSummaryDto[];
  groups: GroupCoverageDto[];
  combinedMinimums: CombinedMinimumCoverageDto[];
  unmatchedCourses: UnmatchedCourseDto[];
  graduation: GraduationStatusDto;
  warnings: AuditWarningDto[];
  registration: CourseRegistrationStatusDto[];
}

export interface DeleteAccountDto {
  password: string;
}

export interface DeletionScheduledDto {
  purgeAfter: string;
}

export interface DuplicatePlanDto {
  name?: string;
}

export interface ExpectedPrerequisitesDto {
  expected?: string[] | null;
}

export interface ExpectedRegistrationRuleDto {
  expected?: RegistrationRuleDto | null;
}

export interface ExpectedTermsDto {
  expected?: number[] | null;
}

export interface FieldErrorDto {
  field: string;
  rule: string;
  each: boolean;
  values: FieldErrorValuesDto;
  message: string;
}

export interface FieldErrorValuesDto {
  min?: number;
  max?: number;
  allowed?: (string | number)[];
  value?: string;
  against?: string;
  codes?: string[];
  academicYear?: number;
  record?: number;
  count?: number;
  expected?: number;
}

export interface GeneratePlanDto {
  targetGraduationTerm: TermDto | null;
  creditsPerTerm: number | null;
  internshipTerm?: TermDto | 'none' | null;
  coursesToTake: string[];
  coursesToAvoid: string[];
}

export interface GeneratedPlacementDto {
  kind: 'course' | 'slot';
  courseCode?: string | null;
  requirementGroupId?: string | null;
  credits?: number | null;
  reason: PlacementReasonDto;
}

export interface GeneratedPlanDto {
  programCode: string;
  cohortYear: number;
  terms: GeneratedPlanTermDto[];
  emptyTerms: TermDto[];
  check: GeneratedPlanIssuesDto;
  leftOut: LeftOutDto[];
  estimatedGraduationTerm: TermDto | null;
  goalNotMet: GoalNotMetDto[];
}

export interface GeneratedPlanIssuesDto {
  trainingType: 'advanced' | 'joint' | 'high_quality' | 'standard' | null;
  terms: PlanTermLoadDto[];
  issues: PlanIssueDto[];
  coverage: PlanCoverageDto;
}

export interface GeneratedPlanTermDto {
  term: TermDto;
  placements: GeneratedPlacementDto[];
}

export interface GlobalGrantDto {
  permission: 'catalog_maintainer' | 'access_manager';
  grantedAt: string;
  grantedBy: string | null;
}

export interface GoalNotMetDto {
  code: 'credits_per_term_above_cap' | 'credits_per_term_below_minimum' | 'credits_per_term_underloads_term' | 'target_not_reachable' | 'graduation_not_reached';
  term: TermDto | null;
  limit: number | null;
  citation: string | null;
  courseCodes: string[];
  suggestedCreditsPerTerm: number | null;
  blockingRules: BlockingRuleDto[];
  internshipTerm: TermDto | null;
}

export interface GpaSummaryDto {
  average: number | null;
  accumulatedAverage: number | null;
  accumulatedAverageFourPoint: number | null;
  classification: 'excellent' | 'very_good' | 'good' | 'fairly_good' | 'average' | 'weak' | 'poor' | null;
  gradedCredits: number;
}

export interface GraduationConditionDto {
  id: string;
  kind: 'requirement_group' | 'combined_minimum' | 'total_credits' | 'no_prosecution_or_suspension' | 'defence_education_certificate' | 'foreign_language_standard' | 'it_standard' | 'study_time_limit';
  subjectId: string | null;
  description: string;
  citation: string;
  status: 'met' | 'not_met' | 'not_checked';
}

export interface GraduationStatusDto {
  status: 'done' | 'not_yet';
  met: GraduationConditionDto[];
  unmet: GraduationConditionDto[];
  notChecked: GraduationConditionDto[];
}

export interface GroupCoverageDto {
  id: string;
  name: string;
  nameEn: string | null;
  kind: 'compulsory' | 'elective';
  requiredCredits: number | null;
  passedCredits: number;
  inProgressCredits: number;
  overflowInCredits: number;
  overflowOutCredits: number;
  overflowToGroupId: string | null;
  remainingCredits: number | null;
  met: boolean;
  options: GroupOptionCoverageDto[];
  courses: CourseCoverageDto[];
}

export interface GroupLinkImportPreviewDto {
  errors: ImportRowErrorDto[];
  summary: ImportSummaryDto;
  reviewVersion: string | null;
  fileType: 'group_links';
  programId: string;
  curriculumId: string;
  rows: GroupLinkImportRowDto[];
}

export interface GroupLinkImportRowDto {
  record: number;
  action: 'insert' | 'no_op';
  requirementGroupName: string;
  requirementGroupId: string;
  courseCode: string;
}

export interface GroupOptionCoverageDto {
  courseCodes: string[];
  passed: boolean;
  started: boolean;
}

export interface GroupOptionsDto {
  requirementGroupId: string;
  options: string[][];
}

export interface GuideBoardPortalDto {
  name: string;
  url: string;
  account: string;
  purpose: string;
}

export interface GuideCitationDto {
  document: string;
  clause: string;
  url: string;
}

export interface GuideDto {
  id: string;
  group: 'accounts-and-portals' | 'registration' | 'timetable-and-exams' | 'tuition-and-fees' | 'records-and-certificates' | 'scholarships' | 'internship-and-thesis' | 'graduation';
  texts: GuideTextsDto;
}

export interface GuideItemDto {
  text: string;
  link?: GuideLinkDto;
}

export interface GuideLinkDto {
  label: string;
  url: string;
}

export interface GuideListDto {
  guides: GuideListItemDto[];
}

export interface GuideListItemDto {
  id: string;
  group: 'accounts-and-portals' | 'registration' | 'timetable-and-exams' | 'tuition-and-fees' | 'records-and-certificates' | 'scholarships' | 'internship-and-thesis' | 'graduation';
  texts: GuideListTextsDto;
}

export interface GuideListTextDto {
  title: string;
  keywords: string[];
  searchText?: string[];
  portal: GuidePortalDto;
  version: number;
  lastCheckedOn: string;
  outOfDate: boolean;
}

export interface GuideListTextsDto {
  vi?: GuideListTextDto;
  en?: GuideListTextDto;
}

export interface GuideNoteDto {
  text: string;
  source: GuideNoteSourceDto;
}

export interface GuideNoteSourceDto {
  kind: 'regulation' | 'team';
  document?: string;
  clause?: string;
  url?: string;
}

export interface GuidePortalDto {
  name: string;
  url: string;
  account: string;
}

export interface GuideTextDto {
  title: string;
  keywords: string[];
  searchText?: string[];
  portal: GuidePortalDto;
  version: number;
  lastCheckedOn: string;
  outOfDate: boolean;
  changeNote: string;
  lastCheckedBy: string;
  summary: string;
  when: GuideWhenDto;
  appliesTo: string;
  prepare: GuideItemDto[];
  steps: GuideItemDto[];
  notes: GuideNoteDto[];
  citations: GuideCitationDto[];
  ifPortalDown: string | null;
  related: GuideLinkDto[];
  portals: GuideBoardPortalDto[];
}

export interface GuideTextsDto {
  vi?: GuideTextDto;
  en?: GuideTextDto;
}

export interface GuideWhenDto {
  text: string;
  announcement?: GuideLinkDto;
}

export interface HealthDto {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
}

export interface ImpactConfirmationDto {
  statusCode: number;
  code: string;
  message: string | string[];
  affectedCurricula: AffectedCurriculumDto[];
  reviewVersion: string;
}

export interface ImportConfirmRequestDto {
  csv: string;
  reviewVersion: string;
}

export interface ImportPreviewRequestDto {
  csv: string;
}

export interface ImportRejectedDto {
  statusCode: number;
  code: string;
  message: string | string[];
  fieldErrors?: FieldErrorDto[];
  errors?: ImportRowErrorDto[];
}

export interface ImportResultDto {
  fileType: 'catalog_courses' | 'group_links';
  summary: ImportSummaryDto;
}

export interface ImportRowErrorDto {
  record: number;
  field: string | null;
  rule: string;
  values: FieldErrorValuesDto;
  message: string;
}

export interface ImportSummaryDto {
  inserts: number;
  updates: number;
  noOps: number;
}

export interface LeftOutDto {
  reason: LeftOutReasonDto;
  courseCode: string | null;
  requirementGroupId: string | null;
}

export interface LeftOutReasonDto {
  courseCode: string | null;
  term: TermDto | null;
  requirementGroupId: string | null;
  code: 'internship_before_earliest_term' | 'internship_term_not_allowed' | 'internship_not_recorded' | 'in_progress_in_earlier_term' | 'not_in_curriculum' | 'already_passed' | 'already_in_progress' | 'no_term_found';
}

export interface NotSharedDto {
  statusCode: number;
  code: string;
  message: string;
}

export interface NotificationDto {
  id: string;
  kind: 'registration_soon' | 'registration_open' | 'term_start' | 'transcript_changed';
  createdAt: string;
  readAt: string | null;
  event: NotificationEventDto | null;
  links: ('calendar' | 'planner' | 'audit')[];
}

export interface NotificationEventDto {
  id: string;
  programCode: string;
  academicYear: number;
  term: 1 | 2 | 3 | null;
  startsOn: string;
  endsOn: string;
  title: string;
  titleEn: string | null;
}

export interface NotificationListDto {
  notifications: NotificationDto[];
  nextBefore: string | null;
}

export interface NotificationNotFoundDto {
  statusCode: number;
  code: string;
  message: string;
}

export interface OfferingTermsDto {
  courseCode: string;
  terms: number[] | null;
}

export interface OnboardingDto {
  program: string | null;
  cohort: number | null;
  targetGraduationTerm: TermDto | null;
  creditsPerTerm: number | null;
  internshipTerm: TermDto | 'none' | null;
  finished: boolean;
}

export interface PermissionRequiredDto {
  statusCode: number;
  code: string;
  message: string | string[];
  permission: 'program_admin' | 'catalog_maintainer' | 'access_manager';
}

export interface PlacementReasonDto {
  courseCode: string | null;
  term: TermDto | null;
  requirementGroupId: string | null;
  code: 'in_progress' | 'compulsory' | 'internship' | 'chosen_elective' | 'group_elective' | 'avoided_but_needed' | 'group_slot' | 'prerequisite';
}

export interface PlanBoardDto {
  terms: PlanTermDto[];
}

export interface PlanCombinedMinimumCoverageDto {
  id: string;
  name: string;
  creditsMin: number;
  credits: number;
  remainingCredits: number;
  met: boolean;
}

export interface PlanCoverageDto {
  groups: PlanGroupCoverageDto[];
  combinedMinimums: PlanCombinedMinimumCoverageDto[];
  totalRequired: number | null;
  totalCredits: number;
  totalRemaining: number | null;
  graduation: 'done' | 'not_yet';
}

export interface PlanCurriculumDto {
  id: string;
  code: string;
  programCode: string;
  cohortYear: number;
}

export interface PlanDropPreviewDto {
  terms: PlanTermDto[];
  placement: PlanPlacementDto;
  targets: TermDto[];
}

export interface PlanDropReportDto {
  term: TermDto;
  issues: PlanIssuesDto;
}

export interface PlanDropReportsDto {
  reports: PlanDropReportDto[];
}

export interface PlanDto {
  id: string;
  name: string;
  curriculum: PlanCurriculumDto;
  createdAt: string;
  updatedAt: string;
  terms: PlanTermDto[];
}

export interface PlanGeneratorUnavailableDto {
  statusCode: number;
  code: 'onboarding_required' | 'curriculum_not_found' | 'program_not_supported';
  message: string;
}

export interface PlanGroupCoverageDto {
  id: string;
  name: string;
  nameEn: string | null;
  kind: 'compulsory' | 'elective';
  requiredCredits: number | null;
  credits: number;
  remainingCredits: number | null;
  missingOptions?: string[][];
  met: boolean;
}

export interface PlanIssueDto {
  code: 'prerequisite_not_met' | 'prerequisites_not_recorded' | 'not_offered' | 'offering_terms_not_recorded' | 'load_below_minimum' | 'load_above_maximum' | 'caps_not_checked' | 'load_not_checked' | 'placed_twice' | 'already_passed' | 'already_in_progress' | 'not_in_curriculum' | 'credits_not_recorded' | 'requirement_not_covered' | 'past_term_no_attempt' | 'before_earliest_term' | 'not_directly_after' | 'registration_credits_below_minimum';
  kind: 'violation' | 'flag' | 'unknown';
  term: TermDto | null;
  position: number | null;
  courseCode: string | null;
  requirementGroupId: string | null;
  combinedMinimumId: string | null;
  missingCourseCodes: string[];
  missingOptions?: string[][];
  offeredTermNumbers: number[];
  credits: number | null;
  limit: number | null;
  requiredTerm: TermDto | null;
  afterCourseCode: string | null;
  citation: string;
  message: string;
}

export interface PlanIssuesDto {
  planId: string;
  trainingType: 'advanced' | 'joint' | 'high_quality' | 'standard' | null;
  terms: PlanTermLoadDto[];
  issues: PlanIssueDto[];
  coverage: PlanCoverageDto;
}

export interface PlanListDto {
  plans: PlanListItemDto[];
}

export interface PlanListItemDto {
  id: string;
  name: string;
  curriculum: PlanCurriculumDto;
  createdAt: string;
  updatedAt: string;
  preview: PlanPreviewDto;
}

export interface PlanPlacementDto {
  kind: 'course' | 'slot';
  courseCode?: string | null;
  requirementGroupId?: string | null;
  credits?: number | null;
}

export interface PlanPreviewDto {
  termCount: number;
  courseCount: number;
  slotCount: number;
  firstTerm: TermDto | null;
  lastTerm: TermDto | null;
}

export interface PlanShareDto {
  token: string;
  showName: boolean;
  showTranscriptChecks: boolean;
  createdAt: string;
}

export interface PlanShareStateDto {
  share: PlanShareDto | null;
}

export interface PlanTermDto {
  term: TermDto;
  placements: PlanPlacementDto[];
}

export interface PlanTermLoadDto {
  term: TermDto;
  kind: 'main' | 'summer' | null;
  credits: number;
  caps: CreditCapsDto | null;
}

export interface PrerequisiteCycleDto {
  statusCode: number;
  code: 'prerequisite_cycle';
  message: string | string[];
  fieldErrors?: FieldErrorDto[];
  cycle: string[];
}

export interface PrerequisitesDto {
  courseCode: string;
  prerequisites: string[] | null;
}

export interface ProgramDetailsDto {
  id: string;
  code: string;
  nameVi: string;
  nameEn: string | null;
  faculty: string | null;
  trainingType: 'advanced' | 'joint' | 'high_quality' | 'standard' | null;
  updatedAt: string;
}

export interface ProgramDto {
  code: string;
  nameVi: string;
  nameEn: string | null;
  faculty: string | null;
  trainingType: 'advanced' | 'joint' | 'high_quality' | 'standard' | null;
  cohortYears: number[];
  offeredCohortYears: number[];
}

export interface ProgramGrantDto {
  programId: string;
  programCode: string;
  grantedAt: string;
  grantedBy: string | null;
}

export interface ProgramListDto {
  programs: ProgramDto[];
}

export interface ProgramSummaryDto {
  code: string;
  nameVi: string;
  nameEn: string | null;
  faculty: string | null;
  trainingType: 'advanced' | 'joint' | 'high_quality' | 'standard' | null;
}

export interface ReferencedItemDto {
  statusCode: number;
  code: string;
  message: string | string[];
  references: string[];
}

export interface RegistrationCreditMinimumDto {
  credits: number;
  from: TermDto;
}

export interface RegistrationRuleDto {
  earliest: StudyTermDto | null;
  creditMinimum: RegistrationCreditMinimumDto | null;
  isInternship: boolean;
  directlyAfter: string | null;
}

export interface RenamePlanDto {
  name: string;
}

export interface RequirementGroupAdminDto {
  id: string;
  curriculumId: string;
  name: string;
  kind: 'compulsory' | 'elective';
  officialNotes: string | null;
  creditsTotal: number | null;
  creditsTotalMin: number | null;
  updatedAt: string;
}

export interface RequirementGroupDto {
  id: string;
  name: string;
  nameEn: string | null;
  kind: 'compulsory' | 'elective';
  creditsTotal: number | null;
  creditsTotalMin: number | null;
  officialNotes: string | null;
  officialNotesEn: string | null;
  options: string[][];
  courses: CurriculumCourseDto[];
}

export interface SavePlanBoardDto {
  terms: PlanTermDto[];
  expectedUpdatedAt?: string;
}

export interface SaveTranscriptDto {
  rows: TranscriptRowDto[];
  expectedUpdatedAt?: string | null;
}

export interface SavedPlanDto {
  id: string;
  name: string;
  curriculum: PlanCurriculumDto;
  createdAt: string;
  updatedAt: string;
  terms: PlanTermDto[];
  check: PlanIssuesDto;
}

export interface SessionDto {
  id: string;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  lastUsedAt?: string;
  current: boolean;
}

export interface SetGroupOptionsDto {
  options: string[][];
  expected?: string[][];
}

export interface SetOfferingTermsDto {
  expected?: number[] | null;
  terms: number[];
}

export interface SetPrerequisitesDto {
  expected?: string[] | null;
  prerequisites: string[];
}

export interface SetRegistrationRuleDto {
  earliest: StudyTermDto | null;
  creditMinimum: RegistrationCreditMinimumDto | null;
  isInternship: boolean;
  directlyAfter: string | null;
  expected?: RegistrationRuleDto | null;
}

export interface SharePlanDto {
  showName?: boolean;
  showTranscriptChecks?: boolean;
}

export interface SharedCombinedMinimumCoverageDto {
  name: string;
  creditsMin: number;
  credits: number;
  remainingCredits: number;
  met: boolean;
}

export interface SharedCurriculumDto {
  code: string;
  cohortYear: number;
  nameVi: string;
  nameEn: string | null;
  program: SharedProgramDto;
}

export interface SharedGroupCoverageDto {
  name: string;
  nameEn: string | null;
  kind: 'compulsory' | 'elective';
  requiredCredits: number | null;
  credits: number;
  remainingCredits: number | null;
  missingOptions?: string[][];
  met: boolean;
}

export interface SharedPlacementDto {
  kind: 'course' | 'slot';
  courseCode: string | null;
  nameVi: string | null;
  nameEn: string | null;
  credits: number | null;
  requirementGroupName: string | null;
  requirementGroupNameEn: string | null;
}

export interface SharedPlanCoverageDto {
  groups: SharedGroupCoverageDto[];
  combinedMinimums: SharedCombinedMinimumCoverageDto[];
  totalRequired: number | null;
  totalCredits: number;
  totalRemaining: number | null;
  graduation: 'done' | 'not_yet';
}

export interface SharedPlanDto {
  name: string;
  ownerName: string | null;
  curriculum: SharedCurriculumDto;
  updatedAt: string;
  terms: SharedPlanTermDto[];
  issues: SharedPlanIssueDto[];
  issueCodesNotShown: ('prerequisite_not_met' | 'prerequisites_not_recorded' | 'not_offered' | 'offering_terms_not_recorded' | 'load_below_minimum' | 'load_above_maximum' | 'caps_not_checked' | 'load_not_checked' | 'placed_twice' | 'already_passed' | 'already_in_progress' | 'not_in_curriculum' | 'credits_not_recorded' | 'requirement_not_covered' | 'past_term_no_attempt' | 'before_earliest_term' | 'not_directly_after' | 'registration_credits_below_minimum')[];
  coverage?: SharedPlanCoverageDto;
}

export interface SharedPlanIssueDto {
  code: 'prerequisite_not_met' | 'prerequisites_not_recorded' | 'not_offered' | 'offering_terms_not_recorded' | 'load_below_minimum' | 'load_above_maximum' | 'caps_not_checked' | 'load_not_checked' | 'placed_twice' | 'already_passed' | 'already_in_progress' | 'not_in_curriculum' | 'credits_not_recorded' | 'requirement_not_covered' | 'past_term_no_attempt' | 'before_earliest_term' | 'not_directly_after' | 'registration_credits_below_minimum';
  kind: 'violation' | 'flag' | 'unknown';
  term: TermDto | null;
  position: number | null;
  courseCode: string | null;
  offeredTermNumbers: number[];
  credits: number | null;
  limit: number | null;
  requiredTerm: TermDto | null;
  afterCourseCode: string | null;
  citation: string;
  message: string;
  missingCourseCodes?: string[];
  missingOptions?: string[][];
  requirementGroupName?: string | null;
  requirementGroupNameEn?: string | null;
  combinedMinimumName?: string | null;
}

export interface SharedPlanTermDto {
  term: TermDto;
  kind: 'main' | 'summer' | null;
  credits: number;
  caps: CreditCapsDto | null;
  placements: SharedPlacementDto[];
}

export interface SharedProgramDto {
  code: string;
  nameVi: string;
  nameEn: string | null;
}

export interface SignInDto {
  email: string;
  password: string;
}

export interface SignUpDto {
  email: string;
  password: string;
  displayName: string;
  acceptedTerms: boolean;
}

export interface StudyTermDto {
  yearOfStudy: number;
  number: 1 | 2 | 3;
}

export interface TermAttemptDto {
  code: string;
  name: string;
  credits: number;
  result: 'graded' | 'in_progress' | 'exempt' | 'pass' | 'fail';
  grade: number | null;
  passed: boolean;
  inProgress: boolean;
  requirementGroupId: string | null;
}

export interface TermCombinedMinimumCoverageDto {
  id: string;
  credits: number;
  inProgressCredits: number;
  remainingCredits: number;
}

export interface TermCourseCoverageDto {
  code: string;
  credits: number;
  status: 'passed' | 'in_progress' | 'failed' | 'not_taken' | 'counted_in_other_group';
  grade: number | null;
}

export interface TermDto {
  year: number;
  number: 1 | 2 | 3;
}

export interface TermGroupCoverageDto {
  id: string;
  passedCredits: number;
  inProgressCredits: number;
  overflowInCredits: number;
  remainingCredits: number | null;
  courses: TermCourseCoverageDto[];
}

export interface TermSummaryDto {
  term: TermDto;
  kind: 'main' | 'summer' | null;
  credits: number;
  loadCredits: number;
  passedCredits: number;
  average: number | null;
  accumulatedAverage: number | null;
  cumulativeAccumulatedAverage: number | null;
  cumulativeAccumulatedAverageChange: number | null;
  cumulativeAccumulatedCredits: number;
  cumulativeTowardTotal: number;
  cumulativeYearLevel: 1 | 2 | 3 | 4;
  cumulativeClassification: 'excellent' | 'very_good' | 'good' | 'fairly_good' | 'average' | 'weak' | 'poor' | null;
  cumulativeRemaining: number | null;
  cumulativeGroups: TermGroupCoverageDto[];
  cumulativeCombinedMinimums: TermCombinedMinimumCoverageDto[];
  failedCourseCodes: string[];
  inProgressCourseCodes: string[];
  caps: CreditCapsDto | null;
  capViolations: CapViolationDto[];
  attempts: TermAttemptDto[];
}

export interface TranscriptDto {
  rows: TranscriptRowDto[];
  updatedAt: string | null;
}

export interface TranscriptRowDto {
  courseCode: string;
  courseName: string;
  credits: number;
  result: 'graded' | 'in_progress' | 'exempt' | 'pass' | 'fail';
  grade?: number | null;
  term: TermDto;
}

export interface TranscriptRowsDto {
  rows: TranscriptRowDto[];
}

export interface UnmatchedCourseDto {
  code: string;
  name: string;
  credits: number;
  result: 'graded' | 'in_progress' | 'exempt' | 'pass' | 'fail' | null;
  grade: number | null;
  passed: boolean;
  inProgress: boolean;
}

export interface UnreadCountDto {
  unread: number;
}

export interface UpdateCalendarEventDto {
  academicYear?: number;
  term?: 1 | 2 | 3 | null;
  kind?: 'term_start' | 'term_end' | 'registration' | 'add_drop' | 'exam_period' | 'holiday' | 'other';
  startsOn?: string;
  endsOn?: string;
  title?: string;
  titleEn?: string | null;
  sourceUrl?: string | null;
  notes?: string | null;
}

export interface UpdateCohortDto {
  nameVi?: string;
  nameEn?: string | null;
  language?: string | null;
  totalCreditsMin?: number | null;
  offered?: boolean;
}

export interface UpdateCourseDto {
  nameVi?: string;
  nameEn?: string | null;
  credits?: number;
  theoryPeriods?: number | null;
  labPeriods?: number | null;
  exercisePeriods?: number | null;
  projectPeriods?: number | null;
  confirmImpact?: string;
}

export interface UpdateProfileDto {
  studentId?: string | null;
  className?: string | null;
}

export interface UpdateProgramDto {
  nameVi?: string;
  nameEn?: string | null;
  faculty?: string | null;
}

export interface UpdateRequirementGroupDto {
  name?: string;
  kind?: 'compulsory' | 'elective';
  officialNotes?: string | null;
  creditsTotal?: number | null;
  creditsTotalMin?: number | null;
}

export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  studentId: string | null;
  className: string | null;
  emailVerifiedAt: string | null;
  createdAt: string;
}

export interface UserGrantsDto {
  userId: string;
  programs: ProgramGrantDto[];
  permissions: GlobalGrantDto[];
}

export interface ValidationFailedDto {
  statusCode: number;
  code: string;
  message: string | string[];
  fieldErrors?: FieldErrorDto[];
}
