import { LANGUAGES, type Lang } from '../../locale.js';
import { BYTES_PER_MIB, IMPORT_MAX_ALL_RECORDS, IMPORT_MAX_BYTES, IMPORT_MAX_RECORDS, SIGNED_OUT_BODY_MAX_KIB } from '../api.js';
import type { FieldErrorValues } from '../api.js';
import type { ConflictCode, ImportRowRule, PatternField, Reference, WordedRule } from '../errors.js';
import type { PermissionKind } from '../grants.js';
import type { AdminSection } from '../sections.js';

export const MAX_MIB = `${IMPORT_MAX_BYTES / BYTES_PER_MIB} MiB`;
const inLanguage = (count: number) => (lang: Lang) => count.toLocaleString(LANGUAGES[lang].tag);
export const maxRecords = inLanguage(IMPORT_MAX_RECORDS);
export const maxAllRecords = inLanguage(IMPORT_MAX_ALL_RECORDS);

const academicYearSpan = (year = 0) => `${year}–${year + 1}`;

type RuleWording = (subject: string, values: FieldErrorValues, each: boolean) => string;

export interface SharedMessages {
  title: string;
  lead: string;
  sections: string;
  sectionNames: Record<AdminSection['id'], string>;
  permissions: Record<PermissionKind, string>;
  yourPermissions: string;
  programGrant: (program: string) => string;
  loading: string;
  grantsFailed: string;
  reload: string;
  noPermissionTitle: string;
  noPermissionText: string;
  noPermissionHow: string;
  openSettings: string;
  sectionDenied: (permission: string) => string;
  refused: (permission: string | null) => string;
  refusedKept: string;
  refusedReload: string;
  stale: string;
  earlier: (where: string, outcome: string) => string;
  save: string;
  saving: string;
  cancel: string;
  close: string;
  notRecorded: string;
  anyOf: (names: string[]) => string;
  importRowError: (record: number, field: string | null, message: string) => string;
  eachValueOf: (label: string) => string;
  fieldRules: Record<WordedRule, RuleWording>;
  importRules: Record<ImportRowRule, (values: FieldErrorValues) => string>;
  patterns: Record<PatternField, (subject: string) => string>;
  problem: {
    validation: string;
    serverAnswered: string;
    cycle: (cycle: string[]) => string;
    permission: (permission: string | null) => string;
    deletionPending: string;
    notFound: string;
    conflict: Record<ConflictCode, string>;
    savedNow: (value: string) => string;
    impact: string;
    file: string;
    reviewChanged: string;
    tooLarge: string;
    compressed: string;
    rateLimited: string;
    refused: (status: number) => string;
    confirmed: string;
    notApplied: string;
    unknown: string;
  };
  reference: (reference: Reference) => string;
}

type ReferenceOf<K extends Reference['kind']> = Extract<Reference, { kind: K }>;
type ReferenceWording = { [K in Reference['kind']]: (reference: ReferenceOf<K>) => string };
type UseWording = Record<ReferenceOf<'count'>['what'], (count: number) => string>;

const wordedBy =
  (wording: ReferenceWording) =>
  <K extends Reference['kind']>(reference: ReferenceOf<K>): string =>
    wording[reference.kind as K](reference);

const VI_USES: UseWording = {
  prerequisite_lists: (count) => `${count} chương trình đào tạo đã ghi nhận tiên quyết của học phần này`,
  required_by: (count) => `${count} học phần cần học phần này làm tiên quyết`,
  offering_terms: (count) => `${count} dòng kỳ mở ghi học phần này`,
  transcript_rows: (count) => `${count} dòng bảng điểm ghi học phần này`,
  plans: (count) => `${count} vị trí trong lộ trình đã lưu đặt học phần này`,
  registration_rules: (count) => `${count} dòng điều kiện đăng ký ghi học phần này`,
  group_options: (count) => `${count} dòng phương án của nhóm ghi học phần này`,
  followed_by: (count) => `${count} điều kiện đăng ký yêu cầu một học phần ngay học kỳ sau học phần này`,
};

