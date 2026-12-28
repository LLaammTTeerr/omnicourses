import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COURSE_CODE_PATTERN, normalizePrintedCode } from '../../common/course-code.js';
import { TERM_CALENDAR_TRAINING_TYPES } from '../../terms/term.js';
import { apcs2025 } from './apcs-2025.js';
import { apcs2026 } from './apcs-2026.js';
import { apcsNoPrerequisites } from './apcs-prerequisites.js';
import { apcsRegistrationRules } from './apcs-registration-rules.js';
import { buildCatalog, CatalogConflictError, rowToCourse, seedLabel } from './catalog.js';
import { CATALOG_DECISIONS, CURRICULUM_SEEDS } from './index.js';
import type { CurriculumSeed, PrintedGroup } from './seed-types.js';

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

function compulsoryCredits(group: PrintedGroup): number {
  const bb = group.rows.filter((r) => r.type === 'BB' && (r.counts_toward_total || group.outside_total));
  return sum(bb.map((r) => r.credits));
}

function electivePool(group: PrintedGroup): number {
  return sum(group.rows.filter((r) => r.type === 'TC').map((r) => r.credits));
}

const COMPULSORY_PART = ' - Kiến thức bắt buộc';
const ELECTIVE_PART = ' - Kiến thức tự chọn';

function groupsSplitByTheSeed(seed: (typeof CURRICULUM_SEEDS)[number]): string[] {
  const names = new Set(seed.groups.map((g) => g.name));
  const splitNames = [...names].filter((name) => name.endsWith(ELECTIVE_PART)).map((name) => name.slice(0, -ELECTIVE_PART.length));
  const splitInThePdf = new Set(seed.blocks.map((block) => block.name));
  return splitNames.filter((name) => names.has(`${name}${COMPULSORY_PART}`) && !splitInThePdf.has(name));
}

const SPLIT_GROUPS: Record<string, Record<string, number>> = {
  APCS2024: { 'Khoa học máy tính (A)': 56 },
  APCS2025: { 'Khoa học máy tính (A)': 56 },
};

function allStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(allStrings);
  return [];
}

const COHORT_FILE_PATTERN = /^(apcs|clc)-\d{4}\.ts$/;

describe('CURRICULUM_SEEDS', () => {
  it('registers every curriculum of every cohort file, since an unregistered one is neither tested nor loaded', async () => {
    const files = readdirSync(__dirname).filter((name) => COHORT_FILE_PATTERN.test(name));
    expect(files).not.toEqual([]);
    for (const name of files) {
      const exports = Object.entries(await import(`./${name}`));
      expect(exports, name).not.toEqual([]);
      const unregistered = exports.filter(([, exported]) => ![exported].flat().every((seed) => CURRICULUM_SEEDS.includes(seed as CurriculumSeed)));
      expect(unregistered.map(([exportName]) => exportName), `${name}: a cohort file exports only curricula, and index.ts lists each one`).toEqual([]);
    }
  });
});

