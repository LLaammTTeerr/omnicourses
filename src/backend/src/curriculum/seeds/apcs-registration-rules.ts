import type { RegistrationRuleSeed, StudyTermSeed } from './seed-types.js';

const DECIDED_BY = 'Thắng';
const DECIDED_ON = '2026-12-08';

const TERM_PLAN_SOURCE =
  'Thắng on 8 December 2026 (#449): the term is "term X of year Y" of the cohort’s calendar in the published ' +
  'curriculum (CTDT_APCS_2025.pdf, "Chương trình đào tạo"), not a count of the student’s own terms. ' +
  'The internship CS404 is an elective taken no earlier than year 3 term 3. The thesis CS468 or capstone 1 CS469 ' +
  'is registered during year 4 term 1 and counts in its first work term, so no earlier than year 4 term 2; ' +
  'capstone 2 CS470 follows CS469, its recorded prerequisite.';

const CREDIT_MINIMUM_SOURCE =
  `${TERM_PLAN_SOURCE} From term 1 of 2026–2027, a student registers the graduation project with at least 140 ` +
  'accumulated credits, not counting national defence and security education, physical education and courses ' +
  'that do not count toward accumulated credits: CTDA notice of 19 November 2026, "Thông báo điều kiện đăng ký ' +
  'thực hiện đề tài tốt nghiệp (Khóa luận tốt nghiệp, Thực tập tốt nghiệp, Thực tập dự án tốt nghiệp) từ HK1/2627", ' +
  'https://www.ctda.hcmus.edu.vn/vi/2026/11/thong-bao-v-v-dieu-kien-dang-ky-thuc-hien-de-tai-tot-nghiep-khoa-luan-tot-nghiep-thuc-tap-tot-nghiep-thuc-tap-du-an-tot-nghiep-tu-hk1-2627/. ' +
  'Thắng on 8 December 2026 (#449): the same 140 applies to registering CS470; only finished courses count; ' +
  'for APCS the excluded courses are BAA00021, BAA00022 and BAA00030.';

const CONSECUTIVE_TERMS_SOURCE =
  'Thắng on 8 December 2026 (#449, https://github.com/LLaammTTeerr/omnicourses/issues/449#issuecomment-7506436387): ' +
  'the curriculum file and the academic office’s announcement to APCS students both say the student registers capstone 1 ' +
  'CS469 and capstone 2 CS470 in consecutive terms, so CS470 is in the term right after CS469.';

const INTERNSHIP_EARLIEST: StudyTermSeed = { year_of_study: 3, term_number: 3 };
const GRADUATION_PROJECT_EARLIEST: StudyTermSeed = { year_of_study: 4, term_number: 2 };
const GRADUATION_PROJECT_CREDIT_MINIMUM = { credits: 140, from: { year: 2026, term_number: 1 } } as const;

const decided = { decided_by: DECIDED_BY, date: DECIDED_ON };

export const apcsRegistrationRules: RegistrationRuleSeed[] = [
  { code: 'CS404', earliest: INTERNSHIP_EARLIEST, is_internship: true, ...decided, source: TERM_PLAN_SOURCE },
  { code: 'CS468', earliest: GRADUATION_PROJECT_EARLIEST, accumulated_credits_min: GRADUATION_PROJECT_CREDIT_MINIMUM, ...decided, source: CREDIT_MINIMUM_SOURCE },
  { code: 'CS469', earliest: GRADUATION_PROJECT_EARLIEST, accumulated_credits_min: GRADUATION_PROJECT_CREDIT_MINIMUM, ...decided, source: CREDIT_MINIMUM_SOURCE },
  { code: 'CS470', accumulated_credits_min: GRADUATION_PROJECT_CREDIT_MINIMUM, directly_after: 'CS469', ...decided, source: `${CREDIT_MINIMUM_SOURCE} ${CONSECUTIVE_TERMS_SOURCE}` },
];
