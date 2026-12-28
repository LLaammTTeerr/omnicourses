import type { Lang } from '../locale.js';
import { GOAL_MESSAGES } from '../onboarding/messages.js';
import type { GeneratorUnavailableCode, GoalNotMetCode, LeftOutReasonCode, PlacementReasonCode } from './api.js';

interface ReasonWords {
  group: string;
  course: string | null;
  term: string | null;
  credits: number | null;
}

interface GoalWords {
  requested: number | null;
  term: string | null;
  limit: number | null;
  load: number | null;
  courses: string[];
}

export interface GeneratorMessages {
  heading: string;
  loadFailed: string;
  retry: string;
  plan: string;
  planning: string;
  cancel: string;
  changeGoal: string;
  graduation: (term: string) => string;
  noGraduation: string;
  afterTarget: (terms: number) => string;
  goals: string;
  noPlacements: string;
  emptyTerms: (terms: string[]) => string;
  leftOutHeading: string;
  checkHeading: string;
  finishOnboarding: string;
  noTranscript: string;
  enterTranscript: string;
  failed: string;
  invalid: string;
  targetCleared: (term: string) => string;
  invalidTerm: Record<'graduation' | 'internship', string>;
  creditsProblems: (typeof GOAL_MESSAGES)[Lang]['creditsProblems'];
  termWindow: string;
  overlappingCourses: string;
  unknownCourse: string;
  unavailable: Record<GeneratorUnavailableCode, string>;
  saveTitle: string;
  save: string;
  openSaved: string;
  name: (date: string) => string;
  saveFailed: string;
  saveAsNew: string;
  replace: string;
  fill: string;
  replaceTitle: (name: string) => string;
  replaceBody: (courses: number) => string;
  replaceConfirm: string;
  keepPlan: string;
  targetChanged: string;
  allPlans: string;
  planLimit: string;
  termsLeft: (terms: number) => string;
  creditsPerTerm: (least: number, most: number) => string;
  placementReason: Record<PlacementReasonCode, (words: ReasonWords) => string>;
  leftOut: Record<LeftOutReasonCode, (words: ReasonWords) => string>;
  goalNotMet: Record<GoalNotMetCode, (words: GoalWords) => string>;
}

