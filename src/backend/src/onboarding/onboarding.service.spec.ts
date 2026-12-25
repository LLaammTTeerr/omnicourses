import { type DataSource, getMetadataArgsStorage, type Repository } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { OnboardingAnswers } from './onboarding-answers.entity.js';
import { OnboardingDto } from './onboarding.dto.js';
import { OnboardingService, toColumns, toOnboarding } from './onboarding.service.js';

const clock = { now: () => new Date('2026-11-09T03:00:00Z') };

const row = (columns: Partial<OnboardingAnswers>): OnboardingAnswers =>
  ({ userId: '00000000-0000-4000-8000-000000000000', finishedAt: null, createdAt: new Date(), updatedAt: new Date(), ...columns }) as OnboardingAnswers;

const asRow = (dto: OnboardingDto, finishedAt: Date | null) => row({ ...toColumns(dto), finishedAt });

const OFFERED_ROWS = [
  { code: 'APCS', cohort_year: 2024 },
  { code: 'APCS', cohort_year: 2025 },
];

const databaseWith = (write: (sql: string, params?: unknown[]) => Promise<unknown>) =>
  ({ query: (sql: string, params?: unknown[]) => (sql.includes('"offered"') ? Promise.resolve(OFFERED_ROWS) : write(sql, params)) }) as unknown as DataSource;

describe('onboarding answers and their columns', () => {
  it('reads every answer as null and finished false before the first save (USER-01c)', () => {
    expect(toOnboarding(null)).toEqual({ program: null, cohort: null, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: false });
  });

  it('reads back every answer it stores (USER-01d)', () => {
    const dto: OnboardingDto = {
      program: 'APCS',
      cohort: 2024,
      targetGraduationTerm: { year: 2027, number: 2 },
      creditsPerTerm: 18,
      internshipTerm: { year: 2027, number: 1 },
      finished: true,
    };
    expect(toOnboarding(asRow(dto, new Date()))).toEqual(dto);
  });

  it('stores "none planned" apart from not set (USER-01h)', () => {
    const base: OnboardingDto = { program: 'APCS', cohort: 2025, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: 'none', finished: true };
    expect(toColumns(base)).toMatchObject({ internshipTermYear: null, internshipTermNumber: null, noInternshipPlanned: true });
    expect(toOnboarding(asRow(base, new Date())).internshipTerm).toBe('none');

    const unset = { ...base, internshipTerm: null };
    expect(toColumns(unset)).toMatchObject({ internshipTermYear: null, internshipTermNumber: null, noInternshipPlanned: false });
    expect(toOnboarding(asRow(unset, new Date())).internshipTerm).toBeNull();
  });

  it('reads finished from finished_at (USER-01l)', () => {
    const dto: OnboardingDto = { program: 'APCS', cohort: 2024, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: false };
    expect(toOnboarding(asRow(dto, null)).finished).toBe(false);
  });
});

describe('OnboardingService.cohortOf', () => {
  const service = (saved: OnboardingAnswers | null) => new OnboardingService({} as DataSource, { findOneBy: async () => saved } as unknown as Repository<OnboardingAnswers>, clock);
  const answers: OnboardingDto = { program: 'ZZPROG', cohort: 2024, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: true };

  it('names the program and cohort once onboarding is finished', async () => {
    expect(await service(asRow(answers, new Date())).cohortOf('u')).toEqual({ programCode: 'ZZPROG', cohortYear: 2024 });
  });

  it('names nothing while onboarding is not finished, even with a program saved, or names no program and cohort', async () => {
    expect(await service(asRow(answers, null)).cohortOf('u')).toBeNull();
    expect(await service(asRow({ ...answers, program: null, cohort: null }, new Date())).cohortOf('u')).toBeNull();
    expect(await service(null).cohortOf('u')).toBeNull();
  });
});

describe('OnboardingService.offers', () => {
  const query = vi.fn().mockResolvedValue([
    { code: 'APCS', cohort_year: 2024 },
    { code: 'APCS', cohort_year: 2025 },
  ]);
  const service = new OnboardingService({ query } as unknown as DataSource, {} as Repository<OnboardingAnswers>, clock);

  it('offers the cohorts the data marks offered, and refuses an unknown program or a cohort that is not offered (#427)', async () => {
    expect(await service.offeredCohorts()).toEqual(new Map([['APCS', [2024, 2025]]]));
    expect(await service.offers('APCS', 2024)).toBe(true);
    expect(await service.offers('ZZPROG', 2024)).toBe(false);
    expect(await service.offers('APCS', 1900)).toBe(false);
    expect(query.mock.calls[0]![0]).toMatch(/WHERE c\."offered"/);
  });
});

