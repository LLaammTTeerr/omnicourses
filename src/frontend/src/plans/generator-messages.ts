import type { Lang } from '../locale.js';
import { GOAL_MESSAGES } from '../onboarding/messages.js';
import type { BlockingRule, GeneratorUnavailableCode, GoalNotMetCode, LeftOutReasonCode, PlacementReasonCode, PlanIssueCode } from './api.js';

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
  graduation: string | null;
  suggested: number | null;
  capped: boolean;
}

const credits = (n: number | null) => `${n} ${n === 1 ? 'credit' : 'credits'}`;

export interface GeneratorMessages {
  menu: string;
  heading: string;
  lead: string;
  loading: string;
  loadFailed: string;
  retry: string;
  plan: string;
  planning: string;
  cancel: string;
  changeGoal: string;
  preview: string;
  graduation: (term: string) => string;
  noGraduation: string;
  afterTarget: (terms: number) => string;
  goals: string;
  planWith: (credits: number) => string;
  terms: string;
  namesFailed: string;
  noPlacements: string;
  emptyTerm: string;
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
  planLimit: string;
  placementReason: Record<PlacementReasonCode, (words: ReasonWords) => string>;
  leftOut: Record<LeftOutReasonCode, (words: ReasonWords) => string>;
  goalNotMet: Record<GoalNotMetCode, (words: GoalWords) => string>;
  blockingRule: Partial<Record<PlanIssueCode, (rule: BlockingRule, target: string) => string>>;
  internshipAfterTarget: (term: string) => string;
}

