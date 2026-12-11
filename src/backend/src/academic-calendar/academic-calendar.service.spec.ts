import { getMetadataArgsStorage } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { MAX_ACADEMIC_YEAR, MIN_ACADEMIC_YEAR, TERM_NUMBERS } from '../terms/term.js';
import { AcademicCalendarEvent, CALENDAR_EVENT_KINDS } from './academic-calendar-event.entity.js';
import type { DataSource, EntityManager } from 'typeorm';
import type { AdminWriteService } from '../admin-access/admin-write.service.js';
import type { OnboardingService } from '../onboarding/onboarding.service.js';
import type { AcademicCalendarQueryDto, CreateCalendarEventDto, UpdateCalendarEventDto } from './academic-calendar.dto.js';
import { AcademicCalendarService, datesProblem } from './academic-calendar.service.js';

describe('datesProblem', () => {
  it('accepts a one-day date and a range within the academic year', () => {
    expect(datesProblem({ academicYear: 2026, startsOn: '2026-09-07', endsOn: '2026-09-07' })).toBeNull();
    expect(datesProblem({ academicYear: 2026, startsOn: '2027-06-01', endsOn: '2027-08-15' })).toBeNull();
  });

  it('refuses an end before the start', () => {
    expect(datesProblem({ academicYear: 2026, startsOn: '2026-09-07', endsOn: '2026-09-06' })?.message).toMatch(/^endsOn: /);
  });

  it('refuses a first day outside the two calendar years of the academic year', () => {
    expect(datesProblem({ academicYear: 2026, startsOn: '2025-12-31', endsOn: '2026-01-02' })?.message).toMatch(/^startsOn: .*2026–2027/);
    expect(datesProblem({ academicYear: 2026, startsOn: '2028-01-01', endsOn: '2028-01-01' })?.message).toMatch(/^startsOn: /);
  });

  it('names the field, the rule and the dates of each problem', () => {
    expect(datesProblem({ academicYear: 2026, startsOn: '2026-09-07', endsOn: '2026-09-06' })).toEqual({
      field: 'endsOn',
      rule: 'endsBeforeStart',
      each: false,
      values: { value: '2026-09-06', against: '2026-09-07' },
      message: 'endsOn: 2026-09-06 is before startsOn 2026-09-07',
    });
    expect(datesProblem({ academicYear: 2026, startsOn: '2028-01-01', endsOn: '2028-01-01' })).toEqual({
      field: 'startsOn',
      rule: 'startsOutsideAcademicYear',
      each: false,
      values: { value: '2028-01-01', academicYear: 2026 },
      message: 'startsOn: 2028-01-01 is outside the academic year 2026–2027',
    });
  });
});

describe('the CHECK constraints of academic_calendar', () => {
  const checkOf = (name: string) => getMetadataArgsStorage().checks.find((check) => check.target === AcademicCalendarEvent && check.name === name)?.expression;

  it('allow exactly the kinds, terms and years the API accepts', () => {
    expect(checkOf('ck_academic_calendar_kind')).toBe(`"kind" IN (${CALENDAR_EVENT_KINDS.map((kind) => `'${kind}'`).join(', ')})`);
    expect(checkOf('ck_academic_calendar_term')).toBe(`"term" IN (${TERM_NUMBERS.join(', ')})`);
    expect(checkOf('ck_academic_calendar_academic_year')).toBe(`"academic_year" BETWEEN ${MIN_ACADEMIC_YEAR} AND ${MAX_ACADEMIC_YEAR}`);
  });
});

const CALLER = '00000000-0000-4000-8000-0000000000aa';
const PROGRAM_ID = '00000000-0000-4000-8000-0000000000bb';
const EVENT_ID = '00000000-0000-4000-8000-0000000000cc';
const UPDATED_AT = new Date('2026-12-01T00:00:00Z');
const PROGRAM = { id: PROGRAM_ID, code: 'ZZPROG', nameVi: 'Chương trình ZZ', nameEn: 'Program ZZ' };

const eventRow = (overrides: Record<string, unknown> = {}) => ({
  id: EVENT_ID,
  programId: PROGRAM_ID,
  academicYear: 2026,
  term: 1,
  kind: 'registration',
  startsOn: '2026-09-01',
  endsOn: '2026-09-05',
  title: 'Synthetic date',
  titleEn: null,
  sourceUrl: null,
  notes: null,
  updatedAt: UPDATED_AT,
  program: { code: 'ZZPROG' },
  ...overrides,
});

function chain(result: unknown[]) {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const name of ['where', 'andWhere', 'orderBy', 'addOrderBy', 'innerJoinAndSelect']) builder[name] = vi.fn().mockReturnValue(builder);
  builder.getMany = vi.fn().mockResolvedValue(result);
  return builder;
}

