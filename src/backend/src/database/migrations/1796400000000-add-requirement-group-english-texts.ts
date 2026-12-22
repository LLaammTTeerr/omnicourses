import { MigrationInterface, QueryRunner } from 'typeorm';

const APCS_PROGRAM_CODE = 'APCS';
const APCS_PROGRAM_NAME_EN = 'Bachelor of Computer Science - Advanced Program';
const APCS_CURRICULUM_NAMES_EN: Readonly<Record<number, string>> = {
  2024: 'Curriculum - Advanced Program in Computer Science - 2024 cohort',
  2025: 'Curriculum - Advanced Program in Computer Science - 2025 cohort',
};
const RENAMED_COHORTS = Object.keys(APCS_CURRICULUM_NAMES_EN).map(Number);

export const APCS_GROUPS_RENAMED_TO_2026_NAMES = [
  {
    before: 'Kiến thức Computer Science (A): bắt buộc',
    name: 'Khoa học máy tính (A) - Kiến thức bắt buộc',
    nameEn: 'Computer Science (A): compulsory',
    notes:
      'Các học phần BB của khối Khoa học máy tính (A) (tổng khối (A): 56 tín chỉ). Sinh viên cần tích lũy tối thiểu 56 tín chỉ thuộc khối kiến thức Khoa học máy tính (A). Sinh viên có thể dùng số tín chỉ dư thuộc (A) cho (C). Sinh viên chọn học 16 tín chỉ trong các học phần tự chọn (TC) của khối.',
    notesEn:
      'Compulsory (BB) courses of the Computer Science (A) block (block (A) total: 56 credits). Students must accumulate at least 56 credits in the Computer Science (A) block. Credits above that in (A) may count toward (C). Students choose 16 credits among the elective (TC) courses of the block.',
  },
  {
    before: 'Kiến thức Computer Science (A): tự chọn',
    name: 'Khoa học máy tính (A) - Kiến thức tự chọn',
    nameEn: 'Computer Science (A): elective',
    notes:
      'Các học phần TC của khối Khoa học máy tính (A) (tổng khối (A): 56 tín chỉ). Sinh viên cần tích lũy tối thiểu 56 tín chỉ thuộc khối kiến thức Khoa học máy tính (A). Sinh viên có thể dùng số tín chỉ dư thuộc (A) cho (C). Sinh viên chọn học 16 tín chỉ trong các học phần tự chọn (TC) của khối.',
    notesEn:
      'Elective (TC) courses of the Computer Science (A) block (block (A) total: 56 credits). Students must accumulate at least 56 credits in the Computer Science (A) block. Credits above that in (A) may count toward (C). Students choose 16 credits among the elective (TC) courses of the block.',
  },
  {
    before: 'Kiến thức Non Computer Science',
    name: 'Kiến thức ngoài Khoa học máy tính',
    nameEn: 'Non-Computer Science',
    notes:
      'Không kể các học phần Thể dục và Giáo dục quốc phòng – An ninh. Các học phần BAA00021, BAA00022, BAA00030 bắt buộc phải đạt nhưng không tính vào 163 tín chỉ của chương trình đào tạo và không tính điểm vào điểm trung bình.',
    notesEn:
      'Physical Education and National Defence and Security Education courses are not included. BAA00021, BAA00022 and BAA00030 must be passed, but they do not count toward the 163 credits of the curriculum or toward the grade point average.',
  },
  {
    before: 'Kiến thức Math',
    name: 'Toán học - Kiến thức bắt buộc',
    nameEn: 'Mathematics',
    notes: '4 học phần',
    notesEn: '4 courses',
  },
  {
    before: 'Kiến thức Physics',
    name: 'Vật lý',
    nameEn: 'Physics',
    notes: '3 học phần',
    notesEn: '3 courses',
  },
  {
    before: 'Tự chọn Math (B)',
    name: 'Toán học (B) - Kiến thức tự chọn',
    nameEn: 'Elective Mathematics (B)',
    notes: 'Sinh viên cần tích lũy ít nhất 8 tín chỉ tự chọn Toán học (B) (tương đương với 02 học phần). Sinh viên chỉ cần bảo đảm tổng các phần (B) + (C) ít nhất 43 tín chỉ.',
    notesEn: 'Students must accumulate at least 8 elective credits in Mathematics (B) (2 courses). Students only need (B) + (C) to total at least 43 credits.',
  },
  {
    before: 'Tự chọn Computer Science (C)',
    name: 'Khoa học máy tính (C) - Kiến thức tự chọn',
    nameEn: 'Elective Computer Science (C)',
    notes: 'Sinh viên cần tích lũy tín chỉ tự chọn Khoa học máy tính (C) để tổng số tín chỉ thuộc (B) và (C) đạt tối thiểu 43 tín chỉ. Bảng cấu trúc ghi ≈ 35 tín chỉ.',
    notesEn: 'Students accumulate elective credits in Computer Science (C) so that (B) and (C) together reach at least 43 credits. The structure table prints ≈ 35 credits.',
  },
  {
    before: 'Kiến thức tốt nghiệp',
    name: 'Kiến thức tốt nghiệp',
    nameEn: 'Graduation',
    notes:
      'Kiến thức tốt nghiệp chiếm 10 tín chỉ. Sinh viên có thể hoàn tất kiến thức tốt nghiệp theo một trong hai hình thức Khóa luận tốt nghiệp hoặc Đồ án tốt nghiệp thực tế. Nếu thực hiện Đồ án tốt nghiệp thực tế: (i) sinh viên phải đảm bảo thực hiện cả hai học phần CS469 và CS470; (ii) trong trường hợp đã thực hiện CS469 và không tiếp tục thực hiện CS470, số tín chỉ của học phần CS469 không được công nhận; (iii) nếu sinh viên không hoàn thành CS469 sẽ không được tiếp tục thực hiện CS470.',
    notesEn:
      'Graduation is worth 10 credits. Students complete it in one of two ways: a Thesis or a Capstone Project. With the Capstone Project: (i) students must take both CS469 and CS470; (ii) if a student takes CS469 and does not go on to CS470, the credits of CS469 are not recognised; (iii) a student who does not complete CS469 may not go on to CS470.',
  },
] as const;