const VI_REFERENCES: ReferenceWording = {
  requires: ({ course, needs }) => `${course} cần ${needs} làm tiên quyết`,
  own_prerequisites: ({ course }) => `tiên quyết của ${course} đã được ghi nhận`,
  own_terms: ({ course }) => `kỳ mở của ${course} đã được ghi nhận`,
  own_registration_rules: ({ course }) => `điều kiện đăng ký của ${course} đã được ghi nhận`,
  group_option: ({ course }) => `một phương án của nhóm có học phần ${course}`,
  followed_by: ({ course, after }) => `${course} phải đăng ký ngay học kỳ sau ${after}`,
  internship: ({ course }) => `${course} đang là học phần thực tập của khóa`,
  links: ({ course }) => `nhóm còn học phần ${course}`,
  linked_in: ({ curriculum }) => `chương trình đào tạo ${curriculum} còn dùng học phần này`,
  count: ({ what, count }) => VI_USES[what](count),
  group_plans: ({ count }) => (count === null ? 'có lộ trình đã lưu đang dùng nhóm này' : `${count} lộ trình đã lưu đang dùng nhóm này`),
  group_overflows: ({ count }) => (count === null ? 'có quy tắc chuyển tín chỉ dư nhắc đến nhóm này' : `${count} quy tắc chuyển tín chỉ dư nhắc đến nhóm này`),
  group_combined_minimums: ({ count }) => (count === null ? 'có quy tắc tín chỉ tối thiểu chung nhắc đến nhóm này' : `${count} quy tắc tín chỉ tối thiểu chung nhắc đến nhóm này`),
  counting_rule: ({ course }) => `học phần ${course} có quy tắc tính điểm hoặc tín chỉ riêng`,
  other: ({ text }) => text,
};

const EN_USES: UseWording = {
  prerequisite_lists: (count) => `${count} ${count === 1 ? 'curriculum records' : 'curricula record'} the prerequisites of this course`,
  required_by: (count) => `${count} ${count === 1 ? 'course requires' : 'courses require'} this course`,
  offering_terms: (count) => `${count} offering-term ${count === 1 ? 'row names' : 'rows name'} this course`,
  transcript_rows: (count) => `${count} transcript ${count === 1 ? 'row names' : 'rows name'} this course`,
  plans: (count) => `${count} ${count === 1 ? 'place in a saved plan holds' : 'places in saved plans hold'} this course`,
  registration_rules: (count) => `${count} registration-rule ${count === 1 ? 'row names' : 'rows name'} this course`,
  group_options: (count) => `${count} group-option ${count === 1 ? 'row names' : 'rows name'} this course`,
  followed_by: (count) => `${count} registration ${count === 1 ? 'rule places' : 'rules place'} a course in the term right after this course`,
};

const EN_REFERENCES: ReferenceWording = {
  requires: ({ course, needs }) => `${course} requires ${needs}`,
  own_prerequisites: ({ course }) => `the prerequisites of ${course} are recorded`,
  own_terms: ({ course }) => `the offering terms of ${course} are recorded`,
  own_registration_rules: ({ course }) => `the registration rules of ${course} are recorded`,
  group_option: ({ course }) => `an option of the group names the course ${course}`,
  followed_by: ({ course, after }) => `${course} is registered in the term right after ${after}`,
  internship: ({ course }) => `${course} is the internship of the cohort`,
  links: ({ course }) => `the group still has the course ${course}`,
  linked_in: ({ curriculum }) => `the curriculum ${curriculum} still uses this course`,
  count: ({ what, count }) => EN_USES[what](count),
  group_plans: ({ count }) => (count === null ? 'saved plans use this group' : `${count} ${count === 1 ? 'saved plan uses' : 'saved plans use'} this group`),
  group_overflows: ({ count }) => (count === null ? 'overflow rules name this group' : `${count} overflow ${count === 1 ? 'rule names' : 'rules name'} this group`),
  group_combined_minimums: ({ count }) => (count === null ? 'combined-minimum rules name this group' : `${count} combined-minimum ${count === 1 ? 'rule names' : 'rules name'} this group`),
  counting_rule: ({ course }) => `the course ${course} has its own GPA or credit-counting rule`,
  other: ({ text }) => text,
};

