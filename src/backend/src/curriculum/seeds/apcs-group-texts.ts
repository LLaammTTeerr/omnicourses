import type { CurriculumSeed, PrintedGroup } from './seed-types.js';

type GroupText = Pick<PrintedGroup, 'name' | 'name_en' | 'official_notes' | 'official_notes_en'>;

const CS_BLOCK_NOTES_VI =
  '(tổng khối (A): 56 tín chỉ). Sinh viên cần tích lũy tối thiểu 56 tín chỉ thuộc khối kiến thức Khoa học máy tính (A). ' +
  'Sinh viên có thể dùng số tín chỉ dư thuộc (A) cho (C). Sinh viên chọn học 16 tín chỉ trong các học phần tự chọn (TC) của khối.';
const CS_BLOCK_NOTES_EN =
  '(block (A) total: 56 credits). Students must accumulate at least 56 credits in the Computer Science (A) block. ' +
  'Credits above that in (A) may count toward (C). Students choose 16 credits among the elective (TC) courses of the block.';

export const APCS_GROUP_TEXTS = {
  csCompulsory: {
    name: 'Khoa học máy tính (A) - Kiến thức bắt buộc',
    name_en: 'Computer Science (A): compulsory',
    official_notes: `Các học phần BB của khối Khoa học máy tính (A) ${CS_BLOCK_NOTES_VI}`,
    official_notes_en: `Compulsory (BB) courses of the Computer Science (A) block ${CS_BLOCK_NOTES_EN}`,
  },
  csElective: {
    name: 'Khoa học máy tính (A) - Kiến thức tự chọn',
    name_en: 'Computer Science (A): elective',
    official_notes: `Các học phần TC của khối Khoa học máy tính (A) ${CS_BLOCK_NOTES_VI}`,
    official_notes_en: `Elective (TC) courses of the Computer Science (A) block ${CS_BLOCK_NOTES_EN}`,
  },
  nonCs: {
    name: 'Kiến thức ngoài Khoa học máy tính',
    name_en: 'Non-Computer Science',
    official_notes:
      'Không kể các học phần Thể dục và Giáo dục quốc phòng – An ninh. ' +
      'Các học phần BAA00021, BAA00022, BAA00030 bắt buộc phải đạt nhưng không tính vào 163 tín chỉ ' +
      'của chương trình đào tạo và không tính điểm vào điểm trung bình.',
    official_notes_en:
      'Physical Education and National Defence and Security Education courses are not included. ' +
      'BAA00021, BAA00022 and BAA00030 must be passed, but they do not count toward the 163 credits ' +
      'of the curriculum or toward the grade point average.',
  },
  math: {
    name: 'Toán học - Kiến thức bắt buộc',
    name_en: 'Mathematics',
    official_notes: '4 học phần',
    official_notes_en: '4 courses',
  },
  physics: {
    name: 'Vật lý',
    name_en: 'Physics',
    official_notes: '3 học phần',
    official_notes_en: '3 courses',
  },
  mathElective: {
    name: 'Toán học (B) - Kiến thức tự chọn',
    name_en: 'Elective Mathematics (B)',
    official_notes: 'Sinh viên cần tích lũy ít nhất 8 tín chỉ tự chọn Toán học (B) (tương đương với 02 học phần). ' + 'Sinh viên chỉ cần bảo đảm tổng các phần (B) + (C) ít nhất 43 tín chỉ.',
    official_notes_en: 'Students must accumulate at least 8 elective credits in Mathematics (B) (2 courses). ' + 'Students only need (B) + (C) to total at least 43 credits.',
  },
  csLaterElective: {
    name: 'Khoa học máy tính (C) - Kiến thức tự chọn',
    name_en: 'Elective Computer Science (C)',
    official_notes: 'Sinh viên cần tích lũy tín chỉ tự chọn Khoa học máy tính (C) để tổng số tín chỉ thuộc (B) và (C) ' + 'đạt tối thiểu 43 tín chỉ. Bảng cấu trúc ghi ≈ 35 tín chỉ.',
    official_notes_en: 'Students accumulate elective credits in Computer Science (C) so that (B) and (C) together reach ' + 'at least 43 credits. The structure table prints ≈ 35 credits.',
  },
  graduation: {
    name: 'Kiến thức tốt nghiệp',
    name_en: 'Graduation',
    official_notes:
      'Kiến thức tốt nghiệp chiếm 10 tín chỉ. Sinh viên có thể hoàn tất kiến thức tốt nghiệp theo một trong hai ' +
      'hình thức Khóa luận tốt nghiệp hoặc Đồ án tốt nghiệp thực tế. Nếu thực hiện Đồ án tốt nghiệp thực tế: ' +
      '(i) sinh viên phải đảm bảo thực hiện cả hai học phần CS469 và CS470; (ii) trong trường hợp đã thực hiện ' +
      'CS469 và không tiếp tục thực hiện CS470, số tín chỉ của học phần CS469 không được công nhận; (iii) nếu ' +
      'sinh viên không hoàn thành CS469 sẽ không được tiếp tục thực hiện CS470.',
    official_notes_en:
      'Graduation is worth 10 credits. Students complete it in one of two ways: a Thesis or a Capstone Project. ' +
      'With the Capstone Project: (i) students must take both CS469 and CS470; (ii) if a student takes CS469 and ' +
      'does not go on to CS470, the credits of CS469 are not recognised; (iii) a student who does not complete ' +
      'CS469 may not go on to CS470.',
  },
} as const satisfies Record<string, GroupText>;

export const APCS_PROGRAM: CurriculumSeed['program'] = {
  code: 'APCS',
  name_vi: 'Cử nhân ngành Khoa học máy tính - Chương trình Tiên tiến',
  name_en: 'Bachelor of Computer Science - Advanced Program',
  faculty: null,
  training_type: 'advanced',
  page: 1,
};

export const apcsCurriculumNameEn = (cohortYear: number): string => `Curriculum - Advanced Program in Computer Science - ${cohortYear} cohort`;
