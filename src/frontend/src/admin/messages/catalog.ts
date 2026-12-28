import { COURSE_CODE_LENGTH } from '../../course-code.js';
import type { Lang } from '../../locale.js';
import type { CourseField } from '../forms.js';

const { min: CODE_MIN, max: CODE_MAX } = COURSE_CODE_LENGTH;

export interface CatalogMessages {
  deleteConfirm: string;
  courseSave: string;
  heading: string;
  find: string;
  add: string;
  notFound: (code: string) => string;
  notACode: string;
  lookupFailed: string;
  importLink: string;
  fields: Record<CourseField, string>;
  blank: string;
  usedIn: string;
  usedInNone: string;
  membership: (program: string, year: number, group: string) => string;
  editLabel: (course: string) => string;
  deleteLabel: (course: string) => string;
  dialogNew: string;
  dialogEdit: (course: string) => string;
  codeHint: string;
  periodsHintNew: string;
  periodsHintEdit: string;
  sharedWarningTitle: string;
  sharedWarningText: (curricula: string) => string;
  created: (course: string) => string;
  saved: (course: string) => string;
  deleted: (course: string) => string;
  noChange: string;
  deleteTitle: (course: string) => string;
  deleteBody: string;
  unlinkFirst: (count: number) => string;
  unlinkFirstBody: (course: string) => string;
  reviewTitle: string;
  reviewChanged: string;
  reviewChanges: string;
  reviewField: string;
  reviewOld: string;
  reviewNew: string;
  reviewAffected: (count: number) => string;
  affected: (program: string, year: number, curriculum: string) => string;
  reviewBack: string;
  reviewConfirm: string;
  rebased: string;
}