function calendarService(options: { program?: unknown; events?: unknown[]; onboardingProgram?: string | null } = {}) {
  const events = chain(options.events ?? [eventRow()]);
  const programs = { findOneBy: vi.fn().mockResolvedValue(options.program === undefined ? PROGRAM : options.program) };
  const eventRepo = {
    createQueryBuilder: vi.fn(() => events),
    create: vi.fn((fields: object) => fields),
    save: vi.fn(async (fields: object) => ({ ...fields, id: EVENT_ID })),
    findOneByOrFail: vi.fn(async () => eventRow()),
    findOneBy: vi.fn(async () => eventRow()),
    update: vi.fn(async () => undefined),
    delete: vi.fn(async () => undefined),
  };
  const getRepository = vi.fn((entity: unknown) => (entity === AcademicCalendarEvent ? eventRepo : programs));
  const db = { getRepository } as unknown as DataSource;
  const writes = { run: vi.fn((_caller: string, _need: unknown, write: (em: EntityManager) => unknown) => write({ getRepository } as unknown as EntityManager)) };
  const onboarding = { answersFor: vi.fn(async () => ({ program: options.onboardingProgram ?? null })) };
  const service = new AcademicCalendarService(db, writes as unknown as AdminWriteService, onboarding as unknown as OnboardingService);
  return { service, events, programs, eventRepo, writes, onboarding };
}

describe('AcademicCalendarService.list', () => {
  it('lists the dates of the asked program, by date, with the program', async () => {
    const { service, events, programs } = calendarService();
    const calendar = await service.list(CALLER, { program: 'ZZPROG' } as AcademicCalendarQueryDto);
    expect(calendar.program).toEqual(PROGRAM);
    expect(calendar.events).toEqual([expect.objectContaining({ id: EVENT_ID, title: 'Synthetic date', updatedAt: UPDATED_AT })]);
    expect(programs.findOneBy).toHaveBeenCalledWith({ code: 'ZZPROG' });
    expect(events.where).toHaveBeenCalledWith('e.programId = :programId', { programId: PROGRAM_ID });
    expect(events.andWhere).not.toHaveBeenCalled();
  });

  it('narrows by academic year and by the days the dates touch', async () => {
    const { service, events } = calendarService();
    await service.list(CALLER, { program: 'ZZPROG', academicYear: 2026, from: '2026-09-01', to: '2026-09-30' } as AcademicCalendarQueryDto);
    expect(events.andWhere!.mock.calls.map((call) => call[1])).toEqual([{ year: 2026 }, { from: '2026-09-01' }, { to: '2026-09-30' }]);
  });

  it('keeps a one-day window where from equals to', async () => {
    const { service } = calendarService();
    await expect(service.list(CALLER, { program: 'ZZPROG', from: '2026-09-01', to: '2026-09-01' } as AcademicCalendarQueryDto)).resolves.toMatchObject({ program: PROGRAM });
  });

  it('refuses a window that ends before it starts, before reading anything', async () => {
    const { service, programs } = calendarService();
    await expect(service.list(CALLER, { from: '2026-09-02', to: '2026-09-01' } as AcademicCalendarQueryDto)).rejects.toMatchObject({ status: 400 });
    expect(programs.findOneBy).not.toHaveBeenCalled();
  });

  it('uses the program of the caller’s onboarding when no program is asked for', async () => {
    const { service, programs, onboarding } = calendarService({ onboardingProgram: 'ZZPROG' });
    await service.list(CALLER, {} as AcademicCalendarQueryDto);
    expect(onboarding.answersFor).toHaveBeenCalledWith(CALLER);
    expect(programs.findOneBy).toHaveBeenCalledWith({ code: 'ZZPROG' });
  });

  it('is empty when the caller has no program, without looking one up', async () => {
    const { service, programs } = calendarService({ onboardingProgram: null });
    await expect(service.list(CALLER, {} as AcademicCalendarQueryDto)).resolves.toEqual({ program: null, events: [] });
    expect(programs.findOneBy).not.toHaveBeenCalled();
  });

  it('answers 404 for an asked program that does not exist, and empty for an onboarding program that is gone', async () => {
    await expect(calendarService({ program: null }).service.list(CALLER, { program: 'ZZNONE' } as AcademicCalendarQueryDto)).rejects.toMatchObject({ status: 404 });
    await expect(calendarService({ program: null, onboardingProgram: 'ZZGONE' }).service.list(CALLER, {} as AcademicCalendarQueryDto)).resolves.toEqual({ program: null, events: [] });
  });
});

