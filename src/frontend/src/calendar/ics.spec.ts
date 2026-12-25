import { describe, expect, it } from 'vitest';
import { calendarDownload } from './ics.js';
import { event, EXAMS, HOLIDAY, REGISTRATION } from './testing/fixtures.js';

const TODAY = '2026-11-12';
const STAMP = new Date('2026-11-12T03:04:05.678Z');
const OCTETS_PER_LINE = 75;

const save = (events = [REGISTRATION], lang: 'vi' | 'en' = 'vi') => calendarDownload(events, lang, TODAY, STAMP)!;
const unfolded = (text: string) => text.replaceAll('\r\n ', '').split('\r\n');
const values = (text: string, name: string) => unfolded(text).filter((line) => line.startsWith(name)).map((line) => line.slice(line.indexOf(':') + 1));
const octets = (line: string) => new TextEncoder().encode(line).length;

describe('calendarDownload (school dates as an RFC 5545 file)', () => {
  it('writes one all-day event a school date, with the day after the last day as its end', () => {
    expect(save().text).toBe(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//OmniCourse//School dates//EN',
        'BEGIN:VEVENT',
        'UID:e-reg@omnicourse',
        'DTSTAMP:20261112T030405Z',
        'LAST-MODIFIED:20261101T020000Z',
        'DTSTART;VALUE=DATE:20261110',
        'DTEND;VALUE=DATE:20261121',
        'TRANSP:TRANSPARENT',
        'SUMMARY:Đăng ký học phần học kỳ 2 · HK2 2026–2027',
        'DESCRIPTION:Đăng ký trên cổng.\\nKiểm tra lịch thi trước.',
        'URL:https://example.edu.vn/thong-bao/dang-ky-hk2',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ]
        .map((line) => (octets(line) > OCTETS_PER_LINE ? expect.fail(line) : line))
        .join('\r\n'),
    );
  });

  it('ends a one-day date on the next day, and a range over New Year in the next year', () => {
    const { text } = save([HOLIDAY, EXAMS, event({ id: 'e-eve', kind: 'holiday', startsOn: '2026-12-31', title: 'Giao thừa' })]);
    expect(values(text, 'DTSTART')).toEqual(['20261120', '20261221', '20261231']);
    expect(values(text, 'DTEND')).toEqual(['20261121', '20270104', '20270101']);
  });

  it('names each date in the language asked for, with its term when it has one', () => {
    expect(values(save([REGISTRATION, HOLIDAY], 'en').text, 'SUMMARY')).toEqual(['Term 2 course registration · Term 2 2026–2027', HOLIDAY.title]);
  });

  it('escapes backslashes, semicolons, commas and every kind of line break', () => {
    const { text } = save([event({ id: 'e-x', kind: 'other', term: null, startsOn: '2026-11-20', title: 'a\\b;c,d\r\ne\nf\rg:h"i', notes: 'x\\n,' })]);
    expect(values(text, 'SUMMARY')).toEqual(['a\\\\b\\;c\\,d\\ne\\nf\\ng:h"i']);
    expect(values(text, 'DESCRIPTION')).toEqual(['x\\\\n\\,']);
    expect(text.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
  });

  it('leaves out the control characters a calendar file may not hold, but keeps tabs', () => {
    const { text } = save([
      event({ id: 'e-ctl', kind: 'other', term: null, startsOn: '2026-11-20', title: 'a\u0000b\u0001c\td\u007f', notes: 'e\u000bf\u000cg\u001bh\r\ni', sourceUrl: 'https://example.edu.vn/a\u0001b' }),
    ]);
    expect(values(text, 'SUMMARY')).toEqual(['abc\td']);
    expect(values(text, 'DESCRIPTION')).toEqual(['efgh\\ni']);
    expect(values(text, 'URL')).toEqual(['https://example.edu.vn/ab']);
  });

  it.each([
    { kind: 'Vietnamese', title: 'Đăng ký học phần học kỳ hè và điều chỉnh '.repeat(5).slice(0, 200) },
    { kind: 'four-byte', title: '🎓'.repeat(100) },
    { kind: 'one-byte', title: 'a'.repeat(200) },
  ])('folds a 200-character $kind title at 75 octets without cutting a character', ({ title }) => {
    const { text } = save([event({ id: 'e-long', kind: 'other', term: null, startsOn: '2026-11-20', title })]);
    const lines = text.split('\r\n');
    for (const line of lines) expect(octets(line), line).toBeLessThanOrEqual(OCTETS_PER_LINE);
    expect(lines.filter((line) => line.startsWith(' ')).length).toBeGreaterThan(1);
    expect(text).not.toContain('\uFFFD');
    expect(new TextDecoder('utf-8', { fatal: true }).decode(new TextEncoder().encode(text))).toBe(text);
    for (const line of lines) expect(line).not.toMatch(/\p{Surrogate}/u);
    expect(values(text, 'SUMMARY')).toEqual([title]);
  });

  it('keeps the UID of a date whenever and in whatever language it is saved', () => {
    const later = calendarDownload([{ ...REGISTRATION, title: 'Đổi tên', startsOn: '2026-11-11' }], 'en', TODAY, new Date('2027-01-01T00:00:00Z'))!;
    expect(values(later.text, 'UID')).toEqual(values(save().text, 'UID'));
  });

  it('saves this academic year and later, and names the file after the first year in it', () => {
    const past = event({ id: 'e-past', kind: 'holiday', academicYear: 2025, startsOn: '2026-05-01', title: 'Năm trước' });
    const next = event({ id: 'e-next', kind: 'holiday', academicYear: 2027, startsOn: '2027-09-02', title: 'Năm sau' });
    const both = save([past, REGISTRATION, next]);
    expect(both.name).toBe('omnicourse-2026-2027.ics');
    expect(values(both.text, 'UID')).toEqual(['e-reg@omnicourse', 'e-next@omnicourse']);
    expect(save([past, next]).name).toBe('omnicourse-2027-2028.ics');
  });

  it('keeps a date of last academic year that has not ended yet, under this year\'s name', () => {
    const running = event({ id: 'e-running', kind: 'exam_period', academicYear: 2025, term: 3, startsOn: '2026-08-30', endsOn: '2026-11-12', title: 'Thi học kỳ hè' });
    const file = save([running, REGISTRATION]);
    expect(values(file.text, 'UID')).toEqual(['e-running@omnicourse', 'e-reg@omnicourse']);
    expect(file.name).toBe('omnicourse-2026-2027.ics');
    expect(save([running]).name).toBe('omnicourse-2026-2027.ics');
  });

  it('marks no date as busy time', () => {
    expect(values(save([REGISTRATION, EXAMS]).text, 'TRANSP')).toEqual(['TRANSPARENT', 'TRANSPARENT']);
  });

  it.each([{ events: [] }, { events: [event({ id: 'e-past', kind: 'holiday', academicYear: 2025, startsOn: '2026-05-01', title: 'Năm trước' })] }])(
    'has nothing to save from $events.length dates of past years',
    ({ events }) => {
      expect(calendarDownload(events, 'vi', TODAY, STAMP)).toBeNull();
    },
  );
});