describe('OnboardingService.userIdsByProgram', () => {
  const service = (rows: { user_id: string; program_code: string }[]) => {
    const query = vi.fn().mockResolvedValue(rows);
    return { query, service: new OnboardingService({ query } as unknown as DataSource, {} as Repository<OnboardingAnswers>, clock) };
  };

  it('returns an empty map without a query when no program is asked for', async () => {
    const { query, service: s } = service([]);
    expect((await s.userIdsByProgram([])).size).toBe(0);
    expect(query).not.toHaveBeenCalled();
  });

  it('groups student ids by program', async () => {
    const { query, service: s } = service([
      { user_id: 'u1', program_code: 'ZZA' },
      { user_id: 'u2', program_code: 'ZZB' },
      { user_id: 'u3', program_code: 'ZZA' },
    ]);
    const byProgram = await s.userIdsByProgram(['ZZA', 'ZZB']);
    expect(Object.fromEntries(byProgram)).toEqual({ ZZA: ['u1', 'u3'], ZZB: ['u2'] });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('ORDER BY'), [['ZZA', 'ZZB']]);
  });

  it('asks for one student only when a student id is given', async () => {
    const { query, service: s } = service([{ user_id: 'u1', program_code: 'ZZA' }]);
    expect(Object.fromEntries(await s.userIdsByProgram(['ZZA'], 'u1'))).toEqual({ ZZA: ['u1'] });
    expect(query).toHaveBeenCalledWith(expect.not.stringContaining('ORDER BY'), [['ZZA'], 'u1']);
  });
});