describe('AcademicCalendarService.startingOn', () => {
  it('finds the dates that start on the given days, with their program code', async () => {
    const { service, events } = calendarService();
    await expect(service.startingOn(['2026-09-01'], ['registration'])).resolves.toEqual([
      { id: EVENT_ID, programCode: 'ZZPROG', academicYear: 2026, term: 1, kind: 'registration', startsOn: '2026-09-01', endsOn: '2026-09-05', title: 'Synthetic date', titleEn: null },
    ]);
    expect(events.where).toHaveBeenCalledWith('e.startsOn IN (:...days)', { days: ['2026-09-01'] });
    expect(events.andWhere).toHaveBeenCalledWith('e.kind IN (:...kinds)', { kinds: ['registration'] });
  });

  it('asks the database nothing for no days or no kinds', async () => {
    const { service, eventRepo } = calendarService();
    await expect(service.startingOn([], ['registration'])).resolves.toEqual([]);
    await expect(service.startingOn(['2026-09-01'], [])).resolves.toEqual([]);
    expect(eventRepo.createQueryBuilder).not.toHaveBeenCalled();
  });
});

describe('AcademicCalendarService.create', () => {
  const dto = { academicYear: 2026, kind: 'registration', startsOn: '2026-09-01', title: 'Synthetic date' } as CreateCalendarEventDto;

  it('saves a one-day date that ends the day it starts, as the caller, under the program', async () => {
    const { service, eventRepo, writes } = calendarService();
    await expect(service.create(CALLER, PROGRAM_ID, dto)).resolves.toMatchObject({ id: EVENT_ID });
    expect(writes.run).toHaveBeenCalledWith(CALLER, { program: PROGRAM_ID }, expect.any(Function));
    expect(eventRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ programId: PROGRAM_ID, startsOn: '2026-09-01', endsOn: '2026-09-01', term: null, titleEn: null, sourceUrl: null, notes: null, createdBy: CALLER, updatedBy: CALLER }),
    );
  });

  it('turns blank optional texts into null', async () => {
    const { service, eventRepo } = calendarService();
    await service.create(CALLER, PROGRAM_ID, { ...dto, titleEn: '  ', sourceUrl: '', notes: ' ' });
    expect(eventRepo.create).toHaveBeenCalledWith(expect.objectContaining({ titleEn: null, sourceUrl: null, notes: null }));
  });

  it('refuses dates that end before they start, saving nothing', async () => {
    const { service, eventRepo } = calendarService();
    await expect(service.create(CALLER, PROGRAM_ID, { ...dto, endsOn: '2026-08-31' })).rejects.toMatchObject({ status: 400 });
    expect(eventRepo.save).not.toHaveBeenCalled();
  });
});

describe('AcademicCalendarService.update', () => {
  it('changes only the fields sent, as the caller, and returns the saved date', async () => {
    const { service, eventRepo } = calendarService();
    await expect(service.update(CALLER, PROGRAM_ID, EVENT_ID, { title: 'Renamed', notes: ' ' } as UpdateCalendarEventDto)).resolves.toMatchObject({ id: EVENT_ID });
    expect(eventRepo.findOneBy).toHaveBeenCalledWith({ id: EVENT_ID, programId: PROGRAM_ID });
    expect(eventRepo.update).toHaveBeenCalledWith({ id: EVENT_ID }, { title: 'Renamed', notes: null, updatedBy: CALLER });
  });

  it('writes nothing when no field was sent', async () => {
    const { service, eventRepo } = calendarService();
    await service.update(CALLER, PROGRAM_ID, EVENT_ID, {} as UpdateCalendarEventDto);
    expect(eventRepo.update).not.toHaveBeenCalled();
  });

  it('checks the new dates against the dates already saved', async () => {
    const { service, eventRepo } = calendarService();
    await expect(service.update(CALLER, PROGRAM_ID, EVENT_ID, { endsOn: '2026-08-31' } as UpdateCalendarEventDto)).rejects.toMatchObject({ status: 400 });
    expect(eventRepo.update).not.toHaveBeenCalled();
  });

  it('answers 404 for a date that is not in this program', async () => {
    const { service, eventRepo } = calendarService();
    eventRepo.findOneBy.mockResolvedValueOnce(null as never);
    await expect(service.update(CALLER, PROGRAM_ID, EVENT_ID, { title: 'x' } as UpdateCalendarEventDto)).rejects.toMatchObject({ status: 404 });
  });
});

describe('AcademicCalendarService.remove', () => {
  it('deletes a date of the program', async () => {
    const { service, eventRepo } = calendarService();
    await expect(service.remove(CALLER, PROGRAM_ID, EVENT_ID)).resolves.toBeUndefined();
    expect(eventRepo.delete).toHaveBeenCalledWith({ id: EVENT_ID });
  });

  it('answers 404 and deletes nothing for a date that is not in this program', async () => {
    const { service, eventRepo } = calendarService();
    eventRepo.findOneBy.mockResolvedValueOnce(null as never);
    await expect(service.remove(CALLER, PROGRAM_ID, EVENT_ID)).rejects.toMatchObject({ status: 404 });
    expect(eventRepo.delete).not.toHaveBeenCalled();
  });
});