export const GENERATOR_MESSAGES: Record<Lang, GeneratorMessages> = {
  vi: {
    heading: 'Tạo lộ trình tự động',
    loadFailed: 'Chưa tải được mục tiêu đã lưu.',
    retry: 'Thử lại',
    plan: 'Tạo lộ trình',
    planning: 'Đang tạo lộ trình…',
    cancel: 'Hủy',
    changeGoal: 'Đổi mục tiêu',
    graduation: (term) => `Tốt nghiệp ${term}`,
    noGraduation: 'Chưa đủ để tốt nghiệp',
    afterTarget: (terms) => `muộn hơn mục tiêu ${terms} học kỳ`,
    goals: 'Mục tiêu chưa đạt',
    noPlacements: 'Không có môn nào để xếp.',
    emptyTerms: (terms) => `Học kỳ trống: ${terms.join(', ')}`,
    leftOutHeading: 'Môn chưa xếp',
    checkHeading: 'Kiểm tra',
    finishOnboarding: 'Hoàn tất thiết lập',
    noTranscript: 'Chưa có bảng điểm, nên lộ trình tính như chưa đạt môn nào.',
    enterTranscript: 'Nhập bảng điểm',
    failed: 'Chưa tạo được lộ trình.',
    invalid: 'Kiểm tra lại mục tiêu.',
    targetCleared: (term) => `Mục tiêu đã lưu (${term}) không còn chọn được. Để trống thì lộ trình sẽ tốt nghiệp sớm nhất có thể.`,
    invalidTerm: { graduation: 'Chọn học kỳ tốt nghiệp hợp lệ hoặc để trống.', internship: 'Chọn học kỳ thực tập hợp lệ, chọn không thực tập hoặc để trống.' },
    creditsProblems: GOAL_MESSAGES.vi.creditsProblems,
    termWindow: 'Chọn học kỳ từ học kỳ hiện tại trở đi trong danh sách.',
    overlappingCourses: 'Một môn không thể có trong cả danh sách muốn học và muốn tránh.',
    unknownCourse: 'Danh sách môn vừa thay đổi. Tải lại trang rồi thử lại.',
    unavailable: {
      onboarding_required: 'Hoàn tất thiết lập chương trình và khóa tuyển trước khi tạo lộ trình.',
      curriculum_not_found: 'Chưa có dữ liệu chương trình đào tạo cho khóa của bạn.',
      program_not_supported: 'Hiện chỉ hỗ trợ tạo lộ trình cho sinh viên APCS.',
    },
    saveTitle: 'Đặt tên lộ trình',
    save: 'Lưu lộ trình',
    openSaved: 'Mở lộ trình đã lưu',
    name: (date) => `Lộ trình dự kiến ${date}`,
    saveFailed: 'Chưa lưu được. Thử lại.',
    saveAsNew: 'Lưu thành lộ trình mới',
    replace: 'Thay lộ trình cũ',
    fill: 'Xếp vào lộ trình',
    replaceTitle: (name) => `Thay các môn trong ${name}?`,
    replaceBody: (courses) => `${courses} môn đang xếp sẽ được thay bằng lộ trình vừa tạo. Không khôi phục được.`,
    replaceConfirm: 'Thay các môn',
    keepPlan: 'Giữ lộ trình cũ',
    targetChanged: 'Lộ trình vừa được sửa ở nơi khác. Xem lại rồi thử lần nữa.',
    allPlans: 'Mọi lộ trình',
    planLimit: 'Đã đủ số lộ trình tối đa. Xóa một lộ trình rồi lưu lại.',
    termsLeft: (terms) => `${terms} học kỳ`,
    creditsPerTerm: (least, most) => `${least === most ? most : `${least} đến ${most}`} tín chỉ mỗi học kỳ`,
    placementReason: {
      in_progress: () => 'Bạn đang học môn này. Lộ trình giả định bạn sẽ đạt.',
      compulsory: ({ group }) => `Sinh viên khóa của bạn phải đạt môn này trong nhóm ${group}.`,
      internship: ({ term }) => `Đây là môn thực tập của chương trình, xếp vào ${term} theo học kỳ thực tập bạn chọn.`,
      chosen_elective: ({ group }) => `Bạn muốn học môn này. Môn được tính vào nhóm ${group}.`,
      group_elective: ({ group }) => `Môn này bổ sung tín chỉ cần thiết và được tính vào nhóm ${group}.`,
      avoided_but_needed: ({ group }) => `Bạn muốn tránh môn này, nhưng không có môn thay thế phù hợp để đáp ứng yêu cầu. Môn được tính vào nhóm ${group}.`,
      group_slot: ({ group, credits }) => `Dành ${credits} tín chỉ cho nhóm ${group} vì không còn môn phù hợp.`,
      prerequisite: ({ course }) => `Môn này được xếp trước vì là môn tiên quyết của ${course}.`,
    },
    leftOut: {
      internship_before_earliest_term: ({ course, term }) => `Bạn có thể học môn thực tập ${course} sớm nhất vào ${term}.`,
      internship_term_not_allowed: ({ course, term }) => `Không thể xếp ${course} vào ${term}. Chọn một học kỳ sắp tới có trong lộ trình và có mở môn này.`,
      internship_not_recorded: ({ term }) => `OmniCourse chưa có thông tin về môn thực tập của chương trình bạn học, nên chưa thể xếp môn này vào ${term}.`,
      in_progress_in_earlier_term: ({ course, term }) => `Bảng điểm vẫn ghi ${course} đang học vào ${term}. Lộ trình giả định bạn đã đạt môn này. Cập nhật bảng điểm để kiểm tra đúng.`,
      not_in_curriculum: ({ course }) => `${course} không được tính vào yêu cầu nào của chương trình đào tạo của bạn.`,
      already_passed: ({ course }) => `Bạn đã đạt ${course}.`,
      already_in_progress: ({ course }) => `Bạn đang học ${course}.`,
      no_term_found: ({ course, group }) => course ? `Không xếp được ${course} vào học kỳ nào.` : `Không xếp được ô tín chỉ cho nhóm ${group} vào học kỳ nào.`,
    },
    goalNotMet: {
      credits_per_term_above_cap: ({ requested, limit, term }) => `Mục tiêu ${requested} tín chỉ vượt mức tối đa ${limit} tín chỉ của ${term}. Lộ trình áp dụng mức tối đa này.`,
      credits_per_term_below_minimum: ({ requested, limit, term }) => `Mục tiêu ${requested} tín chỉ thấp hơn mức tối thiểu ${limit} tín chỉ của ${term}. Lộ trình giữ mức bạn chọn.`,
      credits_per_term_underloads_term: ({ requested, limit, load, term }) => `Với mục tiêu ${requested} tín chỉ, ${term} chỉ có ${load} tín chỉ, dưới mức tối thiểu ${limit} tín chỉ.`,
      target_not_reachable: ({ term, limit, courses }) => [
        limit === null ? `Không thể tốt nghiệp vào ${term}.` : `Không thể tốt nghiệp vào ${term} với mức ${limit} tín chỉ mỗi học kỳ.`,
        courses.length ? `Môn xếp sau mục tiêu: ${courses.join(', ')}.` : '',
      ].filter(Boolean).join(' '),
      graduation_not_reached: ({ limit, courses }) => [
        `Lộ trình chưa đáp ứng đủ yêu cầu ngay cả với ${limit} học kỳ.`,
        courses.length ? `Môn chưa xếp: ${courses.join(', ')}.` : '',
      ].filter(Boolean).join(' '),
    },
  },
  en: {
    heading: 'Generate a plan',
    loadFailed: 'Your saved goals did not load.',
    retry: 'Try again',
    plan: 'Generate plan',
    planning: 'Generating your plan…',
    cancel: 'Cancel',
    changeGoal: 'Change goal',
    graduation: (term) => `Graduate in ${term}`,
    noGraduation: 'Not enough to graduate yet',
    afterTarget: (terms) => `${terms} ${terms === 1 ? 'term' : 'terms'} after your goal`,
    goals: 'Goals not met',
    noPlacements: 'There are no courses to place.',
    emptyTerms: (terms) => `Empty ${terms.length === 1 ? 'term' : 'terms'}: ${terms.join(', ')}`,
    leftOutHeading: 'Courses left out',
    checkHeading: 'Plan check',
    finishOnboarding: 'Finish setup',
    noTranscript: 'No transcript yet, so the plan counts no course as passed.',
    enterTranscript: 'Import transcript',
    failed: 'The plan was not generated.',
    invalid: 'Check your goals.',
    targetCleared: (term) => `Your saved goal (${term}) can no longer be chosen. Left blank, the plan aims for the earliest graduation.`,
    invalidTerm: { graduation: 'Choose a valid graduation term or leave it blank.', internship: 'Choose a valid internship term, select no internship, or leave it blank.' },
    creditsProblems: GOAL_MESSAGES.en.creditsProblems,
    termWindow: 'Choose the current term or a later term from the list.',
    overlappingCourses: 'A course cannot be on both your take and avoid lists.',
    unknownCourse: 'The course list has changed. Reload the page and try again.',
    unavailable: {
      onboarding_required: 'Finish setting up your program and cohort before generating a plan.',
      curriculum_not_found: 'Curriculum data is unavailable for your cohort.',
      program_not_supported: 'The plan generator currently supports APCS students only.',
    },
    saveTitle: 'Name your plan',
    save: 'Save plan',
    openSaved: 'Open saved plan',
    name: (date) => `Generated plan ${date}`,
    saveFailed: 'The plan was not saved. Try again.',
    saveAsNew: 'Save as a new plan',
    replace: 'Replace old plan',
    fill: 'Fill my plan',
    replaceTitle: (name) => `Replace the courses in ${name}?`,
    replaceBody: (courses) => `The generated plan takes the place of its ${courses} ${courses === 1 ? 'course' : 'courses'}. This cannot be undone.`,
    replaceConfirm: 'Replace courses',
    keepPlan: 'Keep old plan',
    targetChanged: 'This plan was changed somewhere else. Check it, then try again.',
    allPlans: 'All plans',
    planLimit: 'You have the most plans allowed. Delete one, then save again.',
    termsLeft: (terms) => `${terms} ${terms === 1 ? 'term' : 'terms'}`,
    creditsPerTerm: (least, most) => `${least === most ? most : `${least} to ${most}`} credits per term`,
    placementReason: {
      in_progress: () => 'You are taking this course now. The plan assumes you will pass it.',
      compulsory: ({ group }) => `Students in your cohort must pass this course for ${group}.`,
      internship: ({ term }) => `This is your curriculum’s internship course, placed in ${term}, the internship term you chose.`,
      chosen_elective: ({ group }) => `You asked to take this course. It counts toward ${group}.`,
      group_elective: ({ group }) => `This course adds credits you need and counts toward ${group}.`,
      avoided_but_needed: ({ group }) => `You asked to avoid this course, but no suitable alternative meets the requirement. It counts toward ${group}.`,
      group_slot: ({ group, credits }) => `${credits} credits reserved for ${group} because no suitable course remains.`,
      prerequisite: ({ course }) => `This course comes first because it is a prerequisite for ${course}.`,
    },
    leftOut: {
      internship_before_earliest_term: ({ course, term }) => `The earliest you can take the internship course ${course} is ${term}.`,
      internship_term_not_allowed: ({ course, term }) => `${course} can’t be scheduled for ${term}. Choose a future term in your plan when this course is offered.`,
      internship_not_recorded: ({ term }) => `OmniCourse is missing the internship course details for your program, so it couldn’t schedule an internship for ${term}.`,
      in_progress_in_earlier_term: ({ course, term }) => `Your transcript still shows ${course} in progress in ${term}. The plan assumes you passed it. Update your transcript.`,
      not_in_curriculum: ({ course }) => `${course} does not count toward any requirement in your curriculum.`,
      already_passed: ({ course }) => `You already passed ${course}.`,
      already_in_progress: ({ course }) => `You are already taking ${course}.`,
      no_term_found: ({ course, group }) => course ? `No term could fit ${course}.` : `No term could fit the reserved credits for ${group}.`,
    },
    goalNotMet: {
      credits_per_term_above_cap: ({ requested, limit, term }) => `Your goal of ${requested} credits exceeds the ${limit}-credit cap for ${term}. The plan uses that cap.`,
      credits_per_term_below_minimum: ({ requested, limit, term }) => `Your goal of ${requested} credits is below the ${limit}-credit minimum for ${term}. The plan keeps your requested load.`,
      credits_per_term_underloads_term: ({ requested, limit, load, term }) => `With your goal of ${requested} credits, ${term} holds only ${load} credits, below the ${limit}-credit minimum.`,
      target_not_reachable: ({ term, limit, courses }) => [
        limit === null ? `Graduating by ${term} is out of reach.` : `Graduating by ${term} is out of reach at ${limit} credits per term.`,
        courses.length ? `Courses placed after your target: ${courses.join(', ')}.` : '',
      ].filter(Boolean).join(' '),
      graduation_not_reached: ({ limit, courses }) => [
        `The plan falls short of the graduation requirements even with ${limit} terms.`,
        courses.length ? `Courses left out: ${courses.join(', ')}.` : '',
      ].filter(Boolean).join(' '),
    },
  },
};