describe.each(CURRICULUM_SEEDS.map((seed) => [seedLabel(seed), seed] as const))('%s curriculum seed', (_, seed) => {
  const rows = seed.groups.flatMap((g) => g.rows);

  it('has codes that meet the courses.code CHECK and positive credits', () => {
    for (const row of rows) {
      expect(row.code, row.code).toMatch(COURSE_CODE_PATTERN);
      expect(normalizePrintedCode(row.code_printed ?? row.code), row.code).toBe(row.code);
      expect(row.credits, row.code).toBeGreaterThan(0);
      for (const time of [row.theory_periods, row.lab_periods, row.exercise_periods, row.project_periods]) {
        if (time !== null) expect(time, row.code).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('gives every row, group and printed total a page inside its PDF', () => {
    const structurePages = [
      seed.program.page,
      seed.curriculum.decision.page,
      ...seed.curriculum.total_credits_pages,
      ...seed.blocks.map((b) => b.page),
      ...(seed.subtotals ?? []).map((s) => s.page),
      ...seed.groups.flatMap((g) => [
        g.page,
        ...g.credits_pages,
        ...(g.options ?? []).map((o) => o.page),
      ]),
    ];
    const rowPages = [...rows.map((r) => r.page), ...seed.appendix.map((a) => a.page)];
    const inside = (page: number, last: number) => Number.isInteger(page) && page >= 1 && page <= last;
    const structureLast = (seed.source.structure ?? seed.source).pages;
    for (const page of structurePages) expect(inside(page, structureLast), `structure page ${page}`).toBe(true);
    for (const page of rowPages) expect(inside(page, seed.source.pages), `row page ${page}`).toBe(true);
  });

  it('writes Vietnamese text in Unicode NFC, without stray spaces', () => {
    for (const text of allStrings(seed)) {
      expect(text, text).toBe(text.normalize('NFC'));
      expect(text, text).toBe(text.trim());
      expect(text, text).not.toMatch(/ {2}/);
    }
  });

  it('has no duplicate group names, and no duplicate course within a group', () => {
    const names = seed.groups.map((g) => g.name);
    expect(new Set(names).size).toBe(names.length);
    for (const group of seed.groups) {
      const codes = group.rows.map((r) => r.code);
      expect(new Set(codes).size, group.name).toBe(codes.length);
    }
  });

  it('adds each compulsory group up to its printed total, with BB rows only', () => {
    for (const group of seed.groups.filter((g) => g.kind === 'compulsory')) {
      expect(group.credits_total_min, group.name).toBeNull();
      expect(group.rows.every((r) => r.type === 'BB'), group.name).toBe(true);
      expect(compulsoryCredits(group), group.name).toBe(group.credits_total);
    }
  });

  it('splits each printed group that mixes BB and TC rows, keeping its printed total', () => {
    const printed = SPLIT_GROUPS[seed.curriculum.code] ?? {};
    expect(groupsSplitByTheSeed(seed).sort()).toEqual(Object.keys(printed).sort());

    for (const [name, total] of Object.entries(printed)) {
      const bb = seed.groups.find((g) => g.name === `${name}${COMPULSORY_PART}`);
      const tc = seed.groups.find((g) => g.name === `${name}${ELECTIVE_PART}`);
      expect(seed.groups.find((g) => g.name === name), name).toBeUndefined();
      expect(bb?.kind, name).toBe('compulsory');
      expect(tc?.kind, name).toBe('elective');
      expect(compulsoryCredits(bb!) + tc!.credits_total_min!, name).toBe(total);
      expect(tc!.credits_total_min, name).toBeLessThanOrEqual(electivePool(tc!));
      expect([tc!.page, tc!.credits_pages], name).toEqual([bb!.page, bb!.credits_pages]);
      for (const group of [bb!, tc!]) expect(group.official_notes, group.name).toContain(`${total} tín chỉ`);
      const subtotal = seed.subtotals?.find((s) => s.name === name);
      expect(subtotal?.credits, name).toBe(total);
      expect(subtotal?.groups, name).toEqual([bb!.name, tc!.name]);
    }
  });

  it('gives each elective group a pool at least its printed minimum', () => {
    for (const group of seed.groups.filter((g) => g.kind === 'elective')) {
      expect(group.credits_total, group.name).toBeNull();
      expect(group.rows.every((r) => r.type === 'TC'), group.name).toBe(true);
      expect(electivePool(group), group.name).toBeGreaterThanOrEqual(group.credits_total_min ?? 0);
      for (const option of group.options ?? []) {
        const credits = option.codes.map((code) => {
          const row = group.rows.find((r) => r.code === code);
          expect(row, `${group.name}: option course ${code}`).toBeDefined();
          return row!.credits;
        });
        const label = `${group.name}: ${option.codes.join(' + ')}`;
        if (option.at_least) expect(sum(credits), label).toBeGreaterThanOrEqual(group.credits_total_min!);
        else expect(sum(credits), label).toBe(group.credits_total_min);
      }
    }
  });

  it('adds the groups up to each printed block and the blocks up to the cohort total', () => {
    const covered = seed.blocks.flatMap((b) => b.groups);
    const counted = seed.groups.filter((g) => !g.outside_total).map((g) => g.name);
    expect([...covered].sort()).toEqual([...counted].sort());

    for (const block of seed.blocks) {
      const groups = block.groups.map((name) => seed.groups.find((g) => g.name === name)!);
      if (block.at_least) {
        expect(sum(groups.map((g) => g.credits_total_min ?? 0)), block.name).toBeLessThanOrEqual(block.credits);
        expect(sum(groups.map(electivePool)), block.name).toBeGreaterThanOrEqual(block.credits);
      } else {
        const required = groups.map((g) => g.credits_total ?? g.credits_total_min);
        expect(required, block.name).not.toContain(null);
        expect(sum(required as number[]), block.name).toBe(block.credits);
      }
    }
    expect(sum(seed.blocks.map((b) => b.credits))).toBe(seed.curriculum.total_credits_min);
  });

  it('adds the groups up to each printed subtotal', () => {
    for (const subtotal of seed.subtotals ?? []) {
      const groups = subtotal.groups.map((name) => seed.groups.find((g) => g.name === name));
      expect(groups, subtotal.name).not.toContain(undefined);
      expect(sum(groups.map((g) => g!.credits_total ?? g!.credits_total_min ?? Number.NaN)), subtotal.name).toBe(subtotal.credits);
    }
  });

  it('checks a group outside the cohort total against its own printed total', () => {
    for (const group of seed.groups.filter((g) => g.outside_total)) {
      expect(group.rows.every((r) => !r.counts_toward_total), group.name).toBe(true);
    }
    for (const group of seed.groups.filter((g) => !g.outside_total)) {
      expect(group.rows.filter((r) => !r.counts_toward_total).every((r) => r.type === 'BB'), group.name).toBe(true);
    }
  });

  if (seed.appendix.length === 0) {
    it('leaves every English name empty, having no appendix', () => {
      for (const row of rows) expect(rowToCourse(seed, row).name_en, row.code).toBeNull();
    });
  } else {
    it('matches every row to its appendix row, with the same Vietnamese name', () => {
      const appendixCodes = seed.appendix.map((a) => a.code);
      expect(new Set(appendixCodes).size).toBe(appendixCodes.length);
      expect([...new Set(rows.map((r) => r.code))].sort()).toEqual([...appendixCodes].sort());
      for (const row of rows) {
        const appendix = seed.appendix.find((a) => a.code === row.code)!;
        expect(appendix.name_vi, row.code).toBe(row.name_vi);
        expect(rowToCourse(seed, row).name_en, row.code).toBe(appendix.name_en);
      }
    });
  }
});

describe('shared course catalog', () => {
  it('builds from every seed with no unexplained difference between cohorts', () => {
    expect(() => buildCatalog(CURRICULUM_SEEDS, CATALOG_DECISIONS)).not.toThrow();
  });

  it('uses every catalog decision, and each decision quotes the seed data exactly', () => {
    for (const decision of CATALOG_DECISIONS) {
      expect(decision.printed.map((p) => p.value), decision.code).toContain(decision.catalog_value);
      for (const printed of decision.printed) {
        const seed = CURRICULUM_SEEDS.find((s) => s.curriculum.code === printed.curriculum)!;
        const row = seed.groups.flatMap((g) => g.rows).find((r) => r.code === decision.code)!;
        expect(rowToCourse(seed, row)[decision.field], `${decision.code} ${printed.curriculum}`).toBe(printed.value);
      }
      const others = CATALOG_DECISIONS.filter((d) => d !== decision);
      expect(() => buildCatalog(CURRICULUM_SEEDS, others), decision.code).toThrow(CatalogConflictError);
    }
  });

  it('takes the decided value for a decided field', () => {
    const catalog = buildCatalog(CURRICULUM_SEEDS, CATALOG_DECISIONS);
    for (const decision of CATALOG_DECISIONS) {
      expect(catalog.get(decision.code)![decision.field]).toBe(decision.catalog_value);
    }
  });

  it('refuses to let the last cohort win when a code differs', () => {
    const first = CURRICULUM_SEEDS[0]!;
    const changed: CurriculumSeed = structuredClone(first);
    changed.curriculum.cohort_year = 2099;
    changed.groups[0]!.rows[0]!.credits += 1;
    const code = changed.groups[0]!.rows[0]!.code;

    let error: unknown;
    try {
      buildCatalog([first, changed], []);
    } catch (thrown) {
      error = thrown;
    }
    expect(error).toBeInstanceOf(CatalogConflictError);
    expect((error as CatalogConflictError).conflicts).toContainEqual(expect.objectContaining({ code, field: 'credits' }));
  });

  it('describes each program the same way in every seed that names it', () => {
    for (const seed of CURRICULUM_SEEDS) {
      const first = CURRICULUM_SEEDS.find((s) => s.program.code === seed.program.code)!;
      expect({ ...seed.program, page: 0 }, seedLabel(seed)).toEqual({ ...first.program, page: 0 });
    }
  });
});

describe('CLC 2025 specialisations', () => {
  const SHARED = [
    'Lý luận chính trị - Pháp luật',
    'Khoa học xã hội - Kinh tế - Kỹ năng',
    'Toán - Khoa học tự nhiên - Công nghệ - Môi trường: bắt buộc',
    'Toán - Khoa học tự nhiên - Công nghệ - Môi trường: chọn 01 học phần toán học',
    'Toán - Khoa học tự nhiên - Công nghệ - Môi trường: chọn học 08 tín chỉ',
    'Tin học',
    'Giáo dục thể chất',
    'Giáo dục quốc phòng - An ninh',
    'Kiến thức cơ sở ngành',
  ];
  const clc = CURRICULUM_SEEDS.filter((s) => s.program.code.startsWith('CNTT-TCTA-'));

  it('seeds all nine specialisations as programs with one 2025 curriculum each', () => {
    expect(clc).toHaveLength(9);
    expect(new Set(clc.map((s) => s.program.code)).size).toBe(9);
    expect(clc.every((s) => s.curriculum.cohort_year === 2025 && s.curriculum.total_credits_min === 138)).toBe(true);
  });

  it('gives every specialisation the same general-education and cơ sở ngành groups', () => {
    const shape = (seed: CurriculumSeed) =>
      SHARED.map((name) => {
        const g = seed.groups.find((x) => x.name === name)!;
        return { name, kind: g.kind, total: g.credits_total, min: g.credits_total_min, codes: g.rows.map((r) => r.code) };
      });
    for (const seed of clc) expect(shape(seed), seedLabel(seed)).toEqual(shape(clc[0]!));
  });

  it('puts every course of a table PDF in exactly one group', () => {
    for (const seed of clc) {
      const codes = seed.groups.flatMap((g) => g.rows.map((r) => r.code));
      expect(new Set(codes).size, seedLabel(seed)).toBe(codes.length);
    }
  });
});

describe('normalizePrintedCode', () => {
  it('trims, upper-cases and drops spaces and dashes', () => {
    expect(normalizePrintedCode(' cs 160 ')).toBe('CS160');
    expect(normalizePrintedCode('CS-160')).toBe('CS160');
    expect(normalizePrintedCode('baa00030')).toBe('BAA00030');
  });

  it('leaves a dotted code invalid for the CHECK rather than guessing', () => {
    expect(normalizePrintedCode('CTH001.2')).not.toMatch(COURSE_CODE_PATTERN);
  });
});

describe.each(CURRICULUM_SEEDS.map((seed) => [seedLabel(seed), seed] as const))('%s audit rules in the seed', (_, seed) => {
  it('has the training type of its program (ADR 0012)', () => {
    expect(seed.program.training_type).toBe(seed.program.code === 'APCS' ? 'advanced' : 'high_quality');
  });

  it('follows the dated term calendar of terms/term.ts, which covers only its training types (#426, ADR 0009)', () => {
    expect(TERM_CALENDAR_TRAINING_TYPES).toContain(seed.program.training_type);
  });

  it('leaves out of the GPA exactly the rows it leaves out of the cohort total (Điều 15.1.c, as printed)', () => {
    for (const row of seed.groups.flatMap((g) => g.rows)) expect(row.counts_toward_gpa, row.code).toBe(row.counts_toward_total);
  });

  it('overflows only into another group of the same curriculum', () => {
    const names = seed.groups.map((g) => g.name);
    for (const group of seed.groups.filter((g) => g.overflow_to !== undefined)) {
      expect(names, group.name).toContain(group.overflow_to);
      expect(group.overflow_to, group.name).not.toBe(group.name);
    }
  });

  it('names only its own groups in a block printed as a minimum', () => {
    for (const block of seed.blocks.filter((b) => b.at_least)) {
      for (const name of block.groups) expect(seed.groups.map((g) => g.name), block.name).toContain(name);
    }
  });
});

describe('APCS audit rules', () => {
  it.each(CURRICULUM_SEEDS.filter((s) => s.program.code === 'APCS' && s.curriculum.cohort_year <= 2025).map((s) => [s.curriculum.code, s] as const))(
    '%s: (A) tự chọn overflows into (C), and (B) + (C) is at least 43 (p.5)',
    (_, seed) => {
      expect(seed.groups.filter((g) => g.overflow_to).map((g) => [g.name, g.overflow_to])).toEqual([
        ['Khoa học máy tính (A) - Kiến thức tự chọn', 'Khoa học máy tính (C) - Kiến thức tự chọn'],
      ]);
      expect(seed.blocks.filter((b) => b.at_least).map((b) => [b.name, b.credits, b.groups])).toEqual([
        ['Kiến thức tự chọn', 43, ['Toán học (B) - Kiến thức tự chọn', 'Khoa học máy tính (C) - Kiến thức tự chọn']],
      ]);
      const notCounted = seed.groups.flatMap((g) => g.rows).filter((r) => !r.counts_toward_total).map((r) => r.code);
      expect(notCounted).toEqual(['BAA00021', 'BAA00022', 'BAA00030']);
    },
  );

  it.each(CURRICULUM_SEEDS.filter((s) => s.program.code === 'APCS' && s.curriculum.cohort_year <= 2025).map((s) => [s.curriculum.code, s] as const))(
    '%s: names each group after a block of the 2026 program, with an English name and description (#747)',
    (_, seed) => {
      expect(seed.groups.map((g) => [g.name, g.name_en])).toEqual([
        ['Khoa học máy tính (A) - Kiến thức bắt buộc', 'Computer Science (A): compulsory'],
        ['Khoa học máy tính (A) - Kiến thức tự chọn', 'Computer Science (A): elective'],
        ['Kiến thức ngoài Khoa học máy tính', 'Non-Computer Science'],
        ['Toán học - Kiến thức bắt buộc', 'Mathematics'],
        ['Vật lý', 'Physics'],
        ['Toán học (B) - Kiến thức tự chọn', 'Elective Mathematics (B)'],
        ['Khoa học máy tính (C) - Kiến thức tự chọn', 'Elective Computer Science (C)'],
        ['Kiến thức tốt nghiệp', 'Graduation'],
      ]);
      for (const group of seed.groups) expect(Boolean(group.official_notes_en), group.name).toBe(Boolean(group.official_notes));
      expect([seed.program.name_en, seed.curriculum.name_en]).toEqual([
        'Bachelor of Computer Science - Advanced Program',
        `Curriculum - Advanced Program in Computer Science - ${seed.curriculum.cohort_year} cohort`,
      ]);
    },
  );
});

describe('APCS 2026 (#427)', () => {
  const codes = (seed: CurriculumSeed) => seed.groups.flatMap((g) => g.rows.map((r) => r.code)).sort();
  const CROSSED_BY_A_SCAN_MARK = ['CS350', 'CS494', 'MTH253'];

  it('has the 2025 course list with CS438 in place of CS421 and CS471 in place of CS469 and CS470', () => {
    const expected = codes(apcs2025)
      .filter((code) => !['CS421', 'CS469', 'CS470'].includes(code))
      .concat('CS438', 'CS471')
      .sort();
    expect(codes(apcs2026)).toEqual(expected);
    expect(codes(apcs2026)).toHaveLength(70);
  });

  it('seeds the three rows a scan mark crosses as printed, as Thắng confirmed on #427', () => {
    const row = (code: string) => {
      const group = apcs2026.groups.find((g) => g.rows.some((r) => r.code === code))!;
      const { name_vi, credits, theory_periods, lab_periods, exercise_periods, project_periods, type, page } = group.rows.find((r) => r.code === code)!;
      return [group.name, name_vi, credits, [theory_periods, lab_periods, exercise_periods, project_periods], type, page];
    };
    expect(CROSSED_BY_A_SCAN_MARK.map(row)).toEqual([
      ['Khoa học máy tính - Kiến thức tự chọn', 'Thuật toán và độ phức tạp', 4, [40, 30, 0, 0], 'TC', 6],
      ['Khoa học máy tính - Kiến thức tự chọn tự do', 'Các giao thức liên mạng', 4, [40, 30, 0, 0], 'TC', 7],
      ['Toán học - Kiến thức tự chọn', 'Vi tích phân III', 4, [40, 0, 30, 0], 'TC', 8],
    ]);
    expect(CROSSED_BY_A_SCAN_MARK.map((code) => apcs2026.appendix.find((c) => c.code === code)?.name_en)).toEqual([
      'Algorithms and Complexity',
      'Internetworking Protocols',
      'Calculus III',
    ]);
    expect(apcs2026.groups.filter((g) => g.needs_check).map((g) => g.name)).toEqual([]);
    expect(apcs2026.known_discrepancies.map((d) => d.resolution)).toEqual([expect.stringContaining('scan mark')]);
  });

  it('prints five blocks that add up to 163, and the two elective groups overflow into the free electives as p.6 and p.8 print', () => {
    expect(apcs2026.blocks.map((b) => [b.name, b.credits, b.at_least])).toEqual([
      ['Khoa học máy tính', 91, false],
      ['Kiến thức ngoài Khoa học máy tính', 26, false],
      ['Toán học', 24, false],
      ['Vật lý', 12, false],
      ['Tốt nghiệp', 10, false],
    ]);
    const overflowing = apcs2026.groups.filter((g) => g.overflow_to);
    expect(overflowing.map((g) => [g.name, g.overflow_to])).toEqual([
      ['Khoa học máy tính - Kiến thức tự chọn', 'Khoa học máy tính - Kiến thức tự chọn tự do'],
      ['Toán học - Kiến thức tự chọn', 'Khoa học máy tính - Kiến thức tự chọn tự do'],
    ]);
    const PRINTED_NOTE = 'Ghi chú: Số tín chỉ dư so với yêu cầu tối thiểu tại bảng trên được tính vào khối kiến thức tự chọn tự do tại điểm c mục 7.2';
    expect(overflowing.map((g) => g.official_notes)).toEqual([
      `Kiến thức tự chọn: Tích lũy tối thiểu 16 tín chỉ trong danh sách các học phần sau đây: ${PRINTED_NOTE}`,
      `Kiến thức tự chọn: Tích lũy tối thiểu 08 tín chỉ trong danh sách các học phần sau đây: ${PRINTED_NOTE}`,
    ]);
    const notCounted = apcs2026.groups.flatMap((g) => g.rows).filter((r) => !r.counts_toward_total).map((r) => r.code);
    expect(notCounted).toEqual(['BAA00021', 'BAA00022', 'BAA00030']);
  });

  it('is not offered to students, and carries no rule a person has not answered: no prerequisite, registration rule or graduation option', () => {
    expect(apcs2026.offered).toBe(false);
    expect([apcs2026.no_prerequisites, apcs2026.registration_rules]).toEqual([undefined, undefined]);
    expect(apcs2026.groups.filter((g) => g.options || g.options_are_rules).map((g) => g.name)).toEqual([]);
  });
});

describe('prerequisites', () => {
  it('records "no prerequisite" for APCS 2024 and 2025 only, as the Project Lead decided on 15 November 2026', () => {
    expect(CURRICULUM_SEEDS.filter((s) => s.no_prerequisites).map((s) => s.curriculum.code)).toEqual(['APCS2024', 'APCS2025']);
    for (const seed of CURRICULUM_SEEDS.filter((s) => s.no_prerequisites)) expect(seed.no_prerequisites).toBe(apcsNoPrerequisites);
    expect(apcsNoPrerequisites).toMatchObject({ decided_by: 'Project Lead (Lâm)', date: '2026-11-15' });
    expect(apcsNoPrerequisites.source).toContain('none, except CS469 before CS470');
    expect(apcsNoPrerequisites.source).toContain('The seed has recorded it since 21 November 2026');
    expect(apcsNoPrerequisites.source).toContain('the Project Lead decided it on the team Discord: "trust Thang"');
    expect(apcsNoPrerequisites.source).toContain('On 24 November 2026');
    expect(apcsNoPrerequisites.source).not.toContain('Corrected by the Project Lead');
  });

  it('keeps one printed exception: CS470 needs CS469 in APCS 2024 and 2025 (p. 8 and p. 9), every other course has none', () => {
    expect(apcsNoPrerequisites.except.map((e) => [e.code, e.requires, e.pages, e.decided_by, e.date])).toEqual([
      ['CS470', ['CS469'], { APCS2024: 8, APCS2025: 9 }, 'Project Lead (Lâm)', '2026-11-24'],
    ]);
    for (const seed of CURRICULUM_SEEDS.filter((s) => s.no_prerequisites)) {
      const code = seed.curriculum.code;
      const written = new Map(seed.no_prerequisites!.except.map((e) => [e.code, e.requires]));
      const courses = [...new Set(seed.groups.flatMap((g) => g.rows.map((r) => r.code)))];
      const withPrerequisites = courses.filter((c) => (written.get(c) ?? []).length > 0);
      expect(withPrerequisites, code).toEqual(['CS470']);
      expect(written.get('CS470'), code).toEqual(['CS469']);
      expect(courses, code).toContain('CS469');
      const graduation = seed.groups.find((g) => g.options_are_rules)!;
      const [exception] = seed.no_prerequisites!.except;
      expect(graduation.page, code).toBe(exception!.pages[code]);
      expect(graduation.official_notes!.toLowerCase(), code).toContain(`(iii) ${exception!.printed.toLowerCase()}`);
    }
  });
});

describe('graduation options and registration rules (#449)', () => {
  const APCS = ['APCS2024', 'APCS2025'];
  const GRADUATION_GROUP = 'Kiến thức tốt nghiệp';

  it('stores the options of the APCS graduation group only; CLC options mean something else (ADR 0013)', () => {
    const stored = CURRICULUM_SEEDS.flatMap((s) => s.groups.filter((g) => g.options_are_rules).map((g) => [s.curriculum.code, g.name]));
    expect(stored).toEqual(APCS.map((code) => [code, GRADUATION_GROUP]));
    for (const seed of CURRICULUM_SEEDS.filter((s) => APCS.includes(s.curriculum.code))) {
      const group = seed.groups.find((g) => g.name === GRADUATION_GROUP)!;
      expect(group.options!.map((o) => o.codes), seed.curriculum.code).toEqual([['CS468'], ['CS469', 'CS470']]);
      for (const code of group.options!.flatMap((o) => o.codes)) expect(group.rows.map((r) => r.code), `${seed.curriculum.code} ${code}`).toContain(code);
    }
  });

  it('gives APCS 2024 and 2025 the rules Thắng decided on 8 December 2026, and no other curriculum any', () => {
    expect(CURRICULUM_SEEDS.filter((s) => s.registration_rules).map((s) => s.curriculum.code)).toEqual(APCS);
    for (const seed of CURRICULUM_SEEDS.filter((s) => s.registration_rules)) expect(seed.registration_rules, seed.curriculum.code).toBe(apcsRegistrationRules);
    const credits = { credits: 140, from: { year: 2026, term_number: 1 } };
    expect(apcsRegistrationRules.map(({ code, earliest, accumulated_credits_min, is_internship, directly_after }) => ({ code, earliest, accumulated_credits_min, is_internship, directly_after }))).toEqual([
      { code: 'CS404', earliest: { year_of_study: 3, term_number: 3 }, accumulated_credits_min: undefined, is_internship: true, directly_after: undefined },
      { code: 'CS468', earliest: { year_of_study: 4, term_number: 2 }, accumulated_credits_min: credits, is_internship: undefined, directly_after: undefined },
      { code: 'CS469', earliest: { year_of_study: 4, term_number: 2 }, accumulated_credits_min: credits, is_internship: undefined, directly_after: undefined },
      { code: 'CS470', earliest: undefined, accumulated_credits_min: credits, is_internship: undefined, directly_after: 'CS469' },
    ]);
    for (const rule of apcsRegistrationRules) {
      expect([rule.decided_by, rule.date], rule.code).toEqual(['Thắng', '2026-12-08']);
      expect(rule.source, rule.code).toContain('#449');
    }
    expect(apcsRegistrationRules.filter((r) => r.accumulated_credits_min).every((r) => r.source.includes('https://www.ctda.hcmus.edu.vn/'))).toBe(true);
  });

  it('names only courses of its own curriculum, the course each follows included, each once, with one internship at most', () => {
    for (const seed of CURRICULUM_SEEDS.filter((s) => s.registration_rules)) {
      const courses = new Set(seed.groups.flatMap((g) => g.rows.map((r) => r.code)));
      const codes = seed.registration_rules!.map((r) => r.code);
      expect(codes.filter((code) => !courses.has(code)), seed.curriculum.code).toEqual([]);
      expect(seed.registration_rules!.flatMap((r) => r.directly_after ?? []).filter((code) => !courses.has(code)), seed.curriculum.code).toEqual([]);
      expect(new Set(codes).size, seed.curriculum.code).toBe(codes.length);
      expect(seed.registration_rules!.filter((r) => r.is_internship).length, seed.curriculum.code).toBeLessThanOrEqual(1);
    }
  });
});
