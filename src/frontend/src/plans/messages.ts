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
  listLead: string;
  newPlan: string;
  loading: string;
  loadFailed: string;
  retry: string;
  empty: string;
  emptyHint: string;
  noProgram: string;
  programFailed: string;
  openSettings: string;
  curriculum: (code: string) => string;
  updated: (when: string) => string;
  rename: string;
  copy: string;
  delete: string;
  actionsFor: (name: string) => string;
  copyName: (name: string) => string;
  copied: (name: string) => string;
  renamed: (name: string) => string;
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
  deleting: string;
  allPlans: string;
  editorLead: string;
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
  coursesCount: (n: number) => string;
  search: string;
  searchPlaceholder: string;
  addTo: string;
  add: (code: string, term: string) => string;
  curriculumFailed: string;
  noCurriculum: string;
  allPlaced: string;
  noMatch: string;
  inTranscript: string;
  passedMark: string;
  gradeImprovement: string;
  addGradeImprovement: (course: string, term: string) => string;
  dropToRemove: string;
  binLabel: string;
  binHint: string;
  goTo: string;
  sourceTitle: (citation: string) => string;
  noIssuesTitle: string;
  noTermViolations: string;
  groupsStillShort: (n: number) => string;
  unknownsLeft: (n: number) => string;
  newTag: string;
  goneTag: string;
  showInExplorer: (code: string) => string;
  dropHere: string;
  addTerm: (term: string) => string;
  termsLabel: string;
  credits: (n: number) => string;
  ofCap: (max: number | null) => string;
  atLeast: string;
  termWeekOne: (start: WeekOne) => string;
  caps: (min: number | null, max: number) => string;
  capsUnknown: string;
  summer: string;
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
  whatIfHint: string;
  share: string;
  shareHint: string;
  plansLabel: string;
  defaultPlanName: string;
  opening: string;
  backToList: string;
  lock: string;
  unlock: string;
  lockHint: string;
  lockedNote: string;
  deletePlan: (name: string) => string;
  deletePlanTitle: string;
  previewSpan: (first: string, last: string) => string;
  previewCounts: (terms: number, courses: number, slots: number) => string;
  previewEmpty: string;
  statusLabel: string;
  invalid: (n: number) => string;
  noViolation: string;
  noViolationUnknown: (n: number) => string;
  coverageTitle: (group: string, credits: number, required: number | null) => string;
  allGroups: string;
  groupFilter: string;
  slotNotChosen: string;
  addSlot: (group: string, term: string) => string;
  slotsTitle: string;
  pastTitle: string;
  pastTerms: (n: number, first: string, last: string) => string;
  accumulated: string;
  inProgress: string;
  locked: string;
  takenBefore: (grade: string) => string;
  dropChecking: string;
  dropFailed: string;
  dropUnknown: (what: string) => string;
  previewOf: (code: string, term: string) => string;
  previewDelta: (delta: number) => string;
  collapse: string;
  expand: string;
  groupsShort: (n: number) => string;
  issueTitle: Record<PlanIssueCode, string>;
  issuesTitle: string;
  issuesLead: string;
  noIssues: string;
  kinds: Record<PlanIssueKind, string>;
  kindHeadings: Record<PlanIssueKind, string>;
  kindsPlural: Record<PlanIssueKind, (n: number) => string>;
  notRecordedYet: string;
  unknownWhat: (codes: PlanIssueCode[]) => string;
  source: string;
  wholePlan: string;
  coverage: string;
  totalCredits: (credits: number, required: number | null) => string;
  graduation: Record<'done' | 'not_yet', string>;
  groupCredits: (credits: number, required: number | null) => string;
  met: string;
  short: (n: number) => string;
  completeOption: (options: string[][]) => string;
  issue: Record<PlanIssueCode, Worder>;
}