describe('OnboardingService.save', () => {
  const dto: OnboardingDto = {
    program: 'APCS',
    cohort: 2024,
    targetGraduationTerm: { year: 2027, number: 2 },
    creditsPerTerm: 18,
    internshipTerm: 'none',
    finished: true,
  };
  const saving = (saved: OnboardingDto | null) => {
    const query = vi.fn().mockResolvedValue(undefined);
    const findOneBy = vi.fn().mockResolvedValue(saved && asRow(saved, new Date()));
    return { query, service: new OnboardingService(databaseWith(query), { findOneBy } as unknown as Repository<OnboardingAnswers>, clock) };
  };

  it('writes every column in one upsert, then reads the answers back', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const findOneBy = vi.fn().mockResolvedValue(asRow(dto, new Date()));
    const service = new OnboardingService(databaseWith(query), { findOneBy } as unknown as Repository<OnboardingAnswers>, clock);
    await expect(service.save('u1', dto)).resolves.toEqual(dto);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]?.[1]).toEqual(['u1', 'APCS', 2024, 2027, 2, 18, null, null, true, true]);
    expect(findOneBy).toHaveBeenCalledWith({ userId: 'u1' });
  });

  it('names every column of the table in the insert and in the update, except the ones a save must not set', async () => {
    const { query, service } = saving(dto);
    await service.save('u1', dto);
    const [insert, update] = String(query.mock.calls[0]![0]).split('DO UPDATE SET');
    const columns = getMetadataArgsStorage().filterColumns(OnboardingAnswers).map(({ options }) => `"${options.name}"`);
    expect(columns.filter((column) => !insert!.includes(column))).toEqual(['"created_at"', '"updated_at"']);
    expect(columns.filter((column) => !update!.includes(`${column} = `))).toEqual(['"user_id"', '"created_at"']);
  });

  it('does not read anything back when the write fails', async () => {
    const findOneBy = vi.fn().mockResolvedValue(null);
    const service = new OnboardingService(databaseWith(vi.fn().mockRejectedValue(new Error('db down'))), { findOneBy } as unknown as Repository<OnboardingAnswers>, clock);
    await expect(service.save('u1', dto)).rejects.toThrow('db down');
    expect(findOneBy).toHaveBeenCalledOnce();
  });

  it.each([
    [{ program: 'CLC', cohort: 2025 }, 'program must be one of: APCS, or null'],
    [{ program: 'APCS', cohort: 2026 }, 'cohort must be one of 2024, 2025 for APCS'],
  ])('refuses %j, a cohort the data does not offer, writing nothing (USER-01b, #427)', async (choice, message) => {
    const query = vi.fn().mockResolvedValue(undefined);
    const service = new OnboardingService(databaseWith(query), { findOneBy: vi.fn().mockResolvedValue(null) } as unknown as Repository<OnboardingAnswers>, clock);
    await expect(service.save('u1', { ...dto, ...choice })).rejects.toMatchObject({ response: { statusCode: 400, code: 'validation_failed', message: [message] } });
    expect(query).not.toHaveBeenCalled();
  });

  it('keeps a saved cohort the data no longer offers, so another answer can still change (#427)', async () => {
    const withdrawn: OnboardingDto = { ...dto, cohort: 2023 };
    const query = vi.fn().mockResolvedValue(undefined);
    const service = new OnboardingService(databaseWith(query), { findOneBy: vi.fn().mockResolvedValue(asRow(withdrawn, new Date())) } as unknown as Repository<OnboardingAnswers>, clock);
    await service.save('u1', { ...withdrawn, creditsPerTerm: 20 });
    expect(query).toHaveBeenCalledOnce();
  });

  describe('goal term window, from the current term to term 3 eight academic years ahead (B1 §6 item 4)', () => {
    const refusal = (fields: string[]) => ({
      response: { statusCode: 400, code: 'validation_failed', message: fields.map((field) => `${field} must be from 2026–2027 term 1 (the current term) to 2034–2035 term 3`) },
    });

    it.each(['targetGraduationTerm', 'internshipTerm'] as const)('%s: accepts the current term and term 3 eight academic years ahead', async (field) => {
      for (const term of [{ year: 2026, number: 1 }, { year: 2034, number: 3 }] as const) {
        const { query, service } = saving(null);
        await service.save('u1', { ...dto, [field]: term });
        expect(query).toHaveBeenCalledOnce();
      }
    });

    it.each(['targetGraduationTerm', 'internshipTerm'] as const)('%s: refuses a new past term and one more than eight academic years ahead, writing nothing', async (field) => {
      for (const term of [{ year: 2025, number: 3 }, { year: 2035, number: 1 }] as const) {
        const { query, service } = saving(dto);
        await expect(service.save('u1', { ...dto, [field]: term })).rejects.toMatchObject(refusal([field]));
        expect(query).not.toHaveBeenCalled();
      }
    });

    it('refuses term 2 as a new goal once term 3 has started in May, and accepts term 3 (#426)', async () => {
      const lateMay = { now: () => new Date('2026-05-20T03:00:00Z') };
      const onLateMay = () => {
        const query = vi.fn().mockResolvedValue(undefined);
        const findOneBy = vi.fn().mockResolvedValue(null);
        return { query, service: new OnboardingService(databaseWith(query), { findOneBy } as unknown as Repository<OnboardingAnswers>, lateMay) };
      };
      const refused = onLateMay();
      await expect(refused.service.save('u1', { ...dto, targetGraduationTerm: { year: 2025, number: 2 } })).rejects.toMatchObject({
        response: { statusCode: 400, message: ['targetGraduationTerm must be from 2025–2026 term 3 (the current term) to 2033–2034 term 3'] },
      });
      expect(refused.query).not.toHaveBeenCalled();
      const accepted = onLateMay();
      await accepted.service.save('u1', { ...dto, targetGraduationTerm: { year: 2025, number: 3 } });
      expect(accepted.query).toHaveBeenCalledOnce();
    });

    it('keeps saved terms the date has passed, so another answer can still change (#428)', async () => {
      const passed: OnboardingDto = { ...dto, targetGraduationTerm: { year: 2025, number: 3 }, internshipTerm: { year: 2025, number: 2 } };
      const { query, service } = saving(passed);
      await service.save('u1', { ...passed, creditsPerTerm: 20 });
      expect(query).toHaveBeenCalledOnce();
    });

    it('names a cohort that is not offered and a goal term outside the window in one refusal (#480)', async () => {
      const { query, service } = saving(null);
      await expect(service.save('u1', { ...dto, cohort: 2026, targetGraduationTerm: { year: 2035, number: 1 } })).rejects.toMatchObject({
        response: { statusCode: 400, code: 'validation_failed', message: ['cohort must be one of 2024, 2025 for APCS', refusal(['targetGraduationTerm']).response.message[0]] },
      });
      expect(query).not.toHaveBeenCalled();
    });

    it('refuses a past term that differs from the saved one, and names every such field', async () => {
      const passed: OnboardingDto = { ...dto, targetGraduationTerm: { year: 2025, number: 3 }, internshipTerm: { year: 2025, number: 2 } };
      const { service } = saving(passed);
      await expect(service.save('u1', { ...passed, targetGraduationTerm: { year: 2025, number: 2 }, internshipTerm: { year: 2025, number: 1 } })).rejects.toMatchObject(
        refusal(['targetGraduationTerm', 'internshipTerm']),
      );
    });
  });

  describe('clearing saved answers', () => {
    it('clears a saved program and cohort', async () => {
      const { query, service } = saving(dto);
      await service.save('u1', { ...dto, program: null, cohort: null });
      expect(query).toHaveBeenCalledOnce();
    });

    it('clears a saved target graduation term', async () => {
      const { query, service } = saving(dto);
      await service.save('u1', { ...dto, targetGraduationTerm: null });
      expect(query).toHaveBeenCalledOnce();
    });
  });
});
