import type { Lang } from '../locale.js';
import { termName, type WeekOne } from '../terms.js';
import type { PlanIssue, PlanIssueCode, PlanIssueKind } from './api.js';

export type WordedIssue = Pick<PlanIssue, 'code' | 'term' | 'courseCode' | 'offeredTermNumbers' | 'credits' | 'limit'> &
  Partial<Pick<PlanIssue, 'missingCourseCodes' | 'missingOptions' | 'requirementGroupId' | 'combinedMinimumId' | 'requiredTerm' | 'afterCourseCode'>>;

export interface IssueContext {
  requirementName: (issue: WordedIssue) => string | null;
}

type Worder = (issue: WordedIssue, ctx: IssueContext) => string;

interface PlannerMessages {
  title: string;
  newPlan: string;
  loadFailed: string;
  retry: string;
  empty: string;
  openSettings: string;
  curriculum: (code: string) => string;
  updated: (when: string) => string;
  rename: string;
  copy: string;
  delete: string;
  actionsFor: (name: string) => string;
  copyName: (name: string) => string;
  copied: (name: string) => string;
  renameFailed: (name: string) => string;
  deleted: (name: string) => string;
  created: (name: string) => string;
  actionFailed: string;
  nameLabel: string;
  namePlaceholder: string;
  nameRequired: string;
  createTitle: string;
  createBody: (curriculum: string) => string;
  create: string;
  renameTitle: string;
  save: string;
  cancel: string;
  deleteBody: string;
  keep: string;
  keyboardHint: string;
  notFound: string;
  saved: string;
  saving: string;
  savingWait: string;
  notSaved: string;
  signedOutNotSaved: string;
  saveSessionEnded: string;
  changedElsewhere: string;
  dismiss: string;
  saveFailed: string;
  saveRefused: { lead: string; rest: string };
  checking: string;
  checkFailed: string;
  previousCheck: string;
  previousCheckShown: string;
  courses: string;
  search: string;
  searchPlaceholder: string;
  addTo: string;
  add: (code: string, term: string) => string;
  curriculumFailed: string;
  noCurriculum: string;
  allPlaced: string;
  noMatch: string;
  addGradeImprovement: (course: string, term: string) => string;
  goTo: string;
  sourceTitle: (citation: string) => string;
  unknownsLeft: (n: number) => string;
  showInExplorer: (code: string) => string;
  addTerm: (term: string) => string;
  termsLabel: string;
  credits: (n: number) => string;
  ofCap: (max: number | null) => string;
  atLeast: string;
  termWeekOne: (start: WeekOne) => string;
  caps: (min: number | null, max: number) => string;
  capsUnknown: string;
  slot: (group: string) => string;
  slotGroupUnknown: string;
  moveEarlier: (code: string) => string;
  moveLater: (code: string) => string;
  remove: (code: string) => string;
  tileLabel: (code: string, term: string) => string;
  lifted: (code: string, term: string) => string;
  liftTarget: (code: string, term: string) => string;
  moved: (code: string, term: string) => string;
  added: (code: string, term: string) => string;
  removed: (code: string) => string;
  liftCancelled: (code: string) => string;
  undo: string;
  undone: (what: string) => string;
  nothingToUndo: string;
  whatIf: string;
  checkIssueMove: string;
  moveToTerm: (term: string) => string;
  issueMoveChecking: string;
  issueMoveReady: (term: string) => string;
  issueMoveNone: string;
  issueMoveMissingTerm: (course: string, term: string) => string;
  issueMoveFailed: string;
  issueMoveLimited: (seconds: number) => string;
  whatIfName: (name: string) => string;
  share: string;
  plansLabel: string;
  defaultPlanName: string;
  lock: string;
  unlock: string;
  deletePlan: (name: string) => string;
  deletePlanTitle: string;
  previewSpan: (first: string, last: string) => string;
  previewEmpty: string;
  statusLabel: string;
  allGroups: string;
  groupFilter: string;
  addSlot: (group: string, term: string) => string;
  pastTitle: string;
  pastTerms: (n: number, first: string, last: string) => string;
  accumulated: (n: number) => string;
  inProgress: string;
  locked: string;
  takenBefore: (grade: string) => string;
  dropChecking: string;
  dropFailed: string;
  dropUnknown: (what: string) => string;
  previewOf: (code: string, term: string) => string;
  previewDelta: (delta: number) => string;
  groupsShort: (n: number) => string;
  loadWord: Record<'load_below_minimum' | 'load_above_maximum', string>;
  issueTitle: Record<PlanIssueCode, string>;
  issuesTitle: string;
  kinds: Record<PlanIssueKind, string>;
  kindsPlural: Record<PlanIssueKind, (n: number) => string>;
  unknownWhat: (codes: PlanIssueCode[]) => string;
  coverage: string;
  graduation: Record<'done' | 'not_yet', string>;
  groupCredits: (credits: number, required: number | null) => string;
  met: string;
  nothingToFix: string;
  unknownNote: string;
  retake: string;
  addCourses: string;
  addCoursesTo: (term: string) => string;
  emptyTerm: string;
  removeHere: string;
  current: string;
  summerShort: string;
  closePanel: string;
  earned: (n: number) => string;
  planned: (n: number) => string;
  earnedOrPlanned: (n: number) => string;
  together: string;
  noMinimum: string;
  optionCounts: (options: string[][]) => string;
  coursesTab: string;
  takenCourses: (n: number) => string;
  countTowardGraduation: (n: number) => string;
  seeRule: string;
  missing: (n: number) => string;
  creditsLabel: string;
  minimum: (n: number) => string;
  allPlansLink: string;
  lockedNote: string;
  noProgram: string;
  programFailed: string;
  generate: string;
  generateShort: string;
  courseCount: (n: number) => string;
  termCount: (n: number) => string;
  slotCount: (n: number) => string;
  electives: string;
  issue: Record<PlanIssueCode, Worder>;
}

