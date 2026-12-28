import type { Lang } from '../../locale.js';
import type { CohortField, ProgramField } from '../forms.js';

export interface ProgramMessages {
  cohortSave: string;
  programSave: string;
  programsTitle: string;
  addProgram: string;
  editProgramLabel: (program: string) => string;
  programNew: string;
  programEdit: (program: string) => string;
  fields: Record<ProgramField, string>;
  codeHint: string;
  programNotHere: string;
  programCreated: (program: string) => string;
  programSaved: (program: string) => string;
  duplicateProgramCode: string;
  programLoadFailed: string;
  addCohort: string;
  editCohortLabel: (year: number) => string;
  cohortNew: (program: string) => string;
  cohortEdit: (program: string, year: number) => string;
  cohortFields: Record<CohortField, string>;
  offeredHint: string;
  identityFixed: string;
  cohortNotHere: string;
  cohortCreated: (year: string) => string;
  cohortSaved: (year: number) => string;
  duplicateCohortCode: string;
  cohortLoadFailed: string;
  noChange: string;
}

export const PROGRAMS_MESSAGES: Record<Lang, ProgramMessages> = {
  vi: {
    cohortSave: 'Lưu khóa',
    programSave: 'Lưu chương trình',
    programsTitle: 'Chương trình',
    addProgram: 'Thêm chương trình',
    editProgramLabel: (program) => `Sửa chương trình ${program}`,
    programNew: 'Chương trình mới',
    programEdit: (program) => `Sửa chương trình ${program}`,
    fields: { code: 'Mã chương trình', nameVi: 'Tên tiếng Việt', nameEn: 'Tên tiếng Anh', faculty: 'Khoa quản lý' },
    codeHint: 'Không đổi được sau khi tạo.',
    programNotHere: 'Loại hình đào tạo chưa nhập được ở đây.',
    programCreated: (program) => `Đã tạo chương trình ${program}. Chưa có ai quản trị, hãy cấp quyền cho người phụ trách.`,
    programSaved: (program) => `Đã lưu chương trình ${program}.`,
    duplicateProgramCode: 'Đã có chương trình mang mã này. Chưa lưu gì.',
    programLoadFailed: 'Chưa tải được thông tin của chương trình. Thử lại.',
    addCohort: 'Thêm khóa',
    editCohortLabel: (year) => `Sửa khóa ${year}`,
    cohortNew: (program) => `Khóa mới của ${program}`,
    cohortEdit: (program, year) => `Sửa khóa ${year} của ${program}`,
    cohortFields: { cohortYear: 'Năm vào học', code: 'Mã chương trình đào tạo của khóa', nameVi: 'Tên tiếng Việt', nameEn: 'Tên tiếng Anh', language: 'Ngôn ngữ giảng dạy', offered: 'Mở cho sinh viên' },
    offeredHint: 'Sinh viên chọn được khóa này ngay. Chỉ bật khi đã nhập xong chương trình đào tạo.',
    identityFixed: 'Năm vào học và mã không đổi được sau khi tạo.',
    cohortNotHere: 'Tổng số tín chỉ của khóa chưa nhập được ở đây.',
    cohortCreated: (year) => `Đã thêm khóa ${year}.`,
    cohortSaved: (year) => `Đã lưu khóa ${year}.`,
    duplicateCohortCode: 'Đã có chương trình đào tạo mang mã này. Chưa lưu gì.',
    cohortLoadFailed: 'Chưa tải được thông tin của khóa. Thử lại.',
    noChange: 'Không có gì thay đổi.',
  },
  en: {
    cohortSave: 'Save cohort',
    programSave: 'Save program',
    programsTitle: 'Programs',
    addProgram: 'Add a program',
    editProgramLabel: (program) => `Edit the program ${program}`,
    programNew: 'New program',
    programEdit: (program) => `Edit the program ${program}`,
    fields: { code: 'Program code', nameVi: 'Vietnamese name', nameEn: 'English name', faculty: 'Faculty' },
    codeHint: 'It cannot change after it is created.',
    programNotHere: 'The training type cannot be entered here yet.',
    programCreated: (program) => `Created the program ${program}. Nobody administers it yet, so grant someone the permission.`,
    programSaved: (program) => `Saved the program ${program}.`,
    duplicateProgramCode: 'A program has this code already. Nothing was saved.',
    programLoadFailed: 'Could not load the details of the program. Try again.',
    addCohort: 'Add a cohort',
    editCohortLabel: (year) => `Edit the cohort ${year}`,
    cohortNew: (program) => `New cohort of ${program}`,
    cohortEdit: (program, year) => `Edit the cohort ${year} of ${program}`,
    cohortFields: { cohortYear: 'Year of entry', code: "Code of the cohort's curriculum", nameVi: 'Vietnamese name', nameEn: 'English name', language: 'Language of instruction', offered: 'Offered to students' },
    offeredHint: 'Students can pick this cohort at once. Turn it on only when its curriculum is complete.',
    identityFixed: 'The year of entry and the code cannot change after it is created.',
    cohortNotHere: 'The credit total of the cohort cannot be entered here yet.',
    cohortCreated: (year) => `Added the cohort ${year}.`,
    cohortSaved: (year) => `Saved the cohort ${year}.`,
    duplicateCohortCode: 'A curriculum has this code already. Nothing was saved.',
    cohortLoadFailed: 'Could not load the details of the cohort. Try again.',
    noChange: 'Nothing changed.',
  },
};
