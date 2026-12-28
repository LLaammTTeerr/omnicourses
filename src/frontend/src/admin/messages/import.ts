import type { Lang } from '../../locale.js';
import type { ImportFileType } from '../api.js';
import { MAX_MIB, maxAllRecords, maxRecords } from './shared.js';

export interface ImportMessages {
  heading: string;
  typeLegend: string;
  types: Record<ImportFileType, string>;
  target: string;
  programsFailed: string;
  noPrograms: string;
  noCohort: string;
  template: string;
  copyHeader: string;
  headerCopied: string;
  headerNotCopied: string;
  downloadTemplate: string;
  file: string;
  fileHint: string;
  notUtf8: string;
  sampleRows: string;
  notCsv: string;
  unreadable: string;
  tooBig: (size: string) => string;
  tooMany: (count: number) => string;
  tooManyInAll: (count: number) => string;
  preview: string;
  previewing: string;
  previewFailed: string;
  previewTitle: string;
  summary: (inserts: number, updates: number, noOps: number) => string;
  errorsTitle: (count: number) => string;
  errorsNote: string;
  errorsInEnglish: string;
  errorColumns: { record: string; field: string; message: string };
  wholeRecord: string;
  rowsTitle: (count: number) => string;
  columns: { record: string; action: string; code: string; name: string; credits: string; changes: string; group: string; course: string };
  actions: { insert: string; update: string; no_op: string };
  change: (field: string, from: string, to: string) => string;
  affectedTitle: (count: number) => string;
  nothingToSave: string;
  confirm: string;
  cancel: string;
  cancelled: string;
  saved: (inserts: number, updates: number) => string;
  reviewChanged: string;
}