export const SHARED_MESSAGES: Record<Lang, SharedMessages> = {
  vi: {
    title: 'Quản trị',
    lead: 'Nhập và sửa chương trình đào tạo theo văn bản chính thức của trường. Dữ liệu do người nhập và kiểm tra, không do AI trích xuất.',
    sections: 'Mục quản trị',
    sectionNames: { curriculum: 'Nhóm yêu cầu', calendar: 'Lịch năm học', catalog: 'Danh mục học phần', import: 'Nhập CSV', access: 'Phân quyền' },
    permissions: { program_admin: 'Quản trị chương trình', catalog_maintainer: 'Quản lý danh mục học phần', access_manager: 'Quản lý phân quyền' },
    yourPermissions: 'Quyền của bạn',
    programGrant: (program) => `Quản trị chương trình · ${program}`,
    loading: 'Đang tải…',
    grantsFailed: 'Chưa kiểm tra được quyền quản trị của bạn.',
    reload: 'Tải lại dữ liệu',
    noPermissionTitle: 'Bạn không có quyền quản trị',
    noPermissionText: 'Trang này dành cho người quản trị chương trình, người quản lý danh mục học phần và người quản lý phân quyền. Tài khoản của bạn chưa được cấp quyền nào trong số đó.',
    noPermissionHow: 'Nếu bạn cần quyền, hãy gửi mã người dùng của bạn (ở trang Cài đặt) cho người quản lý phân quyền.',
    openSettings: 'Mở Cài đặt',
    sectionDenied: (permission) => `Mục này cần quyền “${permission}”. Tài khoản của bạn không có quyền đó.`,
    refused: (permission) =>
      permission ? `Lần lưu vừa rồi bị từ chối: thao tác đó cần quyền “${permission}”, mà tài khoản của bạn không có. Chưa lưu gì.` : 'Lần lưu vừa rồi bị từ chối vì tài khoản của bạn không có quyền làm thao tác đó. Chưa lưu gì.',
    refusedKept: 'Trang này được giữ nguyên để bạn chép lại những gì đã nhập.',
    refusedReload: 'Tải lại theo quyền hiện tại',
    stale: 'Chưa tải lại được dữ liệu đã lưu. Những gì đang hiện có thể đã cũ. Tải lại trước khi sửa tiếp.',
    earlier: (where, outcome) => `Về thao tác vừa gửi cho ${where}: ${outcome}`,
    save: 'Lưu',
    saving: 'Đang lưu…',
    cancel: 'Hủy',
    close: 'Đóng',
    notRecorded: 'Chưa ghi nhận',
    anyOf: (names) => names.join('” hoặc “'),
    importRowError: (record, field, message) => `Bản ghi ${record}${field ? `, cột ${field}` : ''}: ${message}`,
    eachValueOf: (label) => `Mỗi giá trị của ${label}`,
    fieldRules: {
      isString: (subject) => `${subject} phải là văn bản`,
      isNotEmpty: (subject) => `${subject} không được để trống`,
      maxCodePoints: (subject, { max }) => `${subject} dài tối đa ${max} ký tự`,
      noNullCharacter: (subject) => `${subject} không được chứa ký tự null (U+0000)`,
      isInt: (subject) => `${subject} phải là số nguyên`,
      min: (subject, { min }) => `${subject} phải từ ${min} trở lên`,
      max: (subject, { max }) => `${subject} không được lớn hơn ${max}`,
      storableInteger: (subject, { max }) => `${subject} không được lớn hơn ${max}`,
      isIn: (subject, { allowed }, each) => `${subject} phải ${each ? 'thuộc' : 'là một trong các giá trị'}: ${(allowed ?? []).join(', ')}`,
      isArray: (subject) => `${subject} phải là một danh sách`,
      arrayMaxSize: (subject, { max }) => `${subject} chỉ được có tối đa ${max} mục`,
      arrayNotEmpty: (subject) => `${subject} cần ít nhất một mục`,
      arrayUnique: (subject) => `${subject} không được có giá trị lặp lại`,
      isUrl: (subject) => `${subject} phải là địa chỉ https://`,
      isCalendarDate: (subject) => `${subject} phải là ngày theo định dạng YYYY-MM-DD`,
      whitelistValidation: (subject) => `Máy chủ không nhận trường ${subject}`,
      isUuid: (subject) => `${subject} phải là một mã UUID`,
      isCourseCode: (subject, { value }) => `${subject}: “${value}” không phải là mã học phần (chữ A-Z và chữ số, dài 2 đến 20 ký tự)`,
      prerequisiteRepeated: (subject, { codes }) => `${subject} có học phần bị lặp lại: ${(codes ?? []).join(', ')}`,
      prerequisiteOutsideCurriculum: (subject, { codes }) => `${subject} có học phần không thuộc khóa này: ${(codes ?? []).join(', ')}. Hãy gắn học phần vào một nhóm trước`,
      optionCourseRepeated: (subject, { codes }) => `${subject}: một phương án có học phần bị lặp lại: ${(codes ?? []).join(', ')}`,
      optionCourseOutsideGroup: (subject, { codes }) => `${subject} có học phần chưa gắn vào nhóm này: ${(codes ?? []).join(', ')}. Hãy gắn học phần vào nhóm trước`,
      directlyAfterItself: (subject) => `${subject}: một học phần không thể đăng ký ngay sau chính nó`,
      directlyAfterOutsideCurriculum: (subject, { codes }) => `${subject}: ${(codes ?? []).join(', ')} không thuộc khóa này. Hãy gắn học phần vào một nhóm trước`,
      directlyAfterLoop: (subject, { codes }) => `${subject}: ${(codes ?? []).join(' → ')} tạo thành vòng lặp, học phần nào cũng phải đăng ký ngay sau một học phần khác`,
      minimumOnCompulsoryGroup: (subject) => `Nhóm bắt buộc lưu tổng tín chỉ cố định, không lưu mức tối thiểu, nên ${subject} phải để trống`,
      fixedTotalOnElectiveGroup: (subject) => `Nhóm tự chọn lưu mức tín chỉ tối thiểu, không lưu tổng cố định, nên ${subject} phải để trống`,
      endsBeforeStart: (subject, { value, against }) => `${subject} (${value}) không được sớm hơn ngày bắt đầu (${against})`,
      startsOutsideAcademicYear: (subject, { value, academicYear }) => `${subject} (${value}) nằm ngoài năm học ${academicYearSpan(academicYear)}`,
      toBeforeFrom: (subject, { value, against }) => `${subject} (${value}) không được sớm hơn ngày đầu của khoảng lọc (${against})`,
    },
    importRules: {
      csvHeader: ({ allowed }) => `Dòng tiêu đề phải đúng là: ${(allowed ?? []).join(',')}`,
      csvClosingQuote: () => 'Có ký tự đứng sau dấu ngoặc kép đóng; một trường trong ngoặc kép kết thúc ở dấu phẩy hoặc ở cuối dòng',
      csvOpeningQuote: () => 'Có dấu ngoặc kép bên trong một trường không đặt trong ngoặc kép; hãy đặt cả trường trong ngoặc kép và viết mỗi dấu ngoặc kép bên trong thành hai dấu',
      csvQuoteNotClosed: () => 'Một trường trong ngoặc kép của bản ghi này không được đóng; tệp kết thúc khi vẫn ở trong trường đó',
      csvMalformed: () => 'Tệp CSV sai định dạng ở đây',
      fieldCount: ({ count, expected }) => `Bản ghi có ${count} cột, nhưng mẫu yêu cầu ${expected} cột.`,
      duplicateCourse: ({ codes, record }) => `${(codes ?? []).join(', ')} đã có ở bản ghi ${record}; mỗi học phần chỉ ghi một lần trong tệp`,
      duplicateLink: ({ codes, record }) => `Học phần ${(codes ?? []).join(', ')} đã được gắn vào nhóm này ở bản ghi ${record}. Mỗi cặp nhóm và học phần chỉ được ghi một lần trong tệp.`,
      unknownGroup: ({ value }) => `Khóa này không có nhóm yêu cầu nào tên “${value}”; tệp không tạo nhóm mới`,
      notInCatalog: ({ codes }) => `Danh mục chưa có học phần mã ${(codes ?? []).join(', ')}; người quản lý danh mục cần thêm trước`,
    },
    patterns: {
      code: (subject) => `${subject} chỉ gồm chữ A-Z và chữ số, các phần nối với nhau bằng một dấu gạch ngang (ví dụ ZZ-PROG-2024)`,
      sourceUrl: (subject) => `${subject} phải bắt đầu bằng https://`,
    },
    problem: {
      validation: 'Máy chủ từ chối giá trị đã nhập. Chưa lưu gì.',
      serverAnswered: 'Máy chủ trả lời:',
      cycle: (cycle) => `Vòng tiên quyết: ${cycle.join(' → ')}. Mỗi học phần trong vòng cần học phần đứng sau nó, nên không học phần nào học được. Chưa lưu gì.`,
      permission: (permission) => (permission ? `Thao tác này cần quyền “${permission}”. Tài khoản của bạn không có quyền đó. Chưa lưu gì.` : 'Tài khoản của bạn không có quyền làm thao tác này. Chưa lưu gì.'),
      deletionPending: 'Tài khoản của bạn đang chờ xóa nên không quản trị được. Chưa lưu gì.',
      notFound: 'Không tìm thấy mục này. Có thể nó đã bị xóa, hoặc không thuộc chương trình này. Chưa lưu gì.',
      savedNow: (value) => `Bản đã lưu: ${value}`,
      conflict: {
        list_changed: 'Người khác vừa sửa mục này. Bấm Lưu lần nữa để ghi đè.',
        duplicate_name: 'Khóa này đã có một nhóm yêu cầu cùng tên. Chưa lưu gì.',
        duplicate_code: 'Danh mục đã có học phần mang mã này. Chưa lưu gì.',
        duplicate_cohort: 'Chương trình này đã có khóa của năm này. Chưa lưu gì.',
        duplicate_internship: 'Khóa này đã ghi nhận một học phần thực tập khác. Mỗi khóa chỉ có một học phần thực tập. Chưa lưu gì. Bỏ đánh dấu ở học phần sau trước:',
        referenced_item: 'Chưa gỡ được vì còn chỗ đang dùng mục này. Chưa đổi gì. Gỡ các chỗ sau trước:',
        last_access_manager: 'Đây là người quản lý phân quyền cuối cùng còn hoạt động. Cấp quyền này cho người khác trước khi thu hồi. Chưa đổi gì.',
        recipient_deletion_pending: 'Tài khoản đó đang chờ xóa nên không nhận quyền được. Chưa cấp gì.',
      },
      impact: 'Học phần này dùng chung cho nhiều chương trình đào tạo, nên cần xem lại ảnh hưởng trước khi lưu. Chưa lưu gì.',
      file: 'Máy chủ không đọc được tệp này. Chưa lưu gì. Sửa tệp theo các lỗi sau:',
      reviewChanged: 'Tệp, hoặc dữ liệu đã lưu, đã đổi từ lúc xem trước. Chưa lưu gì. Xem trước lại rồi xác nhận lần nữa.',
      tooLarge: `Yêu cầu vượt giới hạn kích thước của máy chủ. Một tệp CSV được tối đa ${MAX_MIB} và ${maxRecords('vi')} bản ghi khi tài khoản có quyền nhập loại tệp đó; nếu không, một yêu cầu chỉ được tối đa ${SIGNED_OUT_BODY_MAX_KIB} KiB. Chia tệp thành nhiều tệp nhỏ hơn. Chưa lưu gì.`,
      compressed: 'Máy chủ không nhận yêu cầu đã nén. Chưa lưu gì.',
      rateLimited: 'Quá nhiều yêu cầu. Đợi một phút rồi thử lại. Chưa lưu gì.',
      refused: (status) => `Máy chủ từ chối yêu cầu (mã ${status}). Chưa lưu gì.`,
      confirmed: 'Máy chủ không trả lời yêu cầu lưu, nên OmniCourse đã tải lại dữ liệu đã lưu. Dữ liệu đã lưu có thay đổi này.',
      notApplied: 'Máy chủ không trả lời yêu cầu lưu, nên OmniCourse đã tải lại dữ liệu đã lưu. Dữ liệu đã lưu chưa có thay đổi này. Kiểm tra lại, rồi lưu lần nữa nếu cần.',
      unknown: 'Máy chủ không trả lời, và OmniCourse cũng chưa tải lại được dữ liệu đã lưu. Chưa rõ thay đổi đã được lưu hay chưa. Hãy tải lại dữ liệu trước khi thử lại.',
    },
    reference: wordedBy(VI_REFERENCES),
  },
  en: {
    title: 'Administration',
    lead: "Enter and correct curricula from the school's official documents. People enter and check the data; no AI extracts it.",
    sections: 'Administration sections',
    sectionNames: { curriculum: 'Requirement groups', calendar: 'School calendar', catalog: 'Course catalog', import: 'CSV import', access: 'Access' },
    permissions: { program_admin: 'Program administrator', catalog_maintainer: 'Catalog maintainer', access_manager: 'Access manager' },
    yourPermissions: 'Your permissions',
    programGrant: (program) => `Program administrator · ${program}`,
    loading: 'Loading…',
    grantsFailed: 'Could not check your administration permissions.',
    reload: 'Reload the data',
    noPermissionTitle: 'You have no administration permission',
    noPermissionText: 'This page is for program administrators, catalog maintainers and access managers. Your account holds none of those permissions.',
    noPermissionHow: 'If you need one, give your user ID (on the Settings page) to an access manager.',
    openSettings: 'Open Settings',
    sectionDenied: (permission) => `This section needs the “${permission}” permission. Your account does not hold it.`,
    refused: (permission) =>
      permission ? `The last save was refused: it needs the “${permission}” permission, which your account does not hold. Nothing was saved.` : 'The last save was refused, because your account may not do that. Nothing was saved.',
    refusedKept: 'This page is kept as it was, so that you can copy what you entered.',
    refusedReload: 'Reload with my current permissions',
    stale: 'Could not reload the saved data. What is shown may be out of date. Reload before you edit again.',
    earlier: (where, outcome) => `About the change just sent for ${where}: ${outcome}`,
    save: 'Save',
    saving: 'Saving…',
    cancel: 'Cancel',
    close: 'Close',
    notRecorded: 'Not recorded',
    anyOf: (names) => names.join('” or “'),
    importRowError: (record, field, message) => `Record ${record}${field ? `, column ${field}` : ''}: ${message}`,
    eachValueOf: (label) => `Each value of ${label}`,
    fieldRules: {
      isString: (subject) => `${subject} must be text`,
      isNotEmpty: (subject) => `${subject} must not be empty`,
      maxCodePoints: (subject, { max }) => `${subject} may have at most ${max} characters`,
      noNullCharacter: (subject) => `${subject} must not contain a null character (U+0000)`,
      isInt: (subject) => `${subject} must be a whole number`,
      min: (subject, { min }) => `${subject} must be at least ${min}`,
      max: (subject, { max }) => `${subject} must be at most ${max}`,
      storableInteger: (subject, { max }) => `${subject} must be at most ${max}`,
      isIn: (subject, { allowed }) => `${subject} must be one of: ${(allowed ?? []).join(', ')}`,
      isArray: (subject) => `${subject} must be a list`,
      arrayMaxSize: (subject, { max }) => `${subject} may have at most ${max} items`,
      arrayNotEmpty: (subject) => `${subject} needs at least one item`,
      arrayUnique: (subject) => `${subject} must not repeat a value`,
      isUrl: (subject) => `${subject} must be an https:// link`,
      isCalendarDate: (subject) => `${subject} must be a date written YYYY-MM-DD`,
      whitelistValidation: (subject) => `The server does not accept the field ${subject}`,
      isUuid: (subject) => `${subject} must be a UUID`,
      isCourseCode: (subject, { value }) => `${subject}: “${value}” is not a course code (letters A-Z and digits, 2 to 20)`,
      prerequisiteRepeated: (subject, { codes }) => `${subject} lists a course more than once: ${(codes ?? []).join(', ')}`,
      prerequisiteOutsideCurriculum: (subject, { codes }) => `${subject} has courses that are not in this curriculum: ${(codes ?? []).join(', ')}. Link them to a group first`,
      optionCourseRepeated: (subject, { codes }) => `${subject}: an option lists a course more than once: ${(codes ?? []).join(', ')}`,
      optionCourseOutsideGroup: (subject, { codes }) => `${subject} has courses that this group does not link: ${(codes ?? []).join(', ')}. Link them to the group first`,
      directlyAfterItself: (subject) => `${subject}: a course cannot be registered right after itself`,
      directlyAfterOutsideCurriculum: (subject, { codes }) => `${subject}: ${(codes ?? []).join(', ')} is not a course of this cohort. Link it to a group first`,
      directlyAfterLoop: (subject, { codes }) => `${subject}: ${(codes ?? []).join(' → ')} would make a loop, each course registered right after another`,
      minimumOnCompulsoryGroup: (subject) => `A compulsory group stores a fixed credit total, not a minimum, so ${subject} must stay empty`,
      fixedTotalOnElectiveGroup: (subject) => `An elective group stores a minimum of credits, not a fixed total, so ${subject} must stay empty`,
      endsBeforeStart: (subject, { value, against }) => `${subject} (${value}) must not be before the first day (${against})`,
      startsOutsideAcademicYear: (subject, { value, academicYear }) => `${subject} (${value}) is outside the academic year ${academicYearSpan(academicYear)}`,
      toBeforeFrom: (subject, { value, against }) => `${subject} (${value}) must not be before the first day of the range (${against})`,
    },
    importRules: {
      csvHeader: ({ allowed }) => `The header must be exactly: ${(allowed ?? []).join(',')}`,
      csvClosingQuote: () => 'Text follows a closing quote; a quoted field ends at the comma or at the end of the line',
      csvOpeningQuote: () => 'A quote appears inside an unquoted field; quote the whole field and double each quote inside it',
      csvQuoteNotClosed: () => 'A quoted field of this record is never closed; the file ends inside it',
      csvMalformed: () => 'The CSV is malformed here',
      fieldCount: ({ count, expected }) => `Has ${count} fields; the template has ${expected}`,
      duplicateCourse: ({ codes, record }) => `${(codes ?? []).join(', ')} is in record ${record} already; a file names a course once`,
      duplicateLink: ({ codes, record }) => `This group and ${(codes ?? []).join(', ')} are in record ${record} already; a file names a link once`,
      unknownGroup: ({ value }) => `No requirement group of this cohort is named “${value}”; a file does not create groups`,
      notInCatalog: ({ codes }) => `No catalog course has the code ${(codes ?? []).join(', ')}; a catalog maintainer adds it first`,
    },
    patterns: {
      code: (subject) => `${subject} must be letters A-Z and digits, in parts joined by single hyphens (for example ZZ-PROG-2024)`,
      sourceUrl: (subject) => `${subject} must start with https://`,
    },
    problem: {
      validation: 'The server refused the values entered. Nothing was saved.',
      serverAnswered: 'The server answered:',
      cycle: (cycle) => `Prerequisite cycle: ${cycle.join(' → ')}. Each course in the cycle requires the next one, so none of them could be taken. Nothing was saved.`,
      permission: (permission) => (permission ? `This needs the “${permission}” permission. Your account does not hold it. Nothing was saved.` : 'Your account may not do this. Nothing was saved.'),
      deletionPending: 'Your account is waiting for deletion, so it cannot administer. Nothing was saved.',
      notFound: 'This item was not found. It may have been deleted, or it is not part of this program. Nothing was saved.',
      savedNow: (value) => `Saved now: ${value}`,
      conflict: {
        list_changed: 'Someone else changed this. Save again to replace it.',
        duplicate_name: 'This cohort already has a requirement group with this name. Nothing was saved.',
        duplicate_code: 'The catalog already has a course with this code. Nothing was saved.',
        duplicate_cohort: 'This program has a cohort of this year already. Nothing was saved.',
        duplicate_internship: 'This cohort records another course as its internship, and a cohort has one at most. Nothing was saved. Clear the mark on this course first:',
        referenced_item: 'This cannot be removed while something still uses it. Nothing was changed. Clear these first:',
        last_access_manager: 'This is the last active access manager. Grant the permission to someone else before you revoke it. Nothing was changed.',
        recipient_deletion_pending: 'That account is waiting for deletion, so it cannot receive a permission. Nothing was granted.',
      },
      impact: 'Several curricula share this course, so its impact must be reviewed before saving. Nothing was saved.',
      file: 'The server could not read this file. Nothing was saved. Correct the file at these places:',
      reviewChanged: 'The file or the saved data changed since the preview. Nothing was saved. Preview it again, then confirm again.',
      tooLarge: `The request is over a size limit of the server. A CSV file may have up to ${MAX_MIB} and ${maxRecords('en')} records when your account may import that type of file; otherwise a request may have only up to ${SIGNED_OUT_BODY_MAX_KIB} KiB. Split the file into smaller files. Nothing was saved.`,
      compressed: 'The server does not accept a compressed request. Nothing was saved.',
      rateLimited: 'Too many requests. Wait a minute, then try again. Nothing was saved.',
      refused: (status) => `The server refused the request (status ${status}). Nothing was saved.`,
      confirmed: 'The server did not answer the save, so OmniCourse reloaded the saved data. The saved data has this change.',
      notApplied: 'The server did not answer the save, so OmniCourse reloaded the saved data. The saved data does not have this change. Check it, then save again if needed.',
      unknown: 'The server did not answer, and OmniCourse could not reload the saved data either. It is not known whether the change was saved. Reload the data before you try again.',
    },
    reference: wordedBy(EN_REFERENCES),
  },
};