export const CATALOG_MESSAGES: Record<Lang, CatalogMessages> = {
  vi: {
    deleteConfirm: 'Xóa học phần',
    courseSave: 'Lưu học phần',
    heading: 'Danh mục học phần dùng chung',
    find: 'Tìm',
    add: 'Thêm học phần',
    notFound: (code) => `Không có học phần ${code} trong danh mục`,
    notACode: `Mã học phần gồm ${CODE_MIN} đến ${CODE_MAX} chữ cái A-Z hoặc chữ số.`,
    lookupFailed: 'Chưa tải được học phần.',
    importLink: 'Nhập học phần từ tệp CSV',
    fields: {
      code: 'Mã học phần',
      nameVi: 'Tên tiếng Việt',
      nameEn: 'Tên tiếng Anh',
      credits: 'Tín chỉ',
      theoryPeriods: 'Tiết lý thuyết (LT)',
      labPeriods: 'Tiết thực hành (TH)',
      exercisePeriods: 'Tiết bài tập (BT)',
      projectPeriods: 'Tiết đồ án (ĐT)',
    },
    blank: 'Để trống',
    usedIn: 'Dùng trong',
    usedInNone: 'Chưa chương trình nào dùng.',
    membership: (program, year, group) => `${program} · Khóa ${year} · ${group}`,
    editLabel: (course) => `Sửa học phần ${course}`,
    deleteLabel: (course) => `Xóa học phần ${course}`,
    dialogNew: 'Học phần mới',
    dialogEdit: (course) => `Sửa học phần ${course}`,
    codeHint: `${CODE_MIN} đến ${CODE_MAX} chữ cái và chữ số. Không đổi được sau khi tạo.`,
    periodsHintNew: 'Ô để trống được lưu là 0.',
    periodsHintEdit: 'Để trống nếu bảng chính thức không ghi.',
    sharedWarningTitle: 'Thay đổi áp dụng cho mọi chương trình dùng học phần này',
    sharedWarningText: (curricula) => `Đang dùng: ${curricula}`,
    created: (course) => `Đã thêm học phần ${course} vào danh mục.`,
    saved: (course) => `Đã lưu học phần ${course}.`,
    deleted: (course) => `Đã xóa học phần ${course} khỏi danh mục.`,
    noChange: 'Không có gì thay đổi.',
    deleteTitle: (course) => `Xóa học phần ${course}?`,
    deleteBody: 'Học phần sẽ mất khỏi danh mục chung.',
    unlinkFirst: (count) => `Bỏ học phần khỏi ${count} nhóm trước`,
    unlinkFirstBody: (course) => `Chỉ xóa được ${course} khi không còn nhóm nào dùng.`,
    reviewTitle: 'Xem lại ảnh hưởng trước khi lưu',
    reviewChanged: 'Học phần vừa được sửa ở nơi khác. Chưa lưu gì. Xem lại rồi xác nhận lần nữa.',
    reviewChanges: 'Thay đổi',
    reviewField: 'Trường',
    reviewOld: 'Hiện tại',
    reviewNew: 'Mới',
    reviewAffected: (count) => `${count} chương trình đào tạo bị ảnh hưởng`,
    affected: (program, year, curriculum) => `${program} · Khóa ${year} (${curriculum})`,
    reviewBack: 'Quay lại sửa',
    reviewConfirm: 'Xác nhận và lưu',
    rebased: 'Học phần vừa được sửa ở nơi khác. Các ô bạn chưa sửa đã theo giá trị mới.',
  },
  en: {
    deleteConfirm: 'Delete course',
    courseSave: 'Save course',
    heading: 'Shared course catalog',
    find: 'Find',
    add: 'Add course',
    notFound: (code) => `The catalog has no course ${code}`,
    notACode: `A course code has ${CODE_MIN} to ${CODE_MAX} letters A-Z or digits.`,
    lookupFailed: 'Could not load the course.',
    importLink: 'Import courses from a CSV file',
    fields: {
      code: 'Course code',
      nameVi: 'Vietnamese name',
      nameEn: 'English name',
      credits: 'Credits',
      theoryPeriods: 'Theory periods (LT)',
      labPeriods: 'Lab periods (TH)',
      exercisePeriods: 'Exercise periods (BT)',
      projectPeriods: 'Project periods (ĐT)',
    },
    blank: 'Blank',
    usedIn: 'Used in',
    usedInNone: 'No curriculum uses it yet.',
    membership: (program, year, group) => `${program} · Cohort ${year} · ${group}`,
    editLabel: (course) => `Edit the course ${course}`,
    deleteLabel: (course) => `Delete the course ${course}`,
    dialogNew: 'New course',
    dialogEdit: (course) => `Edit the course ${course}`,
    codeHint: `${CODE_MIN} to ${CODE_MAX} letters and digits. It cannot change once created.`,
    periodsHintNew: 'An empty box is saved as 0.',
    periodsHintEdit: 'Leave a box empty where the official table is blank.',
    sharedWarningTitle: 'This changes every curriculum that uses the course',
    sharedWarningText: (curricula) => `Used in ${curricula}`,
    created: (course) => `Added the course ${course} to the catalog.`,
    saved: (course) => `Saved the course ${course}.`,
    deleted: (course) => `Deleted the course ${course} from the catalog.`,
    noChange: 'Nothing changed.',
    deleteTitle: (course) => `Delete the course ${course}?`,
    deleteBody: 'It disappears from the shared catalog.',
    unlinkFirst: (count) => (count === 1 ? 'Remove it from its group first' : `Remove it from its ${count} groups first`),
    unlinkFirstBody: (course) => `${course} can be deleted once no group uses it.`,
    reviewTitle: 'Review the impact before saving',
    reviewChanged: 'The course was just changed elsewhere. Nothing was saved. Review it, then confirm again.',
    reviewChanges: 'Changes',
    reviewField: 'Field',
    reviewOld: 'Now',
    reviewNew: 'New',
    reviewAffected: (count) => (count === 1 ? '1 curriculum affected' : `${count} curricula affected`),
    affected: (program, year, curriculum) => `${program} · Cohort ${year} (${curriculum})`,
    reviewBack: 'Back to the form',
    reviewConfirm: 'Confirm and save',
    rebased: 'The course was changed elsewhere. The boxes you did not edit now show the new values.',
  },
};
