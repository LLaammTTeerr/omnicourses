import type { Lang } from '../locale.js';
import { termName } from '../terms.js';
import type { Term, TranscriptResult } from './api.js';
import type { PasteReason } from './paste.js';
import type { Problem } from './rows.js';

interface TranscriptMessages {
  title: string;
  guides: string;
  replaceText: string;
  edit: string;
  undo: string;
  leaveTitle: string;
  leaveStay: string;
  leaveDiscard: string;
  loadFailed: string;
  rowsCount: (rows: number) => string;
  credits: (credits: string) => string;
  toFix: (rows: number) => string;
  ready: string;
  unchanged: string;
  diffAdded: (count: number) => string;
  diffChanged: (count: number) => string;
  diffRemoved: (count: number) => string;
  openPaste: string;
  cancelChanges: string;
  addRow: string;
  save: string;
  saving: string;
  saved: (rows: number) => string;
  saveRefused: string;
  saveTooLarge: string;
  saveFailed: string;
  changedElsewhere: string;
  review: string;
  empty: string;
  full: string;
  columns: { term: string; courseCode: string; courseName: string; credits: string; result: string; grade: string; remove: string };
  term: (year: number, n: Term['number']) => string;
  results: Record<TranscriptResult, string>;
  pickResult: string;
  rowLabel: (n: number, code: string) => string;
  fieldLabel: (field: string, row: string) => string;
  removeRow: (row: string) => string;
  needsFix: string;
  notInCurriculum: string;
  outside: string;
  otherAttempt: (term: string) => string;
  termAverage: string;
  problems: Record<Problem, string>;
  removed: (code: string) => string;
  noGrade: string;
  pasteTitle: string;
  pasteLabel: string;
  pastePlaceholder: string;
  pasteHint: string;
  pasteParsedCount: (rows: number) => string;
  pasteErrorCount: (errors: number) => string;
  pasteFixFirst: string;
  pastePreviewLabel: string;
  pasteOverLimit: string;
  pasteLineError: (line: number, reason: string) => string;
  pasteReasons: Record<PasteReason, string>;
  pasteCancel: string;
  pasteReplace: string;
  pasteAppend: (rows: number) => string;
}

