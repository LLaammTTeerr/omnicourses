import type { RequirementGroupKind } from '../../curriculum/api.js';
import type { Lang } from '../../locale.js';

const creditCount = (credits: number): string => (credits === 1 ? '1 credit' : `${credits} credits`);

export interface RuleWords {
  earliestChip: (yearOfStudy: number, term: number) => string;
  creditMinimumChip: (credits: number, year: number, term: number) => string;
  internshipChip: string;
  directlyAfterChip: (course: string) => string;
}

export interface CurriculumMessages extends RuleWords {
  courseCount: (count: number) => string;
  termsSavedMany: (count: number) => string;
  termsTitleMany: (count: number) => string;
  fillTerms: string;
  termsMissing: (missing: number, all: number) => string;
  setTerms: string;
  pickedCount: (count: number) => string;
  pickLabel: (course: string) => string;
  pickAll: string;
  noMatch: (query: string) => string;
  clearSearch: string;
  searchCourses: string;
  optionsSave: string;
  registrationSave: string;
  termsSave: string;
  prerequisitesSave: string;
  groupSave: string;
  deleteGroupConfirm: string;
  heading: string;
  program: string;
  cohort: string;
  cohortOption: (year: number) => string;
  programsFailed: string;
  noPrograms: string;
  noCohorts: string;
  loadFailed: string;
  noCurriculum: string;
  groupsTitle: (count: number) => string;
  addGroup: string;
  columns: { group: string; kind: string; credits: string; notes: string; courses: string; actions: string };
  kinds: Record<RequirementGroupKind, string>;
  creditsTotal: (credits: number) => string;
  creditsMin: (credits: number) => string;
  totalsReadOnly: string;
  showMore: string;
  showLess: string;
  noteMoreLabel: (group: string) => string;
  noteLessLabel: (group: string) => string;
  cohortLabel: (program: string, year: number) => string;
  groupLabel: (program: string, year: number, group: string) => string;
  openLabel: (group: string) => string;
  openedLabel: (group: string) => string;
  edit: string;
  editGroupLabel: (group: string) => string;
  deleteGroupLabel: (group: string) => string;
  noGroups: string;
  groupNew: string;
  groupEdit: (group: string) => string;
  groupName: string;
  groupKind: string;
  groupNotes: string;
  groupCreated: (group: string) => string;
  groupSaved: (group: string) => string;
  groupDeleted: (group: string) => string;
  noChange: string;
  deleteGroupTitle: (group: string) => string;
  deleteGroupBody: string;
  emptyGroupFirst: (count: number) => string;
  emptyGroupFirstBody: (group: string) => string;
  coursesIn: (group: string, count: number) => string;
  linkLabel: string;
  linkSubmit: string;
  linkNotFound: string;
  importLink: string;
  linked: (course: string, group: string) => string;
  courseColumns: { code: string; name: string; credits: string; prerequisites: string; terms: string; registration: string; actions: string };
  noPrerequisite: string;
  term: (number: number) => string;
  editPrerequisitesLabel: (course: string) => string;
  editTermsLabel: (course: string) => string;
  unlink: string;
  unlinkLabel: (course: string) => string;
  noCourses: string;
  unlinkTitle: (course: string) => string;
  unlinkBody: (course: string, group: string) => string;
  unlinked: (course: string) => string;
  prerequisitesTitle: (course: string) => string;
  prerequisitesLegend: string;
  stateNotRecorded: string;
  stateNone: string;
  stateList: string;
  prerequisiteCodes: string;
  prerequisiteCodesNeeded: string;
  prerequisitesSaved: (course: string) => string;
  prerequisitesCleared: (course: string) => string;
  termsTitle: (course: string) => string;
  termsLegend: string;
  termsSaved: (course: string) => string;
  termsCleared: (course: string) => string;
  noRegistrationRule: string;
  shortColumns: { prerequisites: string; terms: string; registration: string };
  shortRule: RuleWords;
  editRegistrationLabel: (course: string) => string;
  registrationTitle: (course: string) => string;
  hasEarliest: string;
  earliestLabel: string;
  creditMinimumLabel: string;
  yearOfStudy: string;
  earliestTerm: string;
  hasCreditMinimum: string;
  credits: string;
  fromYear: string;
  fromTerm: string;
  academicYear: (year: number) => string;
  pickYear: string;
  isInternship: string;
  directlyAfterLabel: string;
  registrationSaved: (course: string) => string;
  registrationCleared: (course: string) => string;
  optionsLabel: string;
  noOptions: string;
  option: (number: number, codes: string[]) => string;
  editOptionsLabel: (group: string) => string;
  optionsTitle: (group: string) => string;
  optionsField: string;
  optionsSaved: (group: string) => string;
  optionsCleared: (group: string) => string;
}