export const IMPORT_MESSAGES: Record<Lang, ImportMessages> = {
  vi: {
    heading: 'Nhập từ tệp CSV',
    typeLegend: 'Loại tệp',
    types: { catalog_courses: 'Danh mục học phần', group_links: 'Học phần của các nhóm' },
    target: 'Nhập vào',
    programsFailed: 'Chưa tải được các chương trình bạn quản trị.',
    noPrograms: 'Bạn chưa quản trị chương trình nào.',
    noCohort: 'Chương trình này chưa có khóa nào để nhập vào.',
    template: 'Dòng đầu của tệp',
    copyHeader: 'Chép tiêu đề',
    headerCopied: 'Đã chép tiêu đề.',
    headerNotCopied: 'Chưa chép được. Tiêu đề đã được chọn: bấm Ctrl+C để chép.',
    downloadTemplate: 'Tải tệp mẫu',
    file: 'Thả tệp CSV vào đây hoặc chọn tệp',
    fileHint: `CSV UTF-8, tối đa ${MAX_MIB}`,
    notUtf8: 'Tệp này không phải văn bản UTF-8. Lưu lại tệp dưới dạng “CSV UTF-8” rồi chọn lại. Chưa gửi gì.',
    sampleRows: 'Tệp vẫn còn các dòng ví dụ (ZZ101, ZZ102). Xóa chúng rồi chọn lại tệp.',
    notCsv: 'Đây không phải tệp CSV. Hãy chọn tệp có đuôi .csv.',
    unreadable: 'Chưa đọc được tệp này. Chọn lại tệp. Chưa gửi gì.',
    tooBig: (size) => `Tệp nặng ${size}, quá ${MAX_MIB}. Chia thành nhiều tệp nhỏ hơn. Chưa gửi gì.`,
    tooMany: (count) => `Tệp có ${count} bản ghi, quá ${maxRecords('vi')}. Chia thành nhiều tệp nhỏ hơn. Chưa gửi gì.`,
    tooManyInAll: (count) => `Tệp có ${count} bản ghi, kể cả bản ghi trống, quá ${maxAllRecords('vi')}. Xóa các bản ghi trống, như các dòng chỉ có dấu phẩy hoặc dấu cách. Chưa gửi gì.`,
    preview: 'Xem trước',
    previewing: 'Đang xem trước…',
    previewFailed: 'Chưa xem trước được: máy chủ không trả lời. Thử lại.',
    previewTitle: 'Xem trước',
    summary: (inserts, updates, noOps) => `${inserts} thêm mới · ${updates} cập nhật · ${noOps} không đổi`,
    errorsTitle: (count) => `Tệp có ${count} lỗi. Chưa lưu gì: sửa tệp rồi chọn lại.`,
    errorsNote: 'Dòng tiêu đề là bản ghi 1.',
    errorsInEnglish: 'Lời báo lỗi do máy chủ viết bằng tiếng Anh.',
    errorColumns: { record: 'Bản ghi', field: 'Cột', message: 'Lỗi' },
    wholeRecord: 'Cả bản ghi',
    rowsTitle: (count) => `${count} bản ghi hợp lệ`,
    columns: { record: 'Bản ghi', action: 'Sẽ làm', code: 'Mã', name: 'Tên', credits: 'TC', changes: 'Thay đổi', group: 'Nhóm', course: 'Học phần' },
    actions: { insert: 'Thêm mới', update: 'Cập nhật', no_op: 'Không đổi' },
    change: (field, from, to) => `${field}: ${from} → ${to}`,
    affectedTitle: (count) => `${count} chương trình đào tạo sẽ đổi theo`,
    nothingToSave: 'Tệp giống hệt dữ liệu đã lưu.',
    confirm: 'Lưu tệp',
    cancel: 'Bỏ tệp',
    cancelled: 'Đã bỏ tệp. Chưa lưu gì.',
    saved: (inserts, updates) => `Đã lưu tệp: ${inserts} thêm mới, ${updates} cập nhật.`,
    reviewChanged: 'Dữ liệu đã đổi từ lúc xem trước. Chưa lưu gì. Xem bản mới dưới đây rồi lưu lần nữa.',
  },
  en: {
    heading: 'Import from a CSV file',
    typeLegend: 'File type',
    types: { catalog_courses: 'Course catalog', group_links: 'Courses of the groups' },
    target: 'Import into',
    programsFailed: 'Could not load the programs you administer.',
    noPrograms: 'You administer no program yet.',
    noCohort: 'This program has no cohort to import into yet.',
    template: 'First line of the file',
    copyHeader: 'Copy the header',
    headerCopied: 'Copied the header.',
    headerNotCopied: 'Could not copy it. The header is selected: press Ctrl+C to copy it.',
    downloadTemplate: 'Download a template',
    file: 'Drop a CSV file here or choose one',
    fileHint: `UTF-8 CSV, up to ${MAX_MIB}`,
    notUtf8: 'This file is not UTF-8 text. Save it again as “CSV UTF-8”, then choose it again. Nothing was sent.',
    sampleRows: 'The file still has the example rows (ZZ101, ZZ102). Delete them and choose the file again.',
    notCsv: 'This is not a CSV file. Choose a file that ends in .csv.',
    unreadable: 'Could not read this file. Choose it again. Nothing was sent.',
    tooBig: (size) => `The file is ${size}, over ${MAX_MIB}. Split it into smaller files. Nothing was sent.`,
    tooMany: (count) => `The file has ${count} records, over ${maxRecords('en')}. Split it into smaller files. Nothing was sent.`,
    tooManyInAll: (count) => `The file has ${count} records, empty ones included, over ${maxAllRecords('en')}. Delete the empty records, such as lines of only commas or spaces. Nothing was sent.`,
    preview: 'Preview',
    previewing: 'Previewing…',
    previewFailed: 'Could not preview: the server did not answer. Try again.',
    previewTitle: 'Preview',
    summary: (inserts, updates, noOps) => `${inserts} new · ${updates} changed · ${noOps} unchanged`,
    errorsTitle: (count) => (count === 1 ? 'The file has 1 error. Nothing was saved: correct the file, then choose it again.' : `The file has ${count} errors. Nothing was saved: correct the file, then choose it again.`),
    errorsNote: 'The header is record 1.',
    errorsInEnglish: 'The server writes the error messages.',
    errorColumns: { record: 'Record', field: 'Column', message: 'Error' },
    wholeRecord: 'Whole record',
    rowsTitle: (count) => (count === 1 ? '1 valid record' : `${count} valid records`),
    columns: { record: 'Record', action: 'Will', code: 'Code', name: 'Name', credits: 'Credits', changes: 'Changes', group: 'Group', course: 'Course' },
    actions: { insert: 'Add', update: 'Change', no_op: 'Unchanged' },
    change: (field, from, to) => `${field}: ${from} → ${to}`,
    affectedTitle: (count) => (count === 1 ? '1 curriculum changes with it' : `${count} curricula change with it`),
    nothingToSave: 'The file matches the saved data.',
    confirm: 'Save the file',
    cancel: 'Drop the file',
    cancelled: 'Dropped the file. Nothing was saved.',
    saved: (inserts, updates) => `Saved the file: ${inserts} new, ${updates} changed.`,
    reviewChanged: 'The data changed since the preview. Nothing was saved. Review the new preview below, then save again.',
  },
};
