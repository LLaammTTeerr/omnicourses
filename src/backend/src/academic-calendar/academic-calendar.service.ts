import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { type FieldErrorDto, fieldProblem, fieldProblemFailed, notFound } from '../common/api-errors.js';
import { nullIfBlank, sentFields, yearOf } from '../common/field-validators.js';
import { Program } from '../curriculum/program.entity.js';
import { AdminWriteService } from '../admin-access/admin-write.service.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { AcademicCalendarEvent, type CalendarEventKind } from './academic-calendar-event.entity.js';
import {
  AcademicCalendarDto,
  AcademicCalendarEventDto,
  AcademicCalendarQueryDto,
  CalendarProgramDto,
  CreateCalendarEventDto,
  UpdateCalendarEventDto,
} from './academic-calendar.dto.js';

interface EventDates {
  academicYear: number;
  startsOn: string;
  endsOn: string;
}

export function datesProblem({ academicYear, startsOn, endsOn }: EventDates): FieldErrorDto | null {
  if (endsOn < startsOn) return fieldProblem('endsOn', 'endsBeforeStart', `endsOn: ${endsOn} is before startsOn ${startsOn}`, { value: endsOn, against: startsOn });
  const year = yearOf(startsOn);
  if (year !== academicYear && year !== academicYear + 1) {
    return fieldProblem('startsOn', 'startsOutsideAcademicYear', `startsOn: ${startsOn} is outside the academic year ${academicYear}–${academicYear + 1}`, { value: startsOn, academicYear });
  }
  return null;
}

export type CalendarEventStart = Pick<AcademicCalendarEvent, 'id' | 'academicYear' | 'term' | 'kind' | 'startsOn' | 'endsOn' | 'title' | 'titleEn'> & { programCode: string };

const EVENT_FIELDS = Object.keys({
  academicYear: true,
  term: true,
  kind: true,
  startsOn: true,
  endsOn: true,
  title: true,
  titleEn: true,
  sourceUrl: true,
  notes: true,
} satisfies Record<keyof CreateCalendarEventDto, true>) as (keyof CreateCalendarEventDto)[];

const OPTIONAL_TEXT = { titleEn: nullIfBlank, sourceUrl: nullIfBlank, notes: nullIfBlank };

function eventDto(e: AcademicCalendarEvent): AcademicCalendarEventDto {
  return {
    id: e.id,
    academicYear: e.academicYear,
    term: e.term,
    kind: e.kind,
    startsOn: e.startsOn,
    endsOn: e.endsOn,
    title: e.title,
    titleEn: e.titleEn,
    sourceUrl: e.sourceUrl,
    notes: e.notes,
    updatedAt: e.updatedAt,
  };
}

const programDto = (p: Program): CalendarProgramDto => ({ id: p.id, code: p.code, nameVi: p.nameVi, nameEn: p.nameEn });

@Injectable()
export class AcademicCalendarService {
  constructor(
    private readonly db: DataSource,
    private readonly writes: AdminWriteService,
    private readonly onboarding: OnboardingService,
  ) {}

  async list(callerId: string, query: AcademicCalendarQueryDto): Promise<AcademicCalendarDto> {
    if (query.from && query.to && query.to < query.from) throw fieldProblemFailed(fieldProblem('to', 'toBeforeFrom', `to: ${query.to} is before from ${query.from}`, { value: query.to, against: query.from }));
    const code = query.program ?? (await this.onboarding.answersFor(callerId)).program;
    if (!code) return { program: null, events: [] };
    const program = await this.db.getRepository(Program).findOneBy({ code });
    if (!program) {
      if (query.program) throw notFound(`No program with code ${query.program}`);
      return { program: null, events: [] };
    }
    const events = this.db
      .getRepository(AcademicCalendarEvent)
      .createQueryBuilder('e')
      .where('e.programId = :programId', { programId: program.id });
    if (query.academicYear !== undefined) events.andWhere('e.academicYear = :year', { year: query.academicYear });
    if (query.from) events.andWhere('e.endsOn >= :from', { from: query.from });
    if (query.to) events.andWhere('e.startsOn <= :to', { to: query.to });
    const found = await events.orderBy('e.startsOn', 'ASC').addOrderBy('e.endsOn', 'ASC').addOrderBy('e.title', 'ASC').addOrderBy('e.id', 'ASC').getMany();
    return { program: programDto(program), events: found.map(eventDto) };
  }

