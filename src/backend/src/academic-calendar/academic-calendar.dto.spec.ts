import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateCalendarEventDto, UpdateCalendarEventDto } from './academic-calendar.dto.js';

const VALID_EVENT = { academicYear: 2026, kind: 'term_start', startsOn: '2026-09-07', title: 'Bắt đầu học kỳ 1' };

const refusedFields = (dto: typeof CreateCalendarEventDto | typeof UpdateCalendarEventDto, body: object) =>
  validateSync(plainToInstance(dto, body)).map((error) => error.property);

describe('calendar event sourceUrl', () => {
  const bodies = { create: (sourceUrl: string) => ({ ...VALID_EVENT, sourceUrl }), update: (sourceUrl: string) => ({ sourceUrl }) };
  const dtos = [
    ['create', CreateCalendarEventDto],
    ['update', UpdateCalendarEventDto],
  ] as const;

  it.each(dtos)('%s: accepts an https link to a public host', (name, dto) => {
    expect(refusedFields(dto, bodies[name]('https://example.edu.vn/thong-bao'))).toEqual([]);
  });

  it.each(dtos)('%s: refuses an https link to a host without a top-level domain', (name, dto) => {
    for (const url of ['https://localhost/x', 'https://intranet']) expect(refusedFields(dto, bodies[name](url)), url).toEqual(['sourceUrl']);
  });

  it.each(dtos)('%s: refuses an upper-case scheme even when https:// appears later in the link', (name, dto) => {
    expect(refusedFields(dto, bodies[name]('HTTPS://example.com/?r=https://x'))).toEqual(['sourceUrl']);
  });
});