export const CURRICULUM_MESSAGES: Record<Lang, CurriculumMessages> = {
  vi: {
    courseCount: (count) => `${count} học phần`,
    termsSavedMany: (count) => `Đã lưu kỳ mở của ${count} học phần.`,
    termsTitleMany: (count) => `Kỳ mở của ${count} học phần`,
    fillTerms: 'Điền',
    termsMissing: (missing, all) => `Thiếu kỳ mở: ${missing}/${all}`,
    setTerms: 'Đặt kỳ mở',
    pickedCount: (count) => `Đã chọn ${count} học phần`,
    pickLabel: (course) => `Chọn ${course}`,
    pickAll: 'Chọn tất cả học phần',
    noMatch: (query) => `Không có học phần nào khớp “${query}”`,
    clearSearch: 'Xóa tìm kiếm',
    searchCourses: 'Tìm trong nhóm',
    optionsSave: 'Lưu phương án',
    registrationSave: 'Lưu điều kiện',
    termsSave: 'Lưu kỳ mở',
    prerequisitesSave: 'Lưu tiên quyết',
    groupSave: 'Lưu nhóm',
    deleteGroupConfirm: 'Xóa nhóm',
    heading: 'Nhóm yêu cầu và học phần của một khóa',
    program: 'Chương trình',
    cohort: 'Khóa',
    cohortOption: (year) => `Khóa ${year}`,
    programsFailed: 'Chưa tải được các chương trình bạn quản trị.',
    noPrograms: 'Bạn chưa quản trị chương trình nào.',
    noCohorts: 'Chương trình này chưa có khóa nào.',
    loadFailed: 'Chưa tải được chương trình đào tạo của khóa này.',
    noCurriculum: 'Khóa này chưa có chương trình đào tạo.',
    groupsTitle: (count) => `${count} nhóm`,
    addGroup: 'Thêm nhóm',
    columns: { group: 'Nhóm', kind: 'Loại', credits: 'Tín chỉ yêu cầu', notes: 'Ghi chú quy tắc', courses: 'Học phần', actions: 'Thao tác' },
    kinds: { compulsory: 'Bắt buộc', elective: 'Tự chọn' },
    creditsTotal: (credits) => `${credits} tín chỉ`,
    creditsMin: (credits) => `Tối thiểu ${credits} tín chỉ`,
    totalsReadOnly: 'Số tín chỉ yêu cầu chưa sửa được ở đây.',
    showMore: 'Xem thêm',
    showLess: 'Thu gọn',
    noteMoreLabel: (group) => `Xem thêm ghi chú quy tắc của nhóm ${group}`,
    noteLessLabel: (group) => `Thu gọn ghi chú quy tắc của nhóm ${group}`,
    cohortLabel: (program, year) => `${program} · Khóa ${year}`,
    groupLabel: (program, year, group) => `nhóm “${group}” (${program} · Khóa ${year})`,
    openLabel: (group) => `Mở nhóm ${group}`,
    openedLabel: (group) => `Đang mở nhóm ${group}`,
    edit: 'Sửa',
    editGroupLabel: (group) => `Sửa nhóm ${group}`,
    deleteGroupLabel: (group) => `Xóa nhóm ${group}`,
    noGroups: 'Khóa này chưa có nhóm yêu cầu nào.',
    groupNew: 'Nhóm yêu cầu mới',
    groupEdit: (group) => `Sửa nhóm ${group}`,
    groupName: 'Tên nhóm',
    groupKind: 'Loại nhóm',
    groupNotes: 'Quy tắc in trong văn bản, chép nguyên văn',
    groupCreated: (group) => `Đã thêm nhóm ${group}.`,
    groupSaved: (group) => `Đã lưu nhóm ${group}.`,
    groupDeleted: (group) => `Đã xóa nhóm ${group}.`,
    noChange: 'Không có gì thay đổi.',
    deleteGroupTitle: (group) => `Xóa nhóm “${group}”?`,
    deleteGroupBody: 'Nhóm sẽ mất khỏi khóa này.',
    emptyGroupFirst: (count) => `Bỏ ${count} học phần khỏi nhóm trước`,
    emptyGroupFirstBody: (group) => `Chỉ xóa được nhóm “${group}” khi nhóm không còn học phần nào.`,
    coursesIn: (group, count) => `${group} · ${count} học phần`,
    linkLabel: 'Mã học phần',
    linkSubmit: 'Thêm học phần',
    linkNotFound: 'Danh mục không có mã này, hoặc nhóm vừa bị xóa. Chưa lưu gì.',
    linked: (course, group) => `Đã thêm ${course} vào nhóm ${group}.`,
    importLink: 'Nhập từ CSV',
    courseColumns: { code: 'Mã', name: 'Tên', credits: 'Tín chỉ', prerequisites: 'Tiên quyết', terms: 'Kỳ mở', registration: 'Điều kiện đăng ký', actions: 'Thao tác' },
    noPrerequisite: 'Không có',
    term: (number) => `HK${number}`,
    editPrerequisitesLabel: (course) => `Sửa tiên quyết của ${course}`,
    editTermsLabel: (course) => `Sửa kỳ mở của ${course}`,
    unlink: 'Bỏ khỏi nhóm',
    unlinkLabel: (course) => `Bỏ ${course} khỏi nhóm`,
    noCourses: 'Nhóm này chưa có học phần nào.',
    unlinkTitle: (course) => `Bỏ ${course} khỏi nhóm này?`,
    unlinkBody: (course, group) => `${course} sẽ rời nhóm “${group}” nhưng vẫn còn trong danh mục và các nhóm khác.`,
    unlinked: (course) => `Đã bỏ ${course} khỏi nhóm.`,
    prerequisitesTitle: (course) => `Tiên quyết của ${course}`,
    prerequisitesLegend: 'Tiên quyết trong khóa này',
    stateNotRecorded: 'Chưa ghi nhận',
    stateNone: 'Không có tiên quyết',
    stateList: 'Có tiên quyết',
    prerequisiteCodes: 'Mã học phần tiên quyết, cần đạt tất cả',
    prerequisiteCodesNeeded: 'Nhập ít nhất một mã, hoặc chọn “Không có tiên quyết”.',
    prerequisitesSaved: (course) => `Đã lưu tiên quyết của ${course}.`,
    prerequisitesCleared: (course) => `Tiên quyết của ${course} trở về “Chưa ghi nhận”.`,
    termsTitle: (course) => `Kỳ mở của ${course}`,
    termsLegend: 'Học kỳ mở',
    termsSaved: (course) => `Đã lưu kỳ mở của ${course}.`,
    termsCleared: (course) => `Kỳ mở của ${course} trở về “Chưa ghi nhận”.`,
    noRegistrationRule: 'Không có',
    shortColumns: { prerequisites: 'Tiên quyết', terms: 'Kỳ mở', registration: 'Điều kiện' },
    shortRule: {
      earliestChip: (yearOfStudy, term) => `Năm ${yearOfStudy} HK${term}`,
      creditMinimumChip: (credits) => `≥ ${credits} tín chỉ`,
      internshipChip: 'Thực tập',
      directlyAfterChip: (course) => `Sau ${course}`,
    },
    earliestChip: (yearOfStudy, term) => `Sớm nhất năm ${yearOfStudy} HK${term}`,
    creditMinimumChip: (credits, year, term) => `Tối thiểu ${credits} tín chỉ tích lũy, từ HK${term} ${year}–${year + 1}`,
    internshipChip: 'Thực tập',
    directlyAfterChip: (course) => `Ngay sau ${course}`,
    editRegistrationLabel: (course) => `Sửa điều kiện đăng ký của ${course}`,
    registrationTitle: (course) => `Điều kiện đăng ký của ${course}`,
    hasEarliest: 'Có học kỳ sớm nhất',
    earliestLabel: 'Học kỳ sớm nhất (năm học thứ, học kỳ)',
    creditMinimumLabel: 'Tín chỉ tích lũy tối thiểu (số tín chỉ, năm học và học kỳ áp dụng)',
    yearOfStudy: 'Năm học thứ',
    earliestTerm: 'Học kỳ',
    hasCreditMinimum: 'Có số tín chỉ tích lũy tối thiểu khi đăng ký',
    credits: 'Số tín chỉ tích lũy tối thiểu',
    fromYear: 'Áp dụng từ năm học',
    fromTerm: 'Áp dụng từ học kỳ',
    academicYear: (year) => `${year}–${year + 1}`,
    pickYear: 'Chọn năm học',
    isInternship: 'Đây là học phần thực tập của khóa',
    directlyAfterLabel: 'Đăng ký ngay học kỳ sau học phần',
    registrationSaved: (course) => `Đã lưu điều kiện đăng ký của ${course}.`,
    registrationCleared: (course) => `${course} không còn điều kiện đăng ký.`,
    optionsLabel: 'Phương án',
    noOptions: 'Không có phương án',
    option: (number, codes) => `${number}: ${codes.join(' + ')}`,
    editOptionsLabel: (group) => `Sửa các phương án của nhóm ${group}`,
    optionsTitle: (group) => `Phương án của nhóm ${group}`,
    optionsField: 'Mỗi dòng một phương án',
    optionsSaved: (group) => `Đã lưu các phương án của nhóm ${group}.`,
    optionsCleared: (group) => `Nhóm ${group} không còn phương án nào.`,
  },
  en: {
    courseCount: (count) => (count === 1 ? '1 course' : `${count} courses`),
    termsSavedMany: (count) => `Saved the offering terms of ${count === 1 ? '1 course' : `${count} courses`}.`,
    termsTitleMany: (count) => `Offering terms of ${count === 1 ? '1 course' : `${count} courses`}`,
    fillTerms: 'Fill in',
    termsMissing: (missing, all) => `Offering terms missing: ${missing} of ${all}`,
    setTerms: 'Set offering terms',
    pickedCount: (count) => (count === 1 ? '1 course selected' : `${count} courses selected`),
    pickLabel: (course) => `Select ${course}`,
    pickAll: 'Select all courses',
    noMatch: (query) => `No course matches “${query}”`,
    clearSearch: 'Clear search',
    searchCourses: 'Search this group',
    optionsSave: 'Save options',
    registrationSave: 'Save registration rule',
    termsSave: 'Save offering terms',
    prerequisitesSave: 'Save prerequisites',
    groupSave: 'Save group',
    deleteGroupConfirm: 'Delete group',
    heading: 'Requirement groups and courses of one cohort',
    program: 'Program',
    cohort: 'Cohort',
    cohortOption: (year) => `Cohort ${year}`,
    programsFailed: 'Could not load the programs you administer.',
    noPrograms: 'You do not administer any program.',
    noCohorts: 'This program has no cohort yet.',
    loadFailed: 'Could not load the curriculum of this cohort.',
    noCurriculum: 'This cohort has no curriculum yet.',
    groupsTitle: (count) => (count === 1 ? '1 group' : `${count} groups`),
    addGroup: 'Add group',
    columns: { group: 'Group', kind: 'Kind', credits: 'Credits required', notes: 'Rule notes', courses: 'Courses', actions: 'Actions' },
    kinds: { compulsory: 'Compulsory', elective: 'Elective' },
    creditsTotal: creditCount,
    creditsMin: (credits) => `At least ${creditCount(credits)}`,
    totalsReadOnly: 'Required credits cannot be changed here yet.',
    showMore: 'Show more',
    showLess: 'Show less',
    noteMoreLabel: (group) => `Show more of the rule notes of the group ${group}`,
    noteLessLabel: (group) => `Show less of the rule notes of the group ${group}`,
    cohortLabel: (program, year) => `${program} · Cohort ${year}`,
    groupLabel: (program, year, group) => `the group “${group}” (${program} · Cohort ${year})`,
    openLabel: (group) => `Open the group ${group}`,
    openedLabel: (group) => `Open now: the group ${group}`,
    edit: 'Edit',
    editGroupLabel: (group) => `Edit the group ${group}`,
    deleteGroupLabel: (group) => `Delete the group ${group}`,
    noGroups: 'This cohort has no requirement group yet.',
    groupNew: 'New requirement group',
    groupEdit: (group) => `Edit the group ${group}`,
    groupName: 'Group name',
    groupKind: 'Kind of group',
    groupNotes: 'Printed rule, word for word',
    groupCreated: (group) => `Added the group ${group}.`,
    groupSaved: (group) => `Saved the group ${group}.`,
    groupDeleted: (group) => `Deleted the group ${group}.`,
    noChange: 'Nothing changed.',
    deleteGroupTitle: (group) => `Delete the group “${group}”?`,
    deleteGroupBody: 'It disappears from this cohort.',
    emptyGroupFirst: (count) => (count === 1 ? 'Remove its course first' : `Remove its ${count} courses first`),
    emptyGroupFirstBody: (group) => `The group “${group}” can be deleted once it has no courses.`,
    coursesIn: (group, count) => `${group} · ${count === 1 ? '1 course' : `${count} courses`}`,
    linkLabel: 'Course code',
    linkSubmit: 'Add course to group',
    linkNotFound: 'The catalog has no such code, or this group was just deleted. Nothing was saved.',
    linked: (course, group) => `Added ${course} to the group ${group}.`,
    importLink: 'Import from CSV',
    courseColumns: { code: 'Code', name: 'Name', credits: 'Cr', prerequisites: 'Prerequisites', terms: 'Offering terms', registration: 'Registration rule', actions: 'Actions' },
    noPrerequisite: 'None',
    term: (number) => `Term ${number}`,
    editPrerequisitesLabel: (course) => `Edit the prerequisites of ${course}`,
    editTermsLabel: (course) => `Edit the offering terms of ${course}`,
    unlink: 'Remove from group',
    unlinkLabel: (course) => `Remove ${course} from the group`,
    noCourses: 'This group has no course yet.',
    unlinkTitle: (course) => `Remove ${course} from this group?`,
    unlinkBody: (course, group) => `${course} leaves the group “${group}”. It stays in the catalog and in its other groups.`,
    unlinked: (course) => `Removed ${course} from the group.`,
    prerequisitesTitle: (course) => `Prerequisites of ${course}`,
    prerequisitesLegend: 'Prerequisites in this cohort',
    stateNotRecorded: 'Not recorded',
    stateNone: 'No prerequisite',
    stateList: 'Has prerequisites',
    prerequisiteCodes: 'Prerequisite course codes, all required',
    prerequisiteCodesNeeded: 'Enter at least one code, or choose “No prerequisite”.',
    prerequisitesSaved: (course) => `Saved the prerequisites of ${course}.`,
    prerequisitesCleared: (course) => `The prerequisites of ${course} are back to “Not recorded”.`,
    termsTitle: (course) => `Offering terms of ${course}`,
    termsLegend: 'Terms offered',
    termsSaved: (course) => `Saved the offering terms of ${course}.`,
    termsCleared: (course) => `The offering terms of ${course} are back to “Not recorded”.`,
    noRegistrationRule: 'None',
    shortColumns: { prerequisites: 'Prereqs', terms: 'Offered', registration: 'Rule' },
    shortRule: {
      earliestChip: (yearOfStudy, term) => `Year ${yearOfStudy} T${term}`,
      creditMinimumChip: (credits) => `≥ ${creditCount(credits)}`,
      internshipChip: 'Internship',
      directlyAfterChip: (course) => `After ${course}`,
    },
    earliestChip: (yearOfStudy, term) => `Year ${yearOfStudy} term ${term} at the earliest`,
    creditMinimumChip: (credits, year, term) => `At least ${credits} accumulated ${credits === 1 ? 'credit' : 'credits'}, from ${year}–${year + 1} term ${term}`,
    internshipChip: 'Internship',
    directlyAfterChip: (course) => `Right after ${course}`,
    editRegistrationLabel: (course) => `Edit the registration rule of ${course}`,
    registrationTitle: (course) => `Registration rule of ${course}`,
    hasEarliest: 'There is an earliest term',
    earliestLabel: 'The earliest term (year of study, term)',
    creditMinimumLabel: 'The credit minimum (credits, academic year and term it applies from)',
    yearOfStudy: 'Year of study',
    earliestTerm: 'Term',
    hasCreditMinimum: 'There is a minimum of accumulated credits to register',
    credits: 'Minimum accumulated credits',
    fromYear: 'Applies from the academic year',
    fromTerm: 'Applies from the term',
    academicYear: (year) => `${year}–${year + 1}`,
    pickYear: 'Pick a year',
    isInternship: 'This course is the internship of the cohort',
    directlyAfterLabel: 'Registered in the term right after',
    registrationSaved: (course) => `Saved the registration rule of ${course}.`,
    registrationCleared: (course) => `${course} has no registration rule any more.`,
    optionsLabel: 'Options',
    noOptions: 'No options',
    option: (number, codes) => `${number}: ${codes.join(' + ')}`,
    editOptionsLabel: (group) => `Edit the options of the group ${group}`,
    optionsTitle: (group) => `Options of the group ${group}`,
    optionsField: 'One option per line',
    optionsSaved: (group) => `Saved the options of the group ${group}.`,
    optionsCleared: (group) => `The group ${group} has no options any more.`,
  },
};