export const GENERATOR_MESSAGES: Record<Lang, GeneratorMessages> = {
  vi: {
    menu: 'Tạo lộ trình',
    heading: 'Tạo lộ trình học tập',
    lead: 'Chọn mục tiêu để xem lộ trình dự kiến. Bạn có thể chỉnh sửa lộ trình sau khi lưu.',
    loading: 'Đang tải mục tiêu đã lưu…',
    loadFailed: 'Không tải được mục tiêu đã lưu.',
    retry: 'Thử lại',
    plan: 'Tạo lộ trình',
    planning: 'Đang tạo lộ trình…',
    cancel: 'Huỷ',
    changeGoal: 'Đổi mục tiêu',
    preview: 'Lộ trình dự kiến',
    graduation: (term) => `Dự kiến tốt nghiệp vào ${term}`,
    noGraduation: 'Lộ trình này chưa đủ điều kiện tốt nghiệp.',
    afterTarget: (terms) => `Muộn hơn mục tiêu ${terms} học kỳ.`,
    goals: 'Mục tiêu chưa đạt',
    planWith: (n) => `Tạo lại với ${n} tín chỉ`,
    terms: 'Các học kỳ',
    namesFailed: 'Không tải được tên môn học.',
    noPlacements: 'Không có môn học hoặc ô tín chỉ nào được xếp vào lộ trình.',
    emptyTerm: 'Không có môn nào được xếp vào học kỳ này.',
    emptyTerms: (terms) => `Không có môn nào được xếp vào ${terms.join(', ')}.`,
    leftOutHeading: 'Không xếp vào lộ trình',
    checkHeading: 'Kết quả kiểm tra lộ trình',
    finishOnboarding: 'Hoàn tất thiết lập',
    noTranscript: 'Bạn chưa có bảng điểm. Lộ trình giả định bạn chưa đạt môn nào.',
    enterTranscript: 'Nhập bảng điểm',
    failed: 'Không tạo được lộ trình. Bạn có thể thử lại.',
    invalid: 'Hãy kiểm tra lại mục tiêu học tập.',
    targetCleared: (term) => `Mục tiêu tốt nghiệp đã lưu (${term}) nằm ngoài khoảng cho phép. Hãy chọn học kỳ khác hoặc để trống để tốt nghiệp sớm nhất có thể.`,
    invalidTerm: { graduation: 'Chọn học kỳ tốt nghiệp hợp lệ hoặc để trống.', internship: 'Chọn học kỳ thực tập hợp lệ, chọn không thực tập hoặc để trống.' },
    creditsProblems: GOAL_MESSAGES.vi.creditsProblems,
    termWindow: 'Chọn học kỳ từ học kỳ hiện tại trở đi trong danh sách.',
    overlappingCourses: 'Một môn không thể có trong cả danh sách muốn học và muốn tránh.',
    unknownCourse: 'Danh mục môn học có thể đã thay đổi. Hãy tải lại trang và thử lại.',
    unavailable: {
      onboarding_required: 'Hoàn tất thiết lập chương trình và khoá tuyển trước khi tạo lộ trình.',
      curriculum_not_found: 'Chưa có dữ liệu chương trình đào tạo cho khoá của bạn.',
      program_not_supported: 'Hiện chỉ hỗ trợ tạo lộ trình cho sinh viên APCS.',
    },
    saveTitle: 'Đặt tên lộ trình',
    save: 'Lưu lộ trình',
    openSaved: 'Mở lộ trình đã lưu',
    name: (date) => `Lộ trình dự kiến ${date}`,
    saveFailed: 'Không lưu được lộ trình. Hãy thử lại.',
    planLimit: 'Bạn đã lưu số lộ trình tối đa. Hãy xoá một lộ trình để có thể lưu thêm.',
    placementReason: {
      in_progress: () => 'Bạn đang học môn này. Lộ trình giả định bạn sẽ đạt.',
      compulsory: ({ group }) => `Sinh viên khoá của bạn phải đạt môn này trong nhóm ${group}.`,
      internship: ({ term }) => `Đây là môn thực tập của chương trình, xếp vào ${term} theo học kỳ thực tập bạn chọn.`,
      chosen_elective: ({ group }) => `Bạn muốn học môn này. Môn được tính vào nhóm ${group}.`,
      group_elective: ({ group }) => `Môn này bổ sung tín chỉ cần thiết và được tính vào nhóm ${group}.`,
      avoided_but_needed: ({ group }) => `Bạn muốn tránh môn này, nhưng không có môn thay thế phù hợp để đáp ứng yêu cầu. Môn được tính vào nhóm ${group}.`,
      group_slot: ({ group, credits }) => `Dành ${credits} tín chỉ cho nhóm ${group} vì không còn môn phù hợp.`,
      prerequisite: ({ course }) => `Môn này được xếp trước vì là môn tiên quyết của ${course}.`,
    },
    leftOut: {
      internship_before_earliest_term: ({ course, term }) => `Bạn có thể học môn thực tập ${course} sớm nhất vào ${term}.`,
      internship_term_not_allowed: ({ course, term }) => `Không thể xếp ${course} vào ${term}. Hãy chọn một học kỳ sắp tới có trong lộ trình và có mở môn này.`,
      internship_not_recorded: ({ term }) => `OmniCourse chưa có thông tin về môn thực tập của chương trình bạn học, nên chưa thể xếp môn này vào ${term}.`,
      in_progress_in_earlier_term: ({ course, term }) => `Bảng điểm vẫn ghi ${course} đang học vào ${term}. Lộ trình giả định bạn đã đạt môn này. Hãy cập nhật bảng điểm.`,
      not_in_curriculum: ({ course }) => `${course} không được tính vào yêu cầu nào của chương trình đào tạo của bạn.`,
      already_passed: ({ course }) => `Bạn đã đạt ${course}.`,
      already_in_progress: ({ course }) => `Bạn đang học ${course}.`,
      no_term_found: ({ course, group }) => course ? `Không xếp được ${course} vào học kỳ nào.` : `Không xếp được ô tín chỉ cho nhóm ${group} vào học kỳ nào.`,
    },
    goalNotMet: {
      credits_per_term_above_cap: ({ requested, limit, term }) => `Mục tiêu ${requested} tín chỉ vượt mức tối đa ${limit} tín chỉ của ${term}. Lộ trình áp dụng mức tối đa này.`,
      credits_per_term_below_minimum: ({ requested, limit, term }) => `Mục tiêu ${requested} tín chỉ thấp hơn mức tối thiểu ${limit} tín chỉ của ${term}.`,
      credits_per_term_underloads_term: ({ requested, limit, load, term }) => `Với mục tiêu ${requested} tín chỉ, ${term} chỉ có ${load} tín chỉ, dưới mức tối thiểu ${limit} tín chỉ.`,
      target_not_reachable: ({ term, limit, graduation, suggested, capped }) => {
        if (suggested) return `Với ${limit} tín chỉ mỗi học kỳ, lộ trình này ${graduation ? `kết thúc vào ${graduation}` : 'chưa đủ điều kiện tốt nghiệp'}. Với ${suggested} tín chỉ, lộ trình đạt mục tiêu của bạn.`;
        return capped ? 'Ngay cả với mức tín chỉ tối đa mỗi học kỳ, lộ trình này vẫn không kịp mục tiêu của bạn.' : `Theo lộ trình này, bạn không kịp tốt nghiệp vào ${term}.`;
      },
      graduation_not_reached: ({ limit }) => `Lộ trình chưa đáp ứng đủ yêu cầu ngay cả với ${limit} học kỳ.`,
    },
    blockingRule: {
      prerequisite_not_met: ({ courseCode, missingCourseCodes }, target) => `${courseCode} cần học xong ${missingCourseCodes.join(', ')} trước ${target}.`,
      not_directly_after: ({ courseCode, afterCourseCode }) => `Bạn chỉ có thể học ${courseCode} ngay sau học kỳ học ${afterCourseCode}.`,
      registration_credits_below_minimum: ({ courseCode, limit }) => `Bạn cần tích lũy ${limit} tín chỉ trước khi đăng ký ${courseCode}.`,
    },
    internshipAfterTarget: (term) => `Học kỳ thực tập bạn chọn, ${term}, muộn hơn mục tiêu của bạn.`,
  },
  en: {
    menu: 'Generate a plan',
    heading: 'Generate a plan',
    lead: 'Set your goals to preview a plan. You can edit it after saving.',
    loading: 'Loading your saved goals…',
    loadFailed: 'Could not load your saved goals.',
    retry: 'Retry',
    plan: 'Generate plan',
    planning: 'Generating your plan…',
    cancel: 'Cancel',
    changeGoal: 'Change goal',
    preview: 'Generated plan',
    graduation: (term) => `Estimated graduation: ${term}`,
    noGraduation: 'This plan falls short of the graduation requirements.',
    afterTarget: (terms) => `${terms} ${terms === 1 ? 'term' : 'terms'} after your target.`,
    goals: 'Goals not met',
    planWith: (n) => `Plan with ${credits(n)}`,
    terms: 'Terms',
    namesFailed: 'Could not load the course names.',
    noPlacements: 'There are no courses or reserved credits in this plan.',
    emptyTerm: 'Nothing is planned in this term.',
    emptyTerms: (terms) => `Nothing is planned in ${terms.join(', ')}.`,
    leftOutHeading: 'Left out of the plan',
    checkHeading: 'Plan check',
    finishOnboarding: 'Finish setup',
    noTranscript: 'You have no transcript yet. The plan assumes you have passed no courses.',
    enterTranscript: 'Import a transcript',
    failed: 'Could not generate a plan. You can try again.',
    invalid: 'Check your planning goals.',
    targetCleared: (term) => `Your saved graduation target (${term}) is outside the available terms. Choose a different term or leave it blank to plan for the earliest possible graduation.`,
    invalidTerm: { graduation: 'Choose a valid graduation term or leave it blank.', internship: 'Choose a valid internship term, select no internship, or leave it blank.' },
    creditsProblems: GOAL_MESSAGES.en.creditsProblems,
    termWindow: 'Choose the current term or a later term from the list.',
    overlappingCourses: 'A course cannot be on both your take and avoid lists.',
    unknownCourse: 'The course catalog may have changed. Reload the page and try again.',
    unavailable: {
      onboarding_required: 'Finish setting up your program and cohort before generating a plan.',
      curriculum_not_found: 'Curriculum data is unavailable for your cohort.',
      program_not_supported: 'The plan generator currently supports APCS students only.',
    },
    saveTitle: 'Name your plan',
    save: 'Save plan',
    openSaved: 'Open saved plan',
    name: (date) => `Generated plan ${date}`,
    saveFailed: 'Could not save your plan. Please try again.',
    planLimit: 'You have reached the limit for saved plans. Delete an existing plan to save another.',
    placementReason: {
      in_progress: () => 'You are taking this course now. The plan assumes you will pass it.',
      compulsory: ({ group }) => `Students in your cohort must pass this course for ${group}.`,
      internship: ({ term }) => `This is your curriculum’s internship course, placed in ${term}, the internship term you chose.`,
      chosen_elective: ({ group }) => `You asked to take this course. It counts toward ${group}.`,
      group_elective: ({ group }) => `This course adds credits you need and counts toward ${group}.`,
      avoided_but_needed: ({ group }) => `You asked to avoid this course, but no suitable alternative meets the requirement. It counts toward ${group}.`,
      group_slot: ({ group, credits: reserved }) => `${credits(reserved)} reserved for ${group} because no suitable course remains.`,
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
      credits_per_term_above_cap: ({ requested, limit, term }) => `Your goal of ${credits(requested)} exceeds the ${limit}-credit cap for ${term}. The plan uses that cap.`,
      credits_per_term_below_minimum: ({ requested, limit, term }) => `Your goal of ${credits(requested)} is below the ${limit}-credit minimum for ${term}.`,
      credits_per_term_underloads_term: ({ requested, limit, load, term }) => `With your goal of ${credits(requested)}, ${term} holds only ${credits(load)}, below the ${limit}-credit minimum.`,
      target_not_reachable: ({ term, limit, graduation, suggested, capped }) => {
        if (suggested) return `At ${credits(limit)} per term this plan ${graduation ? `ends in ${graduation}` : 'does not reach graduation'}. With ${suggested} it reaches your target.`;
        return capped ? 'Even at the credit cap, this plan misses your target.' : `This plan does not reach graduation by ${term}.`;
      },
      graduation_not_reached: ({ limit }) => `The plan falls short of the graduation requirements even with ${limit} terms.`,
    },
    blockingRule: {
      prerequisite_not_met: ({ courseCode, missingCourseCodes }, target) => `${courseCode} needs ${missingCourseCodes.join(', ')} passed before ${target}.`,
      not_directly_after: ({ courseCode, afterCourseCode }) => `${courseCode} can only be taken in the term right after ${afterCourseCode}.`,
      registration_credits_below_minimum: ({ courseCode, limit }) => `You need to have earned ${limit} credits before you register for ${courseCode}.`,
    },
    internshipAfterTarget: (term) => `The internship term you chose, ${term}, is after your target.`,
  },
};