const list = (codes: readonly (string | number)[]) => codes.join(', ');
const code = (issue: WordedIssue) => issue.courseCode ?? '?';
const joinOptions = (options: string[][], separator: string) => options.map((codes) => codes.join(' + ')).join(separator);
const completeOptionVi = (options: string[][]) => `Hoàn thành một phương án: ${joinOptions(options, ' hoặc ')}`;
const completeOptionEn = (options: string[][]) => `Complete one option: ${joinOptions(options, ' or ')}`;
const optionCountsVi = (options: string[][]) => `Chỉ tính tín chỉ khi đủ một phương án: ${joinOptions(options, ' hoặc ')}`;
const optionCountsEn = (options: string[][]) => `Credits count once one option is complete: ${joinOptions(options, ' or ')}`;
const missing = (issue: WordedIssue) => issue.missingCourseCodes ?? [];
const required = (issue: WordedIssue, lang: Lang) => (issue.requiredTerm ? termName(issue.requiredTerm, lang) : '?');
const after = (issue: WordedIssue) => issue.afterCourseCode ?? '?';
const UNKNOWN_WHAT: Record<Lang, Partial<Record<PlanIssueCode, string>>> = {
  vi: { prerequisites_not_recorded: 'môn tiên quyết', offering_terms_not_recorded: 'học kỳ mở môn', credits_not_recorded: 'số tín chỉ', caps_not_checked: 'giới hạn tín chỉ', load_not_checked: 'số tín chỉ của học kỳ' },
  en: { prerequisites_not_recorded: 'prerequisites', offering_terms_not_recorded: 'terms taught', credits_not_recorded: 'credits', caps_not_checked: 'credit limits', load_not_checked: 'term load' },
};

const EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const PLANNER_MESSAGES: Record<Lang, PlannerMessages> = {
  vi: {
    title: 'Lộ trình',
    newPlan: 'Lộ trình mới',
    loadFailed: 'Chưa tải được lộ trình.',
    retry: 'Thử lại',
    empty: 'Chưa có lộ trình nào',
    openSettings: 'Chọn chương trình',
    curriculum: (c) => `CTĐT ${c}`,
    updated: (when) => `Sửa ${when}`,
    rename: 'Đổi tên',
    copy: 'Tạo bản sao',
    delete: 'Xóa lộ trình',
    actionsFor: (name) => `Thao tác với ${name}`,
    copyName: (name) => `Bản sao của ${name}`,
    copied: (name) => `Đã tạo ${name}.`,
    renameFailed: (name) => `Chưa đổi được tên ${name}.`,
    deleted: (name) => `Đã xóa ${name}.`,
    created: (name) => `Đã tạo ${name}.`,
    actionFailed: 'Chưa thực hiện được. Thử lại.',
    nameLabel: 'Tên lộ trình',
    namePlaceholder: 'Ví dụ: Tốt nghiệp đúng hạn',
    nameRequired: 'Nhập tên, tối đa 100 ký tự.',
    createTitle: 'Tạo lộ trình',
    createBody: (c) => `Theo chương trình ${c}`,
    create: 'Tạo lộ trình trống',
    renameTitle: 'Đổi tên lộ trình',
    save: 'Đổi tên',
    cancel: 'Hủy',
    deleteBody: 'Không khôi phục được sau khi xóa.',
    keep: 'Giữ lộ trình',
    keyboardHint: 'Bàn phím: Space nhấc môn, ← → chọn học kỳ, Enter thả, Esc hủy, Delete bỏ môn, Ctrl+Z hoàn tác',
    notFound: 'Không tìm thấy lộ trình này.',
    saved: 'Đã lưu',
    saving: 'Đang lưu…',
    savingWait: 'Đang lưu, đợi một chút.',
    notSaved: 'Chưa lưu',
    signedOutNotSaved: 'Hết phiên, chưa lưu',
    saveSessionEnded: 'Phiên đăng nhập đã hết, thay đổi vừa rồi chưa được lưu. Đăng nhập lại để tiếp tục.',
    changedElsewhere: 'Lộ trình vừa được sửa ở nơi khác. Đây là bản mới nhất, thay đổi chưa lưu đã bị bỏ.',
    dismiss: 'Đóng',
    saveFailed: 'Chưa lưu được. Lộ trình đã trở về bản lưu gần nhất.',
    saveRefused: { lead: 'Thay đổi này không được chấp nhận', rest: 'Lộ trình đã trở về bản lưu gần nhất.' },
    checking: 'Đang kiểm tra…',
    checkFailed: 'Chưa kiểm tra được lộ trình.',
    previousCheck: 'Kết quả lần kiểm tra trước',
    previousCheckShown: 'Bên dưới là kết quả lần trước.',
    courses: 'Môn chưa xếp',
    search: 'Tìm môn',
    searchPlaceholder: 'Mã hoặc tên môn',
    addTo: 'Thêm vào',
    add: (c, term) => `Thêm ${c} vào ${term}`,
    curriculumFailed: 'Chưa tải được danh sách môn.',
    noCurriculum: 'Chưa có danh sách môn cho chương trình này.',
    allPlaced: 'Đã xếp hết các môn.',
    noMatch: 'Không có môn nào khớp.',
    addGradeImprovement: (course, term) => `Học lại ${course} vào ${term}`,
    goTo: 'Đến môn',
    sourceTitle: (c) => `Mở quy chế: ${c}`,
    unknownsLeft: (n) => `${n} mục chưa có dữ liệu để kiểm tra`,
    showInExplorer: (c) => `Xem ${c} trong chương trình`,
    addTerm: (term) => `Thêm ${term}`,
    termsLabel: 'Các học kỳ',
    credits: (n) => `${n} tín chỉ`,
    ofCap: (max) => (max === null ? ' tín chỉ' : ` / ${max} tín chỉ`),
    atLeast: 'Ít nhất',
    termWeekOne: ({ day, estimated }) => `${estimated ? 'Khoảng' : 'Từ'} ${day.split('-').reverse().join('/')}`,
    caps: (min, max) => (min === null ? `tối đa ${max} tín chỉ` : `từ ${min} đến ${max} tín chỉ`),
    capsUnknown: 'chưa rõ giới hạn tín chỉ',
    slot: (group) => `Chỗ cho ${group}`,
    slotGroupUnknown: 'một nhóm tự chọn',
    moveEarlier: (c) => `Chuyển ${c} về học kỳ trước`,
    moveLater: (c) => `Chuyển ${c} sang học kỳ sau`,
    remove: (c) => `Bỏ ${c} khỏi lộ trình`,
    tileLabel: (c, term) => `${c}, ${term}`,
    lifted: (c, term) => `Đã nhấc ${c} ở ${term}. Dùng mũi tên để chọn học kỳ, Enter để thả, Esc để hủy.`,
    liftTarget: (c, term) => `${c} sẽ chuyển tới ${term}.`,
    moved: (c, term) => `Đã chuyển ${c} tới ${term}.`,
    added: (c, term) => `Đã thêm ${c} vào ${term}.`,
    removed: (c) => `Đã bỏ ${c} khỏi lộ trình.`,
    liftCancelled: (c) => `Đã hủy chuyển ${c}.`,
    undo: 'Hoàn tác',
    undone: (what) => `Đã hoàn tác: ${what}`,
    nothingToUndo: 'Không còn gì để hoàn tác.',
    whatIf: 'Thử trên bản sao',
    checkIssueMove: 'Tìm học kỳ phù hợp',
    moveToTerm: (term) => `Chuyển đến ${term}`,
    issueMoveChecking: 'Đang kiểm tra các học kỳ…',
    issueMoveReady: (term) => `Học kỳ đề xuất: ${term}.`,
    issueMoveNone: 'Chưa có học kỳ nào phù hợp. Thêm học kỳ hoặc chuyển các môn liên quan rồi tìm lại.',
    issueMoveMissingTerm: (course, term) => `Học ${course} sớm nhất vào ${term}. Thêm học kỳ đó rồi tìm lại.`,
    issueMoveFailed: 'Chưa tìm được. Thử lại.',
    issueMoveLimited: (seconds) => `Tìm quá nhiều lần. Đợi ${seconds} giây rồi thử lại.`,
    whatIfName: (name) => `Thử: ${name}`,
    share: 'Chia sẻ',
    plansLabel: 'Các lộ trình',
    defaultPlanName: 'Lộ trình mặc định',
    lock: 'Khóa',
    unlock: 'Mở khóa',
    deletePlan: (name) => `Xóa ${name}`,
    deletePlanTitle: 'Xóa lộ trình này?',
    previewSpan: (first, last) => (first === last ? first : `${first} → ${last}`),
    previewEmpty: 'Chưa xếp môn nào',
    statusLabel: 'Tình trạng lộ trình',
    allGroups: 'Tất cả',
    groupFilter: 'Lọc theo nhóm',
    addSlot: (g, term) => `Giữ chỗ cho ${g} ở ${term}`,
    pastTitle: 'Đã học',
    pastTerms: (n, first, last) => (n === 1 ? first : `${first} đến ${last}`),
    accumulated: (n) => `${n} tín chỉ tích lũy`,
    inProgress: 'Đang học',
    locked: 'Đang học',
    takenBefore: (g) => `Lần trước ${g} điểm`,
    dropChecking: 'Đang kiểm tra…',
    dropFailed: 'Chưa kiểm tra được. Rê lại để thử lần nữa.',
    dropUnknown: (what) => `Chưa kiểm tra được: ${what}`,
    previewOf: (c, term) => `Xem trước: ${c} → ${term}`,
    previewDelta: (d) => {
      if (d === 0) return 'không thêm mục cần sửa';
      return d > 0 ? `thêm ${d} mục cần sửa` : `bớt ${-d} mục cần sửa`;
    },
    groupsShort: (n) => `${n} nhóm còn thiếu`,
    loadWord: { load_below_minimum: 'Dưới mức tối thiểu', load_above_maximum: 'Vượt mức tối đa' },
    issueTitle: {
      prerequisite_not_met: 'Thiếu môn tiên quyết',
      prerequisites_not_recorded: 'Chưa rõ môn tiên quyết',
      not_offered: 'Không mở ở học kỳ này',
      offering_terms_not_recorded: 'Chưa rõ học kỳ mở môn',
      load_below_minimum: 'Dưới mức tín chỉ tối thiểu',
      load_above_maximum: 'Vượt mức tín chỉ tối đa',
      caps_not_checked: 'Chưa kiểm tra giới hạn tín chỉ',
      load_not_checked: 'Chưa rõ số tín chỉ của học kỳ',
      placed_twice: 'Xếp hai lần',
      already_passed: 'Đã đạt trước đó',
      already_in_progress: 'Đang học ở học kỳ trước',
      not_in_curriculum: 'Ngoài chương trình',
      credits_not_recorded: 'Không còn trong danh mục',
      requirement_not_covered: 'Nhóm còn thiếu',
      past_term_no_attempt: 'Học kỳ đã qua, chưa có kết quả',
      before_earliest_term: 'Chưa đến học kỳ được học',
      not_directly_after: 'Không học ngay sau môn trước',
      registration_credits_below_minimum: 'Chưa đủ tín chỉ để đăng ký',
    },
    issuesTitle: 'Kiểm tra',
    kinds: { violation: 'Cần sửa', flag: 'Nên xem lại', unknown: 'Chưa có dữ liệu' },
    kindsPlural: {
      violation: (n) => `${n} cần sửa`,
      flag: (n) => `${n} nên xem lại`,
      unknown: (n) => `${n} chưa có dữ liệu`,
    },
    unknownWhat: (codes) => `Chưa có dữ liệu ${codes.map((c) => UNKNOWN_WHAT.vi[c] ?? c).join(', ')}`,
    coverage: 'Tiến độ theo nhóm',
    graduation: { done: 'Đủ các yêu cầu đã kiểm tra được', not_yet: 'Chưa đủ để tốt nghiệp' },
    groupCredits: (credits, required) => (required === null ? `${credits} tín chỉ` : `${credits}/${required} tín chỉ`),
    met: 'Đủ',
    nothingToFix: 'Không có gì cần sửa',
    unknownNote: 'OmniCourse chưa có những thông tin này. Bạn hỏi lại trường trước khi đăng ký.',
    retake: 'Học lại',
    addCourses: 'Thêm môn',
    addCoursesTo: (term) => `Thêm môn vào ${term}`,
    emptyTerm: 'Chưa có môn',
    removeHere: 'Thả để bỏ khỏi lộ trình',
    current: 'Hiện tại',
    summerShort: 'Hè',
    closePanel: 'Đóng',
    earned: (n) => `${n} đã đạt`,
    planned: (n) => `${n} đã xếp`,
    earnedOrPlanned: (n) => `${n} đã đạt hoặc đã xếp`,
    together: 'Cộng chung',
    noMinimum: 'không yêu cầu tối thiểu',
    optionCounts: optionCountsVi,
    coursesTab: 'Môn học',
    takenCourses: (n) => `${n} môn`,
    countTowardGraduation: (n) => `${n} tính vào tốt nghiệp`,
    seeRule: 'Xem quy định',
    missing: (n) => `${n} còn thiếu`,
    creditsLabel: 'Tín chỉ tính vào tốt nghiệp',
    minimum: (n) => `tối thiểu ${n}`,
    allPlansLink: 'Mọi lộ trình',
    lockedNote: 'Lộ trình đang khóa.',
    noProgram: 'Chưa chọn chương trình và khóa.',
    programFailed: 'Chưa tải được chương trình và khóa.',
    generate: 'Tạo tự động',
    generateShort: 'Tự xếp môn',
    courseCount: (n) => `${n} môn`,
    termCount: (n) => `${n} học kỳ`,
    slotCount: (n) => `${n} chỗ tự chọn`,
    electives: 'Tự chọn',
    issue: {
      prerequisite_not_met: (i) => `${code(i)} cần học xong ${list(missing(i))} ở một học kỳ trước.`,
      prerequisites_not_recorded: (i) => `${code(i)}: chưa ghi nhận môn tiên quyết.`,
      not_offered: (i) => `${code(i)} không mở ở HK${i.term?.number ?? '?'}; chỉ mở HK${list(i.offeredTermNumbers)}.`,
      offering_terms_not_recorded: (i) => `${code(i)}: chưa ghi nhận học kỳ mở môn.`,
      load_below_minimum: (i) => `${i.credits} tín chỉ, dưới mức tối thiểu ${i.limit} tín chỉ. Đăng ký dưới mức tối thiểu cần có văn bản chấp thuận của trường.`,
      load_above_maximum: (i) => `${i.credits} tín chỉ, vượt mức tối đa ${i.limit} tín chỉ. Được phép nếu có đơn được duyệt.`,
      caps_not_checked: () => 'Chưa ghi nhận loại hình đào tạo của chương trình, nên chưa kiểm tra giới hạn tín chỉ.',
      load_not_checked: (i) => `Có môn chưa rõ số tín chỉ, nên học kỳ này có ít nhất ${i.credits ?? 0} tín chỉ; chưa kiểm tra giới hạn tín chỉ.`,
      placed_twice: (i) => `${code(i)} được xếp ở nhiều học kỳ.`,
      already_passed: (i) => `${code(i)} đã đạt trước học kỳ này: học lại để cải thiện điểm.`,
      already_in_progress: (i) => `${code(i)} đang học ở học kỳ trước và lộ trình coi như sẽ đạt: học lại để cải thiện điểm, hoặc học lại nếu trượt.`,
      not_in_curriculum: (i) => `${code(i)} không thuộc chương trình này, nên không tính cho yêu cầu nào.`,
      credits_not_recorded: (i) => `${code(i)} không còn trong danh mục môn; số tín chỉ không được tính.`,
      requirement_not_covered: (i, ctx) =>
        i.missingOptions?.length
          ? `${ctx.requirementName(i) ?? 'Nhóm tốt nghiệp'}. ${completeOptionVi(i.missingOptions)}.`
          : `${ctx.requirementName(i) ?? 'Tổng số tín chỉ'} còn thiếu` +
            (i.limit === null ? '' : `: ${i.credits ?? 0}/${i.limit} tín chỉ`) +
            (missing(i).length ? `; chưa xếp ${list(missing(i))}.` : '.'),
      past_term_no_attempt: (i) => `${code(i)} xếp ở học kỳ đã qua nhưng bảng điểm không có lần học nào từ học kỳ đó trở đi, nên lần xếp này không được tính là đã đạt.`,
      before_earliest_term: (i) => `Bạn có thể học ${code(i)} sớm nhất vào ${required(i, 'vi')}.`,
      not_directly_after: (i) => `Xếp ${code(i)} vào ${required(i, 'vi')}, ngay sau học kỳ học ${after(i)}.`,
      registration_credits_below_minimum: (i) => `Bạn đăng ký ${code(i)} vào học kỳ liền trước học kỳ dự kiến học môn này. Theo lộ trình, trước khi kỳ đăng ký bắt đầu, bạn có ${i.credits ?? 0} tín chỉ tính vào tổng tín chỉ tốt nghiệp. Bạn cần ít nhất ${i.limit} tín chỉ.`,
    },
  },
  en: {
    title: 'Plans',
    newPlan: 'New plan',
    loadFailed: 'Plans did not load.',
    retry: 'Try again',
    empty: 'No plans yet',
    openSettings: 'Choose your program',
    curriculum: (c) => `Curriculum ${c}`,
    updated: (when) => `Changed ${when}`,
    rename: 'Rename',
    copy: 'Copy',
    delete: 'Delete plan',
    actionsFor: (name) => `Actions for ${name}`,
    copyName: (name) => `Copy of ${name}`,
    copied: (name) => `Created ${name}.`,
    renameFailed: (name) => `${name} was not renamed.`,
    deleted: (name) => `Deleted ${name}.`,
    created: (name) => `Created ${name}.`,
    actionFailed: 'That did not work. Try again.',
    nameLabel: 'Plan name',
    namePlaceholder: 'For example: Graduate on time',
    nameRequired: 'Enter a name, up to 100 characters.',
    createTitle: 'Create a plan',
    createBody: (c) => `For curriculum ${c}`,
    create: 'Create empty plan',
    renameTitle: 'Rename plan',
    save: 'Rename',
    cancel: 'Cancel',
    deleteBody: 'This cannot be undone.',
    keep: 'Keep plan',
    keyboardHint: 'Keyboard: Space lifts a course, ← → picks a term, Enter drops it, Esc cancels, Delete removes it, Ctrl+Z undoes',
    notFound: 'This plan was not found.',
    saved: 'Saved',
    saving: 'Saving…',
    savingWait: 'Still saving. Wait a moment.',
    notSaved: 'Not saved',
    signedOutNotSaved: 'Signed out, not saved',
    saveSessionEnded: 'Your session ended and your last change was not saved. Sign in again to continue.',
    changedElsewhere: 'This plan was changed somewhere else. You are seeing the latest version, and your unsaved change was dropped.',
    dismiss: 'Close',
    saveFailed: 'The change was not saved. Your plan is back to its last saved version.',
    saveRefused: { lead: 'This change was not accepted', rest: 'Your plan is back to its last saved version.' },
    checking: 'Checking…',
    checkFailed: 'The plan was not checked.',
    previousCheck: 'From the previous check',
    previousCheckShown: 'Results below are from the previous check.',
    courses: 'Courses to place',
    search: 'Search courses',
    searchPlaceholder: 'Code or name',
    addTo: 'Add to',
    add: (c, term) => `Add ${c} to ${term}`,
    curriculumFailed: 'The course list did not load.',
    noCurriculum: 'There is no course list for this curriculum yet.',
    allPlaced: 'Every course is placed.',
    noMatch: 'No course matches.',
    addGradeImprovement: (course, term) => `Retake ${course} in ${term}`,
    goTo: 'Go to course',
    sourceTitle: (c) => `Open the regulation: ${c}`,
    unknownsLeft: (n) => `${n} ${n === 1 ? 'check has' : 'checks have'} no data yet`,
    showInExplorer: (c) => `Show ${c} in the curriculum`,
    addTerm: (term) => `Add ${term}`,
    termsLabel: 'Terms',
    credits: (n) => (n === 1 ? '1 credit' : `${n} credits`),
    ofCap: (max) => (max === null ? ' credits' : ` / ${max} credits`),
    atLeast: 'At least',
    termWeekOne: ({ day, estimated }) => {
      const [year, month, date] = day.split('-').map(Number) as [number, number, number];
      return `${estimated ? 'About' : 'From'} ${date} ${EN_MONTHS_SHORT[month - 1]} ${year}`;
    },
    caps: (min, max) => (min === null ? `up to ${max} credits` : `${min} to ${max} credits`),
    capsUnknown: 'credit limits not known yet',
    slot: (group) => `Slot for ${group}`,
    slotGroupUnknown: 'an elective group',
    moveEarlier: (c) => `Move ${c} to the term before`,
    moveLater: (c) => `Move ${c} to the term after`,
    remove: (c) => `Remove ${c} from the plan`,
    tileLabel: (c, term) => `${c}, ${term}`,
    lifted: (c, term) => `Lifted ${c} in ${term}. Use the arrow keys to pick a term, Enter to drop, Escape to cancel.`,
    liftTarget: (c, term) => `${c} would move to ${term}.`,
    moved: (c, term) => `Moved ${c} to ${term}.`,
    added: (c, term) => `Added ${c} to ${term}.`,
    removed: (c) => `Removed ${c} from the plan.`,
    liftCancelled: (c) => `Cancelled moving ${c}.`,
    undo: 'Undo',
    undone: (what) => `Undone: ${what}`,
    nothingToUndo: 'Nothing left to undo.',
    whatIf: 'Try on a copy',
    checkIssueMove: 'Find a term',
    moveToTerm: (term) => `Move to ${term}`,
    issueMoveChecking: 'Checking terms…',
    issueMoveReady: (term) => `Suggested term: ${term}.`,
    issueMoveNone: 'No term here fits. Add a term or move the related courses, then search again.',
    issueMoveMissingTerm: (course, term) => `The earliest term for ${course} is ${term}. Add it, then search again.`,
    issueMoveFailed: 'The search did not work. Try again.',
    issueMoveLimited: (seconds) => `Too many searches. Wait ${seconds} ${seconds === 1 ? 'second' : 'seconds'}, then try again.`,
    whatIfName: (name) => `Trial: ${name}`,
    share: 'Share',
    plansLabel: 'Plans',
    defaultPlanName: 'Default plan',
    lock: 'Lock',
    unlock: 'Unlock',
    deletePlan: (name) => `Delete ${name}`,
    deletePlanTitle: 'Delete this plan?',
    previewSpan: (first, last) => (first === last ? first : `${first} → ${last}`),
    previewEmpty: 'No courses placed',
    statusLabel: 'Plan status',
    allGroups: 'All',
    groupFilter: 'Filter by group',
    addSlot: (g, term) => `Hold a slot for ${g} in ${term}`,
    pastTitle: 'Taken',
    pastTerms: (n, first, last) => (n === 1 ? first : `${first} to ${last}`),
    accumulated: (n) => `${n} ${n === 1 ? 'credit' : 'credits'} accumulated`,
    inProgress: 'In progress',
    locked: 'In progress',
    takenBefore: (g) => `Last grade ${g}`,
    dropChecking: 'Checking…',
    dropFailed: 'Not checked. Point here again to retry.',
    dropUnknown: (what) => `Not checked: ${what}`,
    previewOf: (c, term) => `Preview: ${c} → ${term}`,
    previewDelta: (d) => {
      if (d === 0) return 'nothing new to fix';
      return d > 0 ? `${d} more to fix` : `${-d} fewer to fix`;
    },
    groupsShort: (n) => `${n} ${n === 1 ? 'group' : 'groups'} incomplete`,
    loadWord: { load_below_minimum: 'Below the minimum', load_above_maximum: 'Above the maximum' },
    issueTitle: {
      prerequisite_not_met: 'Prerequisite missing',
      prerequisites_not_recorded: 'Prerequisites not known yet',
      not_offered: 'Not taught this term',
      offering_terms_not_recorded: 'Terms taught not known yet',
      load_below_minimum: 'Below the minimum load',
      load_above_maximum: 'Above the maximum load',
      caps_not_checked: 'Credit limits not checked',
      load_not_checked: 'Term load unknown',
      placed_twice: 'Placed twice',
      already_passed: 'Already passed',
      already_in_progress: 'In progress earlier',
      not_in_curriculum: 'Outside the curriculum',
      credits_not_recorded: 'No longer in the catalog',
      requirement_not_covered: 'Requirement short',
      past_term_no_attempt: 'Past term, no result',
      before_earliest_term: 'Too early in your studies',
      not_directly_after: 'Not right after the course it follows',
      registration_credits_below_minimum: 'Not enough credits to register',
    },
    issuesTitle: 'Plan check',
    kinds: { violation: 'To fix', flag: 'Worth a look', unknown: 'No data yet' },
    kindsPlural: {
      violation: (n) => `${n} to fix`,
      flag: (n) => `${n} worth a look`,
      unknown: (n) => `${n} with no data yet`,
    },
    unknownWhat: (codes) => `No data yet: ${codes.map((c) => UNKNOWN_WHAT.en[c] ?? c).join(', ')}`,
    coverage: 'Progress by group',
    graduation: { done: 'Every requirement that can be checked is met', not_yet: 'Not enough to graduate yet' },
    groupCredits: (credits, required) => (required === null ? `${credits} credits` : `${credits}/${required} credits`),
    met: 'Met',
    nothingToFix: 'Nothing to fix',
    unknownNote: 'OmniCourse does not have this information yet. Ask the school before you register.',
    retake: 'Retake',
    addCourses: 'Add courses',
    addCoursesTo: (term) => `Add courses to ${term}`,
    emptyTerm: 'No courses',
    removeHere: 'Drop to remove',
    current: 'Now',
    summerShort: 'Summer',
    closePanel: 'Close',
    earned: (n) => `${n} earned`,
    planned: (n) => `${n} planned`,
    earnedOrPlanned: (n) => `${n} earned or planned`,
    together: 'Together',
    noMinimum: 'no minimum',
    optionCounts: optionCountsEn,
    coursesTab: 'Courses',
    takenCourses: (n) => `${n} ${n === 1 ? 'course' : 'courses'}`,
    countTowardGraduation: (n) => `${n} count toward graduation`,
    seeRule: 'See the rule',
    missing: (n) => `${n} missing`,
    creditsLabel: 'Credits toward graduation',
    minimum: (n) => `minimum ${n}`,
    allPlansLink: 'All plans',
    lockedNote: 'This plan is locked.',
    noProgram: 'No program and cohort chosen.',
    programFailed: 'Your program and cohort did not load.',
    generate: 'Generate a plan',
    generateShort: 'Generate',
    courseCount: (n) => `${n} ${n === 1 ? 'course' : 'courses'}`,
    termCount: (n) => `${n} ${n === 1 ? 'term' : 'terms'}`,
    slotCount: (n) => `${n} elective ${n === 1 ? 'slot' : 'slots'}`,
    electives: 'Elective',
    issue: {
      prerequisite_not_met: (i) => `${code(i)} needs ${list(missing(i))} passed or placed in an earlier term.`,
      prerequisites_not_recorded: (i) => `${code(i)}: prerequisites not recorded yet.`,
      not_offered: (i) => `${code(i)} is not taught in term ${i.term?.number ?? '?'}; it is taught in term ${list(i.offeredTermNumbers)}.`,
      offering_terms_not_recorded: (i) => `${code(i)}: offering terms not recorded yet.`,
      load_below_minimum: (i) => `${i.credits} credits, below the minimum of ${i.limit}. Registering below the minimum needs the school’s written approval.`,
      load_above_maximum: (i) => `${i.credits} credits, above the maximum of ${i.limit}. A petition can allow it.`,
      caps_not_checked: () => 'The program’s training type is not recorded yet, so the credit caps are not checked.',
      load_not_checked: (i) => `A course’s credits are unknown, so this term holds at least ${i.credits ?? 0} credits; the credit caps are not checked.`,
      placed_twice: (i) => `${code(i)} is placed in more than one term.`,
      already_passed: (i) => `${code(i)} is already passed before this term: taking it again improves the grade.`,
      already_in_progress: (i) => `${code(i)} is in progress in an earlier term, and the plan assumes it passes: taking it again improves the grade, or retakes it if it fails.`,
      not_in_curriculum: (i) => `${code(i)} is not in this curriculum, so it counts toward no requirement.`,
      credits_not_recorded: (i) => `${code(i)} is no longer in the course catalog; its credits are not counted.`,
      requirement_not_covered: (i, ctx) =>
        i.missingOptions?.length
          ? `${ctx.requirementName(i) ?? 'Graduation group'}. ${completeOptionEn(i.missingOptions)}.`
          : `${ctx.requirementName(i) ?? 'Total credits'} still short` +
            (i.limit === null ? '' : `: ${i.credits ?? 0}/${i.limit} credits`) +
            (missing(i).length ? `; not placed: ${list(missing(i))}.` : '.'),
      past_term_no_attempt: (i) => `${code(i)} is placed in a term that is over, but the transcript has no attempt of it in that term or later, so this placement does not count as passed.`,
      before_earliest_term: (i) => `The earliest you can take ${code(i)} is ${required(i, 'en')}.`,
      not_directly_after: (i) => `Schedule ${code(i)} for ${required(i, 'en')}, the term immediately after you take ${after(i)}.`,
      registration_credits_below_minimum: (i) => `You register for ${code(i)} one term before taking it. Your plan shows ${i.credits ?? 0} of the ${i.limit} credits you need to have earned before the registration term begins.`,
    },
  },
};
