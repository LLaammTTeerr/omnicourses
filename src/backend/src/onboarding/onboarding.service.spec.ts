import type { DataSource, Repository } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { OnboardingAnswers } from './onboarding-answers.entity.js';
import { OnboardingDto } from './onboarding.dto.js';
import { OnboardingService, toColumns, toOnboarding } from './onboarding.service.js';

const clock = { now: () => new Date('2026-11-09T03:00:00Z') };

const row = (columns: Partial<OnboardingAnswers>): OnboardingAnswers =>
  ({ userId: '00000000-0000-4000-8000-000000000000', finishedAt: null, createdAt: new Date(), updatedAt: new Date(), ...columns }) as OnboardingAnswers;

const asRow = (dto: OnboardingDto, finishedAt: Date | null) => row({ ...toColumns(dto), finishedAt });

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
  const service = new OnboardingService({} as DataSource, {} as Repository<OnboardingAnswers>, clock);

  it('offers the APCS 2024 cohort and refuses an unknown program or a cohort that is not offered', () => {
    expect(service.offers('APCS', 2024)).toBe(true);
    expect(service.offers('ZZPROG', 2024)).toBe(false);
    expect(service.offers('APCS', 1900)).toBe(false);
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

  it('writes every column in one upsert, then reads the answers back', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const findOneBy = vi.fn().mockResolvedValue(asRow(dto, new Date()));
    const service = new OnboardingService({ query } as unknown as DataSource, { findOneBy } as unknown as Repository<OnboardingAnswers>, clock);
    await expect(service.save('u1', dto)).resolves.toEqual(dto);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]?.[1]).toEqual(['u1', 'APCS', 2024, 2027, 2, 18, null, null, true, true]);
    expect(findOneBy).toHaveBeenCalledWith({ userId: 'u1' });
  });

  it('does not read anything back when the write fails', async () => {
    const findOneBy = vi.fn().mockResolvedValue(null);
    const service = new OnboardingService({ query: vi.fn().mockRejectedValue(new Error('db down')) } as unknown as DataSource, { findOneBy } as unknown as Repository<OnboardingAnswers>, clock);
    await expect(service.save('u1', dto)).rejects.toThrow('db down');
    expect(findOneBy).toHaveBeenCalledOnce();
  });

  describe('goal term window, from the current term to term 3 eight academic years ahead (B1 §6 item 4)', () => {
    const saving = (saved: OnboardingDto | null) => {
      const query = vi.fn().mockResolvedValue(undefined);
      const findOneBy = vi.fn().mockResolvedValue(saved && asRow(saved, new Date()));
      return { query, service: new OnboardingService({ query } as unknown as DataSource, { findOneBy } as unknown as Repository<OnboardingAnswers>, clock) };
    };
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

    it('keeps saved terms the date has passed, so another answer can still change (#428)', async () => {
      const passed: OnboardingDto = { ...dto, targetGraduationTerm: { year: 2025, number: 3 }, internshipTerm: { year: 2025, number: 2 } };
      const { query, service } = saving(passed);
      await service.save('u1', { ...passed, creditsPerTerm: 20 });
      expect(query).toHaveBeenCalledOnce();
    });

    it('refuses a past term that differs from the saved one, and names every such field', async () => {
      const passed: OnboardingDto = { ...dto, targetGraduationTerm: { year: 2025, number: 3 }, internshipTerm: { year: 2025, number: 2 } };
      const { service } = saving(passed);
      await expect(service.save('u1', { ...passed, targetGraduationTerm: { year: 2025, number: 2 }, internshipTerm: { year: 2025, number: 1 } })).rejects.toMatchObject(
        refusal(['targetGraduationTerm', 'internshipTerm']),
      );
    });
  });
});