const NOTE_NAMES_RENAMED = [
  ['Computer Science (A)', 'Khoa học máy tính (A)'],
  ['Math (B)', 'Toán học (B)'],
  ['Computer Science (C)', 'Khoa học máy tính (C)'],
] as const;

const apcsGroupNamed = (nameParameter: string): string => `
  FROM "curriculums" c JOIN "programs" p ON p."id" = c."program_id"
  WHERE g."curriculum_id" = c."id" AND p."code" = '${APCS_PROGRAM_CODE}' AND c."cohort_year" IN (${RENAMED_COHORTS.join(', ')}) AND g."name" = ${nameParameter}`;

export class AddRequirementGroupEnglishTexts1796400000000 implements MigrationInterface {
  name = 'AddRequirementGroupEnglishTexts1796400000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "requirement_groups" ADD COLUMN "name_en" varchar(255), ADD COLUMN "official_notes_en" text`);
    for (const group of APCS_GROUPS_RENAMED_TO_2026_NAMES) {
      await q.query(`UPDATE "requirement_groups" g SET "name" = $2, "name_en" = $3, "official_notes" = $4, "official_notes_en" = $5 ${apcsGroupNamed('$1')}`, [
        group.before,
        group.name,
        group.nameEn,
        group.notes,
        group.notesEn,
      ]);
    }
    await q.query(`UPDATE "programs" SET "name_en" = $1 WHERE "code" = $2 AND "name_en" IS NULL`, [APCS_PROGRAM_NAME_EN, APCS_PROGRAM_CODE]);
    for (const cohortYear of RENAMED_COHORTS) {
      await q.query(
        `UPDATE "curriculums" c SET "name_en" = $1 FROM "programs" p
         WHERE p."id" = c."program_id" AND p."code" = $2 AND c."cohort_year" = $3 AND c."name_en" IS NULL`,
        [APCS_CURRICULUM_NAMES_EN[cohortYear], APCS_PROGRAM_CODE, cohortYear],
      );
    }
  }

  async down(q: QueryRunner): Promise<void> {
    const notesBefore = NOTE_NAMES_RENAMED.reduce((sql, [before, after]) => `replace(${sql}, '${after}', '${before}')`, '"official_notes"');
    for (const group of APCS_GROUPS_RENAMED_TO_2026_NAMES) {
      await q.query(`UPDATE "requirement_groups" g SET "name" = $2, "official_notes" = ${notesBefore} ${apcsGroupNamed('$1')}`, [group.name, group.before]);
    }
    await q.query(
      `UPDATE "curriculums" c SET "name_en" = NULL FROM "programs" p
       WHERE p."id" = c."program_id" AND p."code" = $1 AND c."name_en" = ANY($2)`,
      [APCS_PROGRAM_CODE, Object.values(APCS_CURRICULUM_NAMES_EN)],
    );
    await q.query(`UPDATE "programs" SET "name_en" = NULL WHERE "code" = $1 AND "name_en" = $2`, [APCS_PROGRAM_CODE, APCS_PROGRAM_NAME_EN]);
    await q.query(`ALTER TABLE "requirement_groups" DROP COLUMN "official_notes_en", DROP COLUMN "name_en"`);
  }
}