export const TRANSCRIPT_MESSAGES: Record<Lang, TranscriptMessages> = {
  vi: {
    title: 'Bảng điểm',
    guides: 'Hướng dẫn thủ tục',
    replaceText: 'Lưu sẽ thay toàn bộ bảng điểm cũ.',
    edit: 'Sửa',
    undo: 'Hoàn tác',
    leaveTitle: 'Bỏ các thay đổi chưa lưu?',
    leaveStay: 'Ở lại',
    leaveDiscard: 'Bỏ và rời trang',
    loadFailed: 'Chưa tải được bảng điểm.',
    rowsCount: (rows) => `${rows} môn`,
    credits: (credits) => `${credits} TC`,
    toFix: (rows) => `${rows} môn cần sửa`,
    ready: 'chưa lưu',
    unchanged: 'chưa có thay đổi',
    diffAdded: (count) => `+${count} thêm`,
    diffChanged: (count) => `~${count} sửa`,
    diffRemoved: (count) => `-${count} xóa`,
    openPaste: 'Dán bảng điểm',
    cancelChanges: 'Hủy thay đổi',
    addRow: 'Thêm dòng',
    save: 'Lưu bảng điểm',
    saving: 'Đang lưu…',
    saved: (rows) => `Đã lưu ${rows} môn.`,
    saveRefused: 'Chưa lưu được: có môn chưa hợp lệ. Hãy kiểm tra lại bảng.',
    saveTooLarge: 'Bảng điểm quá lớn nên chưa lưu được. Hãy rút ngắn tên môn rồi lưu lại.',
    saveFailed: 'Chưa lưu được. Các dòng vẫn còn ở đây; hãy thử lại.',
    changedElsewhere: 'Chưa lưu gì: bảng điểm đã được thay đổi ở nơi khác. Lưu lại để thay bản đó, hoặc hủy thay đổi để xem bản đó.',
    review: 'Môn học',
    empty: 'Chưa có môn nào',
    full: 'Bảng điểm có tối đa 300 dòng.',
    columns: { term: 'Học kỳ', courseCode: 'Mã môn', courseName: 'Tên môn', credits: 'TC', result: 'Kết quả', grade: 'Điểm (thang 10)', remove: 'Xóa' },
    term: (year, number) => termName({ year, number }, 'vi'),
    results: { graded: 'Có điểm', in_progress: 'Đang học', exempt: 'Miễn', pass: 'Đạt', fail: 'Chưa đạt' },
    pickResult: 'Chọn kết quả',
    rowLabel: (n, code) => `dòng ${n}${code ? ` (${code})` : ''}`,
    fieldLabel: (field, row) => `${field}, ${row}`,
    removeRow: (row) => `Xóa ${row}`,
    needsFix: 'Cần sửa:',
    notInCurriculum: 'Không tính: ngoài chương trình',
    outside: 'Ngoài chương trình',
    otherAttempt: (term) => `Lần học khác: ${term}`,
    termAverage: 'ĐTB',
    problems: { term: 'học kỳ', courseCode: 'mã môn (2–20 chữ hoặc số)', courseName: 'tên môn (tối đa 255 ký tự)', credits: 'số TC (0–30)', result: 'kết quả', grade: 'điểm (0–10, tối đa một chữ số thập phân)' },
    removed: (code) => (code ? `Đã xóa ${code}` : 'Đã xóa dòng trống'),
    noGrade: 'Không có điểm',
    pasteTitle: 'Dán bảng điểm',
    pasteLabel: 'Bảng điểm từ cổng sinh viên hoặc Excel',
    pastePlaceholder: 'HK1 2024-2025\tCSC10001\tNhập môn lập trình\t4\t8,5',
    pasteHint: 'Chưa đọc được file PDF.',
    pasteParsedCount: (rows) => `Đọc được ${rows} môn`,
    pasteErrorCount: (errors) => `${errors} dòng lỗi`,
    pasteFixFirst: 'Sửa hoặc xóa các dòng này',
    pastePreviewLabel: 'Các môn đọc được',
    pasteOverLimit: 'Bảng điểm có tối đa 300 dòng.',
    pasteLineError: (line, reason) => `Dòng ${line}: ${reason}`,
    pasteReasons: {
      columns: 'cần 5 đến 7 cột',
      term: 'học kỳ không hợp lệ (ví dụ: 2024-1 hoặc HK1 2024-2025)',
      courseCode: 'mã môn không hợp lệ (2–20 chữ hoặc số)',
      courseName: 'tên môn trống hoặc quá 255 ký tự',
      credits: 'số tín chỉ không hợp lệ (0–30)',
      result: 'không hiểu kết quả',
      grade: 'điểm không hợp lệ (0–10, tối đa một chữ số thập phân)',
    },
    pasteCancel: 'Đóng',
    pasteReplace: 'Thay bảng hiện có',
    pasteAppend: (rows) => (rows ? `Thêm ${rows} môn` : 'Thêm'),
  },
  en: {
    title: 'Transcript',
    guides: 'School task guides',
    replaceText: 'Saving replaces everything you saved before.',
    edit: 'Edit',
    undo: 'Undo',
    leaveTitle: 'Discard your unsaved changes?',
    leaveStay: 'Stay',
    leaveDiscard: 'Discard and leave',
    loadFailed: 'Could not load your transcript.',
    rowsCount: (rows) => `${rows} course${rows === 1 ? '' : 's'}`,
    credits: (credits) => `${credits} cr`,
    toFix: (rows) => `${rows} to fix`,
    ready: 'not saved yet',
    unchanged: 'no changes',
    diffAdded: (count) => `+${count} added`,
    diffChanged: (count) => `~${count} changed`,
    diffRemoved: (count) => `-${count} removed`,
    openPaste: 'Paste grades table',
    cancelChanges: 'Cancel changes',
    addRow: 'Add row',
    save: 'Save transcript',
    saving: 'Saving…',
    saved: (rows) => `Saved ${rows} course${rows === 1 ? '' : 's'}.`,
    saveRefused: 'Nothing was saved: one of the rows is not valid. Check the table.',
    saveTooLarge: 'Your transcript is too large to save. Shorten the course names, then save again.',
    saveFailed: 'Could not save. Your rows are still here; try again.',
    changedElsewhere: 'Nothing was saved: your transcript was changed somewhere else. Save again to replace that version, or cancel your changes to see it.',
    review: 'Courses',
    empty: 'No courses yet',
    full: 'A transcript has at most 300 rows.',
    columns: { term: 'Term', courseCode: 'Code', courseName: 'Course', credits: 'Credits', result: 'Result', grade: 'Grade (out of 10)', remove: 'Remove' },
    term: (year, number) => termName({ year, number }, 'en'),
    results: { graded: 'Graded', in_progress: 'In progress', exempt: 'Exempt', pass: 'Pass', fail: 'Failed' },
    pickResult: 'Pick a result',
    rowLabel: (n, code) => `row ${n}${code ? ` (${code})` : ''}`,
    fieldLabel: (field, row) => `${field}, ${row}`,
    removeRow: (row) => `Remove ${row}`,
    needsFix: 'Fix:',
    notInCurriculum: 'Will not count: outside your curriculum',
    outside: 'Outside curriculum',
    otherAttempt: (term) => `Other attempt: ${term}`,
    termAverage: 'Average',
    problems: { term: 'term', courseCode: 'code (2–20 letters or digits)', courseName: 'course name (at most 255 characters)', credits: 'credits (0–30)', result: 'result', grade: 'grade (0–10, at most one decimal)' },
    removed: (code) => (code ? `Removed ${code}` : 'Removed the empty row'),
    noGrade: 'No grade',
    pasteTitle: 'Paste grades table',
    pasteLabel: 'Grades table text',
    pastePlaceholder: '2024-1\tCSC10001\tIntroduction to Programming\t4\t8.5',
    pasteHint: 'PDF files cannot be read yet.',
    pasteParsedCount: (rows) => `Found ${rows} course${rows === 1 ? '' : 's'}`,
    pasteErrorCount: (errors) => `${errors} line${errors === 1 ? '' : 's'} with errors`,
    pasteFixFirst: 'Fix or remove these lines',
    pastePreviewLabel: 'Courses found',
    pasteOverLimit: 'A transcript has at most 300 rows.',
    pasteLineError: (line, reason) => `Line ${line}: ${reason}`,
    pasteReasons: {
      columns: 'needs 5 to 7 columns',
      term: 'invalid term (for example 2024-1 or HK1 2024-2025)',
      courseCode: 'invalid course code (2–20 letters or digits)',
      courseName: 'blank or over-255-character course name',
      credits: 'invalid credits (0–30)',
      result: 'unknown result',
      grade: 'invalid grade (0–10, at most one decimal)',
    },
    pasteCancel: 'Cancel',
    pasteReplace: 'Replace current courses',
    pasteAppend: (rows) => (rows ? `Add ${rows} course${rows === 1 ? '' : 's'}` : 'Add'),
  },
};
