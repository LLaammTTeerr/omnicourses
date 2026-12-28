import type { CourseRegistrationRule } from './curriculum-rules.js';

export const registrationRuleRow = (curriculumId: string, courseCode: string, rule: CourseRegistrationRule) => ({
  curriculum_id: curriculumId,
  course_code: courseCode,
  earliest_year_of_study: rule.earliest?.yearOfStudy ?? null,
  earliest_term_number: rule.earliest?.number ?? null,
  accumulated_credits_min: rule.creditMinimum?.credits ?? null,
  credits_min_from_year: rule.creditMinimum?.from.year ?? null,
  credits_min_from_term_number: rule.creditMinimum?.from.number ?? null,
  is_internship: rule.isInternship,
  directly_after_course_code: rule.directlyAfter,
});