const list = (codes: readonly (string | number)[]) => codes.join(', ');
const code = (issue: WordedIssue) => issue.courseCode ?? '?';
const joinOptions = (options: string[][], separator: string) => options.map((codes) => codes.join(' + ')).join(separator);
const completeOptionVi = (options: string[][]) => `Hoàn thành một phương án: ${joinOptions(options, ' hoặc ')}`;
const completeOptionEn = (options: string[][]) => `Complete one option: ${joinOptions(options, ' or ')}`;
const missing = (issue: WordedIssue) => issue.missingCourseCodes ?? [];
const required = (issue: WordedIssue, lang: Lang) => (issue.requiredTerm ? termName(issue.requiredTerm, lang) : '?');
const after = (issue: WordedIssue) => issue.afterCourseCode ?? '?';
const UNKNOWN_WHAT: Record<Lang, Partial<Record<PlanIssueCode, string>>> = {
  vi: { prerequisites_not_recorded: 'môn tiên quyết', offering_terms_not_recorded: 'học kỳ mở môn', credits_not_recorded: 'số tín chỉ', caps_not_checked: 'giới hạn tín chỉ', load_not_checked: 'số tín chỉ của học kỳ' },
  en: { prerequisites_not_recorded: 'prerequisites', offering_terms_not_recorded: 'offering terms', credits_not_recorded: 'credits', caps_not_checked: 'credit caps', load_not_checked: 'term load' },
};

const EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const PLANNER_MESSAGES: Record<Lang, PlannerMessages> = {
  vi: {
    title: 'Lộ trình học tập',
    listLead: 'Xếp các học phần trong chương trình của bạn vào từng học kỳ cho đến khi tốt nghiệp. Bạn có thể giữ nhiều kế hoạch để so sánh.',
    newPlan: 'Kế hoạch mới',
    loading: 'Đang tải…',
    loadFailed: 'Chưa tải được kế hoạch.',
    retry: 'Thử lại',
    empty: 'Bạn chưa có kế hoạch nào.',
    emptyHint: 'Tạo một kế hoạch trống rồi xếp môn vào từng học kỳ.',
    noProgram: 'Hãy chọn chương trình và khóa trong Cài đặt trước khi tạo kế hoạch.',
    programFailed: 'Chưa tải được chương trình và khóa của bạn.',
    openSettings: 'Mở Cài đặt',
    curriculum: (c) => `CTĐT ${c}`,
    updated: (when) => `Sửa lần cuối ${when}`,
    rename: 'Đổi tên',
    copy: 'Tạo bản sao',
    delete: 'Xóa',
    actionsFor: (name) => `Thao tác với ${name}`,
    copyName: (name) => `Bản sao của ${name}`,
    copied: (name) => `Đã tạo ${name}.`,
    renamed: (name) => `Đã đổi tên thành ${name}.`,
    deleted: (name) => `Đã xóa ${name}.`,
    created: (name) => `Đã tạo ${name}.`,
    actionFailed: 'Chưa thực hiện được. Hãy thử lại.',
    nameLabel: 'Tên kế hoạch',
    namePlaceholder: 'Ví dụ: Tốt nghiệp đúng hạn',
    nameRequired: 'Hãy nhập tên, tối đa 100 ký tự.',
    createTitle: 'Tạo kế hoạch',
    createBody: (c) => `Kế hoạch dùng CTĐT ${c} và giữ nguyên CTĐT này kể cả khi bạn đổi chương trình sau này.`,
    create: 'Tạo',
    renameTitle: 'Đổi tên kế hoạch',
    save: 'Lưu',
    cancel: 'Hủy',
    deleteBody: 'Kế hoạch và mọi môn đã xếp trong đó sẽ bị xóa. Không thể hoàn tác.',
    keep: 'Giữ lại',
    deleting: 'Đang xóa…',
    allPlans: 'Mọi kế hoạch',
    editorLead: 'Thêm môn từ chương trình, chuyển môn giữa các học kỳ. Mỗi thay đổi được lưu ngay và rule engine kiểm tra lại kế hoạch.',
    keyboardHint: 'Bàn phím: Space nhấc · ↑↓ chọn học kỳ · Enter thả · Esc hủy · Delete bỏ · Ctrl+Z hoàn tác',
    notFound: 'Không có kế hoạch này trong các kế hoạch của bạn.',
    saved: 'Đã lưu',
    saving: 'Đang lưu…',
    savingWait: 'Đang lưu lộ trình, vui lòng đợi giây lát.',
    notSaved: 'Chưa lưu',
    signedOutNotSaved: 'Hết phiên · chưa lưu',
    saveSessionEnded: 'Phiên đăng nhập đã kết thúc — thay đổi vừa rồi chưa được lưu. Hãy đăng nhập lại.',
    changedElsewhere: 'Kế hoạch này vừa được thay đổi ở nơi khác. Đây là bản mới nhất; thay đổi chưa lưu của bạn không được giữ lại.',
    dismiss: 'Đã hiểu',
    saveFailed: 'Chưa lưu được thay đổi. Kế hoạch đã trở về lần lưu gần nhất.',
    saveRefused: { lead: 'Máy chủ không nhận thay đổi này', rest: 'Kế hoạch đã trở về lần lưu gần nhất.' },
    checking: 'Đang kiểm tra…',
    checkFailed: 'Chưa kiểm tra được kế hoạch.',
    previousCheck: 'Kết quả kiểm tra trước đó',
    previousCheckShown: 'Kết quả kiểm tra trước đó vẫn đang hiển thị.',
    courses: 'Học phần trong chương trình',
    coursesCount: (n) => `${n} môn chưa xếp`,
    search: 'Tìm học phần',
    searchPlaceholder: 'Mã hoặc tên môn',
    addTo: 'Thêm vào',
    add: (c, term) => `Thêm ${c} vào ${term}`,
    curriculumFailed: 'Chưa tải được chương trình đào tạo, nên chưa thêm được môn. Bạn vẫn chuyển được các môn đã xếp.',
    noCurriculum: 'Chưa có chương trình đào tạo cho kế hoạch này.',
    allPlaced: 'Mọi môn của chương trình đã được xếp.',
    noMatch: 'Không có môn nào khớp.',
    inTranscript: 'Trong bảng điểm',
    passedMark: 'Đã đạt',
    gradeImprovement: 'Học cải thiện',
    addGradeImprovement: (course, term) => `Học cải thiện ${course} vào ${term}`,
    dropToRemove: 'Thả một môn vào đây để bỏ khỏi kế hoạch.',
    binLabel: 'Bỏ khỏi lộ trình',
    binHint: 'Thả vào đây, môn quay về danh sách học phần',
    goTo: 'Đến môn',
    sourceTitle: (c) => `Mở quy chế: ${c}`,
    noIssuesTitle: 'Không có vi phạm',
    noTermViolations: 'Không có vi phạm trong các học kỳ',
    groupsStillShort: (n) => `Nhưng còn ${n} nhóm chưa đủ yêu cầu, xem bên dưới.`,
    unknownsLeft: (n) => `Còn ${n} mục chưa kiểm tra được, xem bên dưới.`,
    newTag: 'Mới',
    goneTag: 'Sẽ hết',
    showInExplorer: (c) => `Xem ${c} trong chương trình đào tạo`,
    dropHere: 'Thả môn vào đây',
    addTerm: (term) => `Thêm ${term}`,
    termsLabel: 'Các học kỳ',
    credits: (n) => `${n} TC`,
    ofCap: (max) => (max === null ? ' TC' : ` / ${max} TC`),
    atLeast: 'Ít nhất',
    termWeekOne: ({ day, estimated }) => `Tuần 1: ${estimated ? 'khoảng ' : ''}${day.split('-').reverse().join('/')}`,
    caps: (min, max) => (min === null ? `tối đa ${max} TC` : `${min}–${max} TC`),
    capsUnknown: 'chưa ghi nhận giới hạn TC',
    summer: 'Học kỳ hè',
    slot: (group) => `Chỗ cho ${group}`,
    slotGroupUnknown: 'một nhóm tự chọn',
    moveEarlier: (c) => `Chuyển ${c} lên học kỳ trước`,
    moveLater: (c) => `Chuyển ${c} xuống học kỳ sau`,
    remove: (c) => `Bỏ ${c} khỏi kế hoạch`,
    tileLabel: (c, term) => `${c}, ${term}`,
    lifted: (c, term) => `Đã nhấc ${c} ở ${term}. Dùng mũi tên để chọn học kỳ, Enter để thả, Esc để hủy.`,
    liftTarget: (c, term) => `${c} sẽ chuyển tới ${term}.`,
    moved: (c, term) => `Đã chuyển ${c} tới ${term}.`,
    added: (c, term) => `Đã thêm ${c} vào ${term}.`,
    removed: (c) => `Đã bỏ ${c} khỏi kế hoạch.`,
    liftCancelled: (c) => `Đã hủy chuyển ${c}.`,
    undo: 'Hoàn tác',
    undone: (what) => `Đã hoàn tác: ${what}`,
    nothingToUndo: 'Không còn gì để hoàn tác.',
    whatIf: 'Tạo bản sao giả định',
    checkIssueMove: 'Tìm học kỳ phù hợp',
    moveToTerm: (term) => `Chuyển đến ${term}`,
    issueMoveChecking: 'Đang kiểm tra các học kỳ…',
    issueMoveReady: (term) => `Học kỳ đề xuất: ${term}.`,
    issueMoveNone: 'Các học kỳ hiện có không đáp ứng điều kiện chuyển môn. Thêm học kỳ hoặc điều chỉnh các môn liên quan rồi kiểm tra lại.',
    issueMoveMissingTerm: (course, term) => `${course} có thể học sớm nhất vào ${term}. Kế hoạch chưa có học kỳ phù hợp. Thêm học kỳ rồi kiểm tra lại.`,
    issueMoveFailed: 'Chưa kiểm tra được đề xuất. Hãy thử lại.',
    issueMoveLimited: (seconds) => `Quá nhiều lần kiểm tra trong thời gian ngắn. Đợi ${seconds} giây rồi thử lại.`,
    whatIfName: (name) => `Giả định: ${name}`,
    whatIfHint: 'Thử thay đổi trên một bản sao. Kế hoạch này giữ nguyên.',
    share: 'Chia sẻ',
    shareHint: 'Chia sẻ liên kết chỉ đọc hoặc in kế hoạch ra PDF',
    plansLabel: 'Các kế hoạch',
    defaultPlanName: 'Kế hoạch mặc định',
    opening: 'Đang mở kế hoạch…',
    backToList: 'Danh sách kế hoạch',
    lock: 'Khóa',
    unlock: 'Mở khóa',
    lockHint: 'Khóa kế hoạch để không lỡ tay thay đổi',
    lockedNote: 'Kế hoạch đang khóa: không kéo, thêm hay bỏ môn được. Bấm Mở khóa để sửa.',
    deletePlan: (name) => `Xóa ${name}`,
    deletePlanTitle: 'Xóa kế hoạch này?',
    previewSpan: (first, last) => (first === last ? first : `${first} → ${last}`),
    previewCounts: (terms, courses, slots) => [`${terms} học kỳ`, `${courses} môn`, ...(slots ? [`${slots} chỗ tự chọn`] : [])].join(' · '),
    previewEmpty: 'Chưa xếp môn nào',
    statusLabel: 'Tình trạng kế hoạch',
    invalid: (n) => `Chưa hợp lệ · ${n} vi phạm`,
    noViolation: 'Không thấy vi phạm',
    noViolationUnknown: (n) => `Không thấy vi phạm · ${n} mục chưa kiểm tra được`,
    coverageTitle: (g, c, r) => (r === null ? `${g}: ${c} tín chỉ` : `${g}: ${c}/${r} tín chỉ`),
    allGroups: 'Tất cả',
    groupFilter: 'Lọc theo nhóm',
    slotNotChosen: 'Chưa chọn môn',
    addSlot: (g, term) => `Giữ chỗ cho ${g} ở ${term}`,
    slotsTitle: 'Giữ chỗ tự chọn',
    pastTitle: 'Đã học',
    pastTerms: (n, first, last) => `${n} học kỳ · ${first} → ${last}`,
    accumulated: 'tín chỉ tích lũy',
    inProgress: 'Đang học',
    locked: 'Đang học, không đổi được',
    takenBefore: (g) => `Đã học trước · điểm ${g}`,
    dropChecking: 'Đang kiểm tra…',
    dropFailed: 'Không xem trước được. Trỏ vào hàng này để thử lại.',
    dropUnknown: (what) => `Chưa kiểm tra được: ${what}`,
    previewOf: (c, term) => `Xem trước: ${c} → ${term}`,
    previewDelta: (d) => {
      if (d === 0) return 'số vi phạm không đổi';
      return d > 0 ? `thêm ${d} vi phạm` : `bớt ${-d} vi phạm`;
    },
    collapse: 'Thu gọn bảng kiểm tra',
    expand: 'Mở bảng kiểm tra',
    groupsShort: (n) => `${n} nhóm còn thiếu`,
    issueTitle: {
      prerequisite_not_met: 'Thiếu môn tiên quyết',
      prerequisites_not_recorded: 'Chưa có môn tiên quyết',
      not_offered: 'Không mở ở học kỳ này',
      offering_terms_not_recorded: 'Chưa có học kỳ mở môn',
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
    issuesTitle: 'Kiểm tra kế hoạch',
    issuesLead: 'Do rule engine tính theo quy chế đào tạo, không do AI.',
    noIssues: 'Rule engine không thấy vấn đề nào.',
    kinds: { violation: 'Vi phạm', flag: 'Cần xem lại', unknown: 'Chưa ghi nhận' },
    kindHeadings: { violation: 'Vi phạm', flag: 'Cần xem lại', unknown: 'Chưa ghi nhận' },
    kindsPlural: {
      violation: (n) => `${n} vi phạm`,
      flag: (n) => `${n} cần xem lại`,
      unknown: (n) => `${n} chưa ghi nhận`,
    },
    notRecordedYet: 'Chưa ghi nhận dữ liệu, nên chưa kiểm tra: không phải đạt, cũng không phải trượt.',
    unknownWhat: (codes) => `Chưa ghi nhận ${codes.map((c) => UNKNOWN_WHAT.vi[c] ?? c).join(', ')}`,
    source: 'Nguồn',
    wholePlan: 'Cả kế hoạch',
    coverage: 'Khi hoàn thành kế hoạch',
    totalCredits: (credits, required) => (required === null ? `${credits} TC` : `${credits}/${required} TC`),
    graduation: { done: 'Đủ các yêu cầu kiểm tra được', not_yet: 'Chưa đủ để tốt nghiệp' },
    groupCredits: (credits, required) => (required === null ? `${credits} TC` : `${credits}/${required} TC`),
    met: 'Đủ',
    short: (n) => `Thiếu ${n} TC`,
    completeOption: completeOptionVi,
    issue: {
      prerequisite_not_met: (i) => `${code(i)} cần học xong ${list(missing(i))} ở một học kỳ trước.`,
      prerequisites_not_recorded: (i) => `${code(i)}: chưa ghi nhận môn tiên quyết.`,
      not_offered: (i) => `${code(i)} không mở ở HK${i.term?.number ?? '?'}; chỉ mở HK${list(i.offeredTermNumbers)}.`,
      offering_terms_not_recorded: (i) => `${code(i)}: chưa ghi nhận học kỳ mở môn.`,
      load_below_minimum: (i) => `${i.credits} TC, dưới mức tối thiểu ${i.limit} TC. Đăng ký dưới mức tối thiểu cần có văn bản chấp thuận của trường.`,
      load_above_maximum: (i) => `${i.credits} TC, vượt mức tối đa ${i.limit} TC. Được phép nếu có đơn được duyệt.`,
      caps_not_checked: () => 'Chưa ghi nhận loại hình đào tạo của chương trình, nên chưa kiểm tra giới hạn tín chỉ.',
      load_not_checked: (i) => `Có môn chưa rõ số tín chỉ, nên học kỳ này có ít nhất ${i.credits ?? 0} TC; chưa kiểm tra giới hạn tín chỉ.`,
      placed_twice: (i) => `${code(i)} được xếp ở nhiều học kỳ.`,
      already_passed: (i) => `${code(i)} đã đạt trước học kỳ này: học lại để cải thiện điểm.`,
      already_in_progress: (i) => `${code(i)} đang học ở học kỳ trước và kế hoạch coi như sẽ đạt: học lại để cải thiện điểm, hoặc học lại nếu trượt.`,
      not_in_curriculum: (i) => `${code(i)} không thuộc chương trình đào tạo này, nên không tính cho yêu cầu nào.`,
      credits_not_recorded: (i) => `${code(i)} không còn trong danh mục học phần; số tín chỉ không được tính.`,
      requirement_not_covered: (i, ctx) =>
        i.missingOptions?.length
          ? `${ctx.requirementName(i) ?? 'Nhóm tốt nghiệp'}. ${completeOptionVi(i.missingOptions)}.`
          : `${ctx.requirementName(i) ?? 'Tổng số tín chỉ'} còn thiếu` +
            (i.limit === null ? '' : `: ${i.credits ?? 0}/${i.limit} TC`) +
            (missing(i).length ? `; chưa xếp ${list(missing(i))}.` : '.'),
      past_term_no_attempt: (i) => `${code(i)} xếp ở học kỳ đã qua nhưng bảng điểm không có lần học nào từ học kỳ đó trở đi, nên lần xếp này không được tính là đã đạt.`,
      before_earliest_term: (i) => `Bạn có thể học ${code(i)} sớm nhất vào ${required(i, 'vi')}.`,
      not_directly_after: (i) => `Xếp ${code(i)} vào ${required(i, 'vi')}, ngay sau học kỳ học ${after(i)}.`,
      registration_credits_below_minimum: (i) => `Bạn đăng ký ${code(i)} vào học kỳ liền trước học kỳ dự kiến học môn này. Theo lộ trình, trước khi kỳ đăng ký bắt đầu, bạn có ${i.credits ?? 0} tín chỉ tính vào tổng tín chỉ tốt nghiệp. Bạn cần ít nhất ${i.limit} tín chỉ.`,
    },
  },
  en: {
    title: 'Plans',
    listLead: 'Place the courses of your curriculum into terms until graduation. Keep several plans to compare them.',
    newPlan: 'New plan',
    loading: 'Loading…',
    loadFailed: 'The plans could not be loaded.',
    retry: 'Try again',
    empty: 'You have no plan yet.',
    emptyHint: 'Create an empty plan, then place courses into its terms.',
    noProgram: 'Choose your program and cohort in Settings before creating a plan.',
    programFailed: 'Could not load your program and cohort.',
    openSettings: 'Open Settings',
    curriculum: (c) => `Curriculum ${c}`,
    updated: (when) => `Last changed ${when}`,
    rename: 'Rename',
    copy: 'Copy',
    delete: 'Delete',
    actionsFor: (name) => `Actions for ${name}`,
    copyName: (name) => `Copy of ${name}`,
    copied: (name) => `Created ${name}.`,
    renamed: (name) => `Renamed to ${name}.`,
    deleted: (name) => `Deleted ${name}.`,
    created: (name) => `Created ${name}.`,
    actionFailed: 'That did not work. Please try again.',
    nameLabel: 'Plan name',
    namePlaceholder: 'For example: Graduate on time',
    nameRequired: 'Enter a name of at most 100 characters.',
    createTitle: 'Create a plan',
    createBody: (c) => `The plan uses curriculum ${c} and keeps it even if you change program later.`,
    create: 'Create',
    renameTitle: 'Rename the plan',
    save: 'Save',
    cancel: 'Cancel',
    deleteBody: 'The plan and every course placed in it are deleted. This cannot be undone.',
    keep: 'Keep it',
    deleting: 'Deleting…',
    allPlans: 'All plans',
    editorLead: 'Add courses from your curriculum and move them between terms. Each change is saved at once and the rule engine checks the plan again.',
    keyboardHint: 'Keyboard: Space lifts · ↑↓ picks a term · Enter drops · Esc cancels · Delete removes · Ctrl+Z undoes',
    notFound: 'This plan is not among your plans.',
    saved: 'Saved',
    saving: 'Saving…',
    savingWait: 'Saving your plan — please wait a moment.',
    notSaved: 'Not saved',
    signedOutNotSaved: 'Session expired · not saved',
    saveSessionEnded: 'Your session has ended — your last change was not saved. Please sign in again.',
    changedElsewhere: 'This plan was just changed somewhere else. This is the latest version; your unsaved changes were not kept.',
    dismiss: 'Got it',
    saveFailed: 'The change could not be saved. The plan is back to its last saved state.',
    saveRefused: { lead: 'The server refused this change', rest: 'The plan is back to its last saved state.' },
    checking: 'Checking…',
    checkFailed: 'The plan could not be checked.',
    previousCheck: 'Previous check results',
    previousCheckShown: 'The previous check results are still shown.',
    courses: 'Courses of the curriculum',
    coursesCount: (n) => `${n} not placed`,
    search: 'Search courses',
    searchPlaceholder: 'A code or a name',
    addTo: 'Add to',
    add: (c, term) => `Add ${c} to ${term}`,
    curriculumFailed: 'The curriculum could not be loaded, so no course can be added. You can still move the placed ones.',
    noCurriculum: 'There is no curriculum for this plan.',
    allPlaced: 'Every course of the curriculum is placed.',
    noMatch: 'No course matches.',
    inTranscript: 'In your transcript',
    passedMark: 'Passed',
    gradeImprovement: 'Grade improvement',
    addGradeImprovement: (course, term) => `Retake ${course} for grade improvement in ${term}`,
    dropToRemove: 'Drop a course here to remove it from the plan.',
    binLabel: 'Remove from the plan',
    binHint: 'Drop here and the course goes back to the course list',
    goTo: 'Go to course',
    sourceTitle: (c) => `Open the regulation: ${c}`,
    noIssuesTitle: 'No violations',
    noTermViolations: 'No violation in the terms',
    groupsStillShort: (n) => `But ${n} ${n === 1 ? 'group is' : 'groups are'} still incomplete. See below.`,
    unknownsLeft: (n) => `${n} ${n === 1 ? 'rule' : 'rules'} could not be checked, see below.`,
    newTag: 'New',
    goneTag: 'Goes away',
    showInExplorer: (c) => `Show ${c} in the curriculum`,
    dropHere: 'Drop a course here',
    addTerm: (term) => `Add ${term}`,
    termsLabel: 'Terms',
    credits: (n) => `${n} cr`,
    ofCap: (max) => (max === null ? ' credits' : ` / ${max} credits`),
    atLeast: 'At least',
    termWeekOne: ({ day, estimated }) => {
      const [year, month, date] = day.split('-').map(Number) as [number, number, number];
      return `Week 1: ${estimated ? 'about ' : ''}${date} ${EN_MONTHS_SHORT[month - 1]} ${year}`;
    },
    caps: (min, max) => (min === null ? `at most ${max}` : `${min}–${max}`),
    capsUnknown: 'credit caps not recorded',
    summer: 'Summer term',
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
    whatIf: 'Make a what-if copy',
    checkIssueMove: 'Find a term',
    moveToTerm: (term) => `Move to ${term}`,
    issueMoveChecking: 'Checking terms…',
    issueMoveReady: (term) => `Suggested term: ${term}.`,
    issueMoveNone: 'No term on this plan satisfies the move checks. Add a term or adjust the related courses, then check again.',
    issueMoveMissingTerm: (course, term) => `The earliest you can take ${course} is ${term}. Add that term or a later one, then check again.`,
    issueMoveFailed: 'Could not check the move. Try again.',
    issueMoveLimited: (seconds) => `Too many checks in a short time. Wait ${seconds} ${seconds === 1 ? 'second' : 'seconds'}, then try again.`,
    whatIfName: (name) => `What-if: ${name}`,
    whatIfHint: 'Try a change on a copy. This plan stays as it is.',
    share: 'Share',
    shareHint: 'Share a read-only link with an advisor or print as PDF',
    plansLabel: 'Plans',
    defaultPlanName: 'Default plan',
    opening: 'Opening your plan…',
    backToList: 'Plan list',
    lock: 'Lock',
    unlock: 'Unlock',
    lockHint: 'Lock the plan so nothing changes by accident',
    lockedNote: 'This plan is locked: no dragging, adding or removing. Unlock it to edit.',
    deletePlan: (name) => `Delete ${name}`,
    deletePlanTitle: 'Delete this plan?',
    previewSpan: (first, last) => (first === last ? first : `${first} → ${last}`),
    previewCounts: (terms, courses, slots) => [`${terms} ${terms === 1 ? 'term' : 'terms'}`, `${courses} ${courses === 1 ? 'course' : 'courses'}`, ...(slots ? [`${slots} elective ${slots === 1 ? 'slot' : 'slots'}`] : [])].join(' · '),
    previewEmpty: 'No courses placed yet',
    statusLabel: 'Plan status',
    invalid: (n) => `Not valid yet · ${n} ${n === 1 ? 'violation' : 'violations'}`,
    noViolation: 'No violation found',
    noViolationUnknown: (n) => `No violation found · ${n} not checked`,
    coverageTitle: (g, c, r) => (r === null ? `${g}: ${c} credits` : `${g}: ${c}/${r} credits`),
    allGroups: 'All',
    groupFilter: 'Filter by group',
    slotNotChosen: 'No course chosen',
    addSlot: (g, term) => `Hold a slot for ${g} in ${term}`,
    slotsTitle: 'Elective slots',
    pastTitle: 'Taken',
    pastTerms: (n, first, last) => `${n} ${n === 1 ? 'term' : 'terms'} · ${first} → ${last}`,
    accumulated: 'credits accumulated',
    inProgress: 'In progress',
    locked: 'In progress, cannot be moved',
    takenBefore: (g) => `Taken before · grade ${g}`,
    dropChecking: 'Checking…',
    dropFailed: 'No preview. Point at this row to try again.',
    dropUnknown: (what) => `Not checked: ${what}`,
    previewOf: (c, term) => `Preview: ${c} → ${term}`,
    previewDelta: (d) => {
      if (d === 0) return 'same number of violations';
      const n = Math.abs(d);
      const noun = n === 1 ? 'violation' : 'violations';
      return d > 0 ? `${n} more ${noun}` : `${n} fewer ${noun}`;
    },
    collapse: 'Collapse the plan check',
    expand: 'Open the plan check',
    groupsShort: (n) => `${n} ${n === 1 ? 'group' : 'groups'} still short`,
    issueTitle: {
      prerequisite_not_met: 'Prerequisite missing',
      prerequisites_not_recorded: 'Prerequisites not recorded',
      not_offered: 'Not taught this term',
      offering_terms_not_recorded: 'Offering terms not recorded',
      load_below_minimum: 'Below the minimum load',
      load_above_maximum: 'Above the maximum load',
      caps_not_checked: 'Credit caps not checked',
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
    issuesLead: 'Computed by the rule engine from the training regulation, not by AI.',
    noIssues: 'The rule engine found nothing.',
    kinds: { violation: 'Violation', flag: 'Worth a look', unknown: 'Not recorded yet' },
    kindHeadings: { violation: 'Violations', flag: 'Worth a look', unknown: 'Not recorded yet' },
    kindsPlural: {
      violation: (n) => `${n} ${n === 1 ? 'violation' : 'violations'}`,
      flag: (n) => `${n} worth a look`,
      unknown: (n) => `${n} not recorded yet`,
    },
    notRecordedYet: 'The data is not recorded yet, so this is not checked: neither a pass nor a fail.',
    unknownWhat: (codes) => `Not recorded yet: ${codes.map((c) => UNKNOWN_WHAT.en[c] ?? c).join(', ')}`,
    source: 'Source',
    wholePlan: 'Whole plan',
    coverage: 'With the plan completed',
    totalCredits: (credits, required) => (required === null ? `${credits} credits` : `${credits}/${required} credits`),
    graduation: { done: 'Every requirement that can be checked is met', not_yet: 'Not enough to graduate yet' },
    groupCredits: (credits, required) => (required === null ? `${credits} cr` : `${credits}/${required} cr`),
    met: 'Met',
    short: (n) => `${n} cr short`,
    completeOption: completeOptionEn,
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