  async startingOn(days: readonly string[], kinds: readonly CalendarEventKind[]): Promise<CalendarEventStart[]> {
    if (!days.length || !kinds.length) return [];
    const events = await this.db
      .getRepository(AcademicCalendarEvent)
      .createQueryBuilder('e')
      .innerJoinAndSelect('e.program', 'p')
      .where('e.startsOn IN (:...days)', { days })
      .andWhere('e.kind IN (:...kinds)', { kinds })
      .orderBy('e.startsOn', 'ASC')
      .addOrderBy('e.id', 'ASC')
      .getMany();
    return events.map((e) => ({
      id: e.id,
      programCode: e.program.code,
      academicYear: e.academicYear,
      term: e.term,
      kind: e.kind,
      startsOn: e.startsOn,
      endsOn: e.endsOn,
      title: e.title,
      titleEn: e.titleEn,
    }));
  }

  create(callerId: string, programId: string, dto: CreateCalendarEventDto): Promise<AcademicCalendarEventDto> {
    return this.writes.run(callerId, { program: programId }, async (em) => {
      const dates = { academicYear: dto.academicYear, startsOn: dto.startsOn, endsOn: dto.endsOn ?? dto.startsOn };
      const problem = datesProblem(dates);
      if (problem) throw fieldProblemFailed(problem);
      const repo = em.getRepository(AcademicCalendarEvent);
      const saved = await repo.save(
        repo.create({
          term: null,
          titleEn: null,
          sourceUrl: null,
          notes: null,
          ...(sentFields(EVENT_FIELDS, dto, OPTIONAL_TEXT) as Partial<AcademicCalendarEvent>),
          ...dates,
          programId,
          createdBy: callerId,
          updatedBy: callerId,
        }),
      );
      return eventDto(await repo.findOneByOrFail({ id: saved.id }));
    });
  }

  update(callerId: string, programId: string, eventId: string, dto: UpdateCalendarEventDto): Promise<AcademicCalendarEventDto> {
    return this.writes.run(callerId, { program: programId }, async (em) => {
      const event = await eventIn(em, programId, eventId);
      const dates = { academicYear: dto.academicYear ?? event.academicYear, startsOn: dto.startsOn ?? event.startsOn, endsOn: dto.endsOn ?? event.endsOn };
      const problem = datesProblem(dates);
      if (problem) throw fieldProblemFailed(problem);
      const patch = sentFields(EVENT_FIELDS, dto, OPTIONAL_TEXT) as Partial<AcademicCalendarEvent>;
      const repo = em.getRepository(AcademicCalendarEvent);
      if (Object.keys(patch).length) await repo.update({ id: eventId }, { ...patch, updatedBy: callerId });
      return eventDto(await repo.findOneByOrFail({ id: eventId }));
    });
  }

  remove(callerId: string, programId: string, eventId: string): Promise<void> {
    return this.writes.run(callerId, { program: programId }, async (em) => {
      await eventIn(em, programId, eventId);
      await em.getRepository(AcademicCalendarEvent).delete({ id: eventId });
    });
  }
}

async function eventIn(em: EntityManager, programId: string, eventId: string): Promise<AcademicCalendarEvent> {
  const event = await em.getRepository(AcademicCalendarEvent).findOneBy({ id: eventId, programId });
  if (!event) throw notFound('No calendar date with this ID in this program');
  return event;
}
