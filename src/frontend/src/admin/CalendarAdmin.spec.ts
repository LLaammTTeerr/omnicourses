import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouterView } from 'vue-router';
import { ADD_DROP, HOLIDAY, PROGRAM, REGISTRATION, TERM_START, calendar, event } from '../calendar/testing/fixtures.js';
import { useLocale } from '../locale.js';
import { useToast } from '../shell/toast.js';
import { mockApi, sentBody, status, callsOf as calls, lost } from '../testing/fetch.js';
import { chooseOption, optionsOf } from '../testing/select.js';
import { setup } from '../testing/signed-in.js';
import { statusRegionOf, statusRegions } from '../testing/status-region.js';
import type { AcademicCalendar, CalendarEvent } from './api.js';
import type { UserGrants } from './grants.js';
import { ADMIN_MESSAGES } from './messages.js';
import { useAdminAccess } from './access.js';
import { adminPrograms, OTHER_PROGRAM_ID, PROGRAM_ID, BOTH_PROGRAMS, NO_PROGRAM_PERMISSION } from './testing/fixtures.js';
import { get, has } from './testing/screen.js';

const THIS_YEAR = new Date().getFullYear();
const schoolYear = (year: number) => `${year}–${year + 1}`;
const EVENTS_PATH = `/admin/programs/${PROGRAM_ID}/calendar-events`;

let wrapper: VueWrapper | undefined;
let savedByProgram: Record<string, AcademicCalendar>;
let own: UserGrants;

async function render(routes: Record<string, unknown> = {}, selectProgram = true) {
  let lastUrl = '';
  const baseFetch = mockApi({
    'GET /admin/grants': () => Response.json(own),
    'GET /admin/programs': adminPrograms(),
    'GET /academic-calendar': () => {
      const code = new URL(lastUrl).searchParams.get('program') ?? 'ZZEMPTY';
      return Response.json(savedByProgram[code] ?? { program: { ...PROGRAM, code }, events: [] });
    },
    ...routes,
  });
  const orig = baseFetch.getMockImplementation()!;
  baseFetch.mockImplementation((input, init) => {
    lastUrl = String(input);
    return orig(input, init);
  });

  const app = await setup('/admin');
  await app.router.push('/admin/calendar');
  wrapper = mount(RouterView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await flushPromises();
  if (selectProgram) {
    await chooseOption(wrapper.get('[data-test="admin-program"]'), 'ZZPROG · Chương trình thử');
    await flushPromises();
  }
  return { w: wrapper, fetch: baseFetch, ...app };
}

const eventRow = (w: VueWrapper, id: string) => w.get(`[data-test="event-row"][data-event-id="${id}"]`);
const submit = async (w: VueWrapper) => {
  await w.get('dialog[open] form').trigger('submit');
  await flushPromises();
};

const OUT_OF_DATE_VI = 'Dữ liệu đang hiện có thể đã cũ.';

describe('CalendarAdmin (F10): school calendar administration for a program administrator', () => {
  beforeEach(() => {
    own = BOTH_PROGRAMS;
    savedByProgram = {
      ZZEMPTY: { program: { id: OTHER_PROGRAM_ID, code: 'ZZEMPTY', nameVi: 'Chương trình thử chưa có khóa', nameEn: null }, events: [] },
      ZZPROG: calendar([TERM_START, ADD_DROP, REGISTRATION, HOLIDAY]),
    };
  });

  it('picks an editable program and lists its school dates (term, add_drop, registration, holiday) in Vietnamese and English', async () => {
    const { w, fetch } = await render({}, false);
    expect(optionsOf(get(w, 'admin-program'))).toEqual(['ZZEMPTY · Chương trình thử chưa có khóa', 'ZZPROG · Chương trình thử']);
    expect(get(w, 'admin-program').element.closest('label')).toBeNull();
    expect(get(w, 'no-events').text()).toContain(ADMIN_MESSAGES.vi.calendar.noEvents);
    expect(w.findAll('[data-test="add-event"]')).toHaveLength(1);

    await chooseOption(get(w, 'admin-program'), 'ZZPROG · Chương trình thử');
    await flushPromises();
    expect(fetch.mock.calls.map(([url]) => String(url))).toContainEqual(expect.stringContaining('/academic-calendar?program=ZZPROG'));
    expect(get(w, 'events-title').text()).toBe('4 mốc lịch năm học');

    expect(get(eventRow(w, TERM_START.id), 'event-kind').text()).toBe('Bắt đầu học kỳ');
    expect(get(eventRow(w, TERM_START.id), 'event-term').text()).toBe('HK1 · 2026–2027');
    expect(get(eventRow(w, ADD_DROP.id), 'event-kind').text()).toBe('Điều chỉnh đăng ký');
    expect(get(eventRow(w, REGISTRATION.id), 'event-kind').text()).toBe('Đăng ký học phần');
    expect(get(eventRow(w, REGISTRATION.id), 'event-kind').get('.chip').classes()).toEqual(['chip']);
    expect(get(eventRow(w, REGISTRATION.id), 'event-kind').find('.chip svg').exists()).toBe(true);
    expect(get(eventRow(w, REGISTRATION.id), 'event-term').text()).toBe('HK2 · 2026–2027');
    expect(get(eventRow(w, REGISTRATION.id), 'event-source').attributes('href')).toBe('https://example.edu.vn/thong-bao/dang-ky-hk2');
    expect(get(eventRow(w, HOLIDAY.id), 'event-term').text()).toBe('Cả năm 2026–2027');

    useLocale().set('en');
    await flushPromises();
    expect(get(w, 'events-title').text()).toBe('4 school dates');
    expect(eventRow(w, REGISTRATION.id).text()).toContain('Term 2 course registration');
    expect(get(eventRow(w, REGISTRATION.id), 'event-kind').text()).toBe('Course registration');
    expect(get(eventRow(w, ADD_DROP.id), 'event-kind').text()).toBe('Add and drop');
    expect(get(eventRow(w, HOLIDAY.id), 'event-term').text()).toBe('Whole year 2026–2027');
  });

  it('finds and sorts the dates, and opens one from its whole row', async () => {
    const { w } = await render();
    const ids = () => w.findAll('[data-test="event-row"]').map((row) => row.attributes('data-event-id'));
    await get(w, 'event-filter').setValue('dieu chinh');
    expect(ids()).toEqual([ADD_DROP.id]);
    await get(w, 'event-filter').setValue('');
    const dates = w.get('.admin-events thead').findAll('th')[3]!;
    await dates.get('button').trigger('click');
    expect(dates.attributes('aria-sort')).toBe('ascending');
    const starts = w.findAll('[data-test="event-dates"]').map((cell) => cell.attributes('data-starts-on')!);
    expect(starts).toEqual([...starts].sort());
    await get(eventRow(w, HOLIDAY.id), 'event-kind').trigger('click');
    await flushPromises();
    expect(w.get('dialog[open] h2').text()).toContain(HOLIDAY.title);
  });

  it('offers school years by name, and keeps the year of an old date in the list', async () => {
    savedByProgram.ZZPROG = calendar([{ ...HOLIDAY, academicYear: 2015 }]);
    const { w } = await render();
    await get(w, 'add-event').trigger('click');
    await flushPromises();
    const years = () => optionsOf(get(w.get('dialog[open]'), 'event-academicYear'));
    expect(years()).toContain(schoolYear(THIS_YEAR));
    expect(years()).not.toContain('2015–2016');
    await get(w.get('dialog[open]'), 'dialog-cancel').trigger('click');
    await flushPromises();
    await get(eventRow(w, HOLIDAY.id), 'event-edit').trigger('click');
    await flushPromises();
    expect(years()[0]).toBe('2015–2016');
    expect(get(w.get('dialog[open]'), 'event-academicYear').text()).toBe('2015–2016');
  });

  it('creates a new calendar event, reloads the saved list, shows a toast, and restores focus', async () => {
    const created: CalendarEvent = event({
      id: 'e-new',
      academicYear: 2026,
      term: 1,
      kind: 'registration',
      startsOn: '2026-08-20',
      endsOn: '2026-08-25',
      title: 'Đăng ký học phần HK1',
      titleEn: 'Term 1 registration',
      sourceUrl: 'https://example.edu.vn/hk1',
      notes: 'Theo thông báo phòng đào tạo',
    });
    const { w, fetch } = await render({
      [`POST ${EVENTS_PATH}`]: () => {
        savedByProgram.ZZPROG = calendar([created, ...savedByProgram.ZZPROG!.events]);
        return Response.json(created, { status: 201 });
      },
    });
    const add = get(w, 'add-event');
    (add.element as HTMLElement).focus();
    await add.trigger('click');
    await flushPromises();

    const dialog = w.get('dialog[open]');
    expect(dialog.get('h2').text()).toBe(ADMIN_MESSAGES.vi.calendar.dialogNew);
    await get(dialog, 'event-title').setValue('  Đăng ký học phần HK1 ');
    await get(dialog, 'event-titleEn').setValue(' Term 1 registration ');
    await chooseOption(get(dialog, 'event-kind-input'), 'Đăng ký học phần');
    await chooseOption(get(dialog, 'event-term-input'), 'Học kỳ 1');
    await chooseOption(get(dialog, 'event-academicYear'), schoolYear(THIS_YEAR));
    await get(dialog, 'event-startsOn').setValue('2026-08-20');
    await get(dialog, 'event-endsOn').setValue('2026-08-25');
    await get(dialog, 'event-sourceUrl').setValue('https://example.edu.vn/hk1');
    await get(dialog, 'event-notes-input').setValue('Theo thông báo phòng đào tạo');
    await submit(w);

    expect(sentBody(calls(fetch, 'POST')[0]![1])).toEqual({
      academicYear: THIS_YEAR,
      term: 1,
      kind: 'registration',
      startsOn: '2026-08-20',
      endsOn: '2026-08-25',
      title: 'Đăng ký học phần HK1',
      titleEn: 'Term 1 registration',
      sourceUrl: 'https://example.edu.vn/hk1',
      notes: 'Theo thông báo phòng đào tạo',
    });
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(useToast().message).toBe('Đã thêm mốc lịch “Đăng ký học phần HK1”.');
    expect(get(w, 'events-title').text()).toBe('5 mốc lịch năm học');
    expect(eventRow(w, 'e-new').text()).toContain('Đăng ký học phần HK1');
    expect(document.activeElement).toBe(add.element);
  });

  it('shows server validation errors per field and records permission_required refusals via admin/write.ts', async () => {
    const { w, fetch, pinia } = await render({
      [`POST ${EVENTS_PATH}`]: status(400, {
        statusCode: 400,
        code: 'validation_failed',
        message: [
          'title should not be empty',
          'kind must be one of the following values: term_start, term_end, registration, add_drop, exam_period, holiday, other',
          'endsOn: 2026-08-01 is before startsOn 2026-08-10',
        ],
      }),
      [`PATCH ${EVENTS_PATH}/${ADD_DROP.id}`]: NO_PROGRAM_PERMISSION,
    });

    await get(w, 'add-event').trigger('click');
    await flushPromises();
    await submit(w);

    expect(sentBody(calls(fetch, 'POST')[0]![1])).toEqual({
      academicYear: null,
      term: null,
      kind: null,
      startsOn: '',
      title: '',
      titleEn: null,
      sourceUrl: null,
      notes: null,
    });
    const dialog = w.get('dialog[open]');
    expect(dialog.get('[data-test="admin-problem"]').attributes('data-code')).toBe('validation_failed');
    expect(get(dialog, 'event-title').attributes('aria-invalid')).toBe('true');
    expect(dialog.get('#calendar-title-error').text()).toContain('title should not be empty');
    expect(get(dialog, 'event-endsOn').attributes('aria-invalid')).toBe('true');
    expect(dialog.get('#calendar-endsOn-error').text()).toContain('endsOn: 2026-08-01 is before startsOn 2026-08-10');
    await get(dialog, 'dialog-cancel').trigger('click');
    await flushPromises();

    await get(eventRow(w, ADD_DROP.id), 'event-edit').trigger('click');
    await flushPromises();
    await get(w.get('dialog[open]'), 'event-title').setValue('Điều chỉnh mới');
    await submit(w);
    expect(useAdminAccess(pinia).refusal).toEqual({ permission: 'program_admin' });
    expect(has(w, 'admin-refused')).toBe(true);
  });

  it.each([
    ['vi', ['Loại mốc lịch không được để trống'], ['Năm học không được để trống'], ['Ngày bắt đầu không được để trống'], ['Năm học phải từ 2000 trở lên']],
    ['en', ['Kind must not be empty'], ['Academic year must not be empty'], ['First day must not be empty'], ['Academic year must be at least 2000']],
  ] as const)('says once that an empty required field must not be empty, and keeps the limit a filled-in year broke (#556, %s)', async (lang, kind, emptyYear, startsOn, lowYear) => {
    const fieldError = (field: string, rule: string, values: Record<string, unknown> = {}) => ({ field, rule, each: false, values, message: `${field} broke ${rule}` });
    const yearErrors = [fieldError('academicYear', 'max', { max: 2100 }), fieldError('academicYear', 'min', { min: 2000 }), fieldError('academicYear', 'isInt')];
    const fieldErrors = [
      ...yearErrors,
      fieldError('kind', 'isIn', { allowed: ['term_start', 'term_end', 'registration', 'add_drop', 'exam_period', 'holiday', 'other'] }),
      fieldError('startsOn', 'isCalendarDate'),
    ];
    const refusal = (errors: typeof fieldErrors) => status(400, { statusCode: 400, code: 'validation_failed', message: errors.map((item) => item.message), fieldErrors: errors });
    let answer = refusal(fieldErrors);
    useLocale().set(lang);
    const { w } = await render({ [`POST ${EVENTS_PATH}`]: () => answer() });
    await get(w, 'add-event').trigger('click');
    await flushPromises();
    await submit(w);

    const dialog = w.get('dialog[open]');
    const lines = (field: string) => dialog.get(`#calendar-${field}-error`).findAll('span').map((line) => line.text());
    expect(lines('kind')).toEqual(kind);
    expect(lines('academicYear')).toEqual(emptyYear);
    expect(lines('startsOn')).toEqual(startsOn);

    answer = refusal([yearErrors[1]!]);
    await chooseOption(get(dialog, 'event-academicYear'), schoolYear(THIS_YEAR));
    await submit(w);
    expect(lines('academicYear')).toEqual(lowYear);
  });

  it('updates only changed fields of an event, and sends nothing when nothing changed', async () => {
    const updated: CalendarEvent = { ...ADD_DROP, endsOn: '2026-09-19', notes: 'Mở thêm 1 ngày' };
    const { w, fetch } = await render({
      [`PATCH ${EVENTS_PATH}/${ADD_DROP.id}`]: () => {
        savedByProgram.ZZPROG = calendar(savedByProgram.ZZPROG!.events.map((e) => (e.id === ADD_DROP.id ? updated : e)));
        return Response.json(updated);
      },
    });

    await get(eventRow(w, ADD_DROP.id), 'event-edit').trigger('click');
    await flushPromises();
    await submit(w);
    expect(calls(fetch, 'PATCH')).toHaveLength(0);
    expect(useToast().message).toBe(ADMIN_MESSAGES.vi.calendar.noChange);

    await get(eventRow(w, ADD_DROP.id), 'event-edit').trigger('click');
    await flushPromises();
    const dialog = w.get('dialog[open]');
    await get(dialog, 'event-endsOn').setValue('2026-09-19');
    await get(dialog, 'event-notes-input').setValue('Mở thêm 1 ngày');
    await submit(w);

    expect(sentBody(calls(fetch, 'PATCH')[0]![1])).toEqual({ endsOn: '2026-09-19', notes: 'Mở thêm 1 ngày' });
    expect(useToast().message).toBe(`Đã lưu mốc lịch “${ADD_DROP.title}”.`);
    await get(eventRow(w, ADD_DROP.id), 'event-edit').trigger('click');
    await flushPromises();
    expect((get(w.get('dialog[open]'), 'event-notes-input').element as HTMLTextAreaElement).value).toBe('Mở thêm 1 ngày');
  });

  it('asks for ModalDialog confirmation before deleting an event, and settles a lost answer by reloading', async () => {
    let deleteCall = 0;
    const { w, fetch } = await render({
      [`DELETE ${EVENTS_PATH}/${HOLIDAY.id}`]: () => {
        savedByProgram.ZZPROG = calendar(savedByProgram.ZZPROG!.events.filter((e) => e.id !== HOLIDAY.id));
        return new Response(null, { status: 204 });
      },
      [`DELETE ${EVENTS_PATH}/${TERM_START.id}`]: () => {
        deleteCall++;
        savedByProgram.ZZPROG = calendar(savedByProgram.ZZPROG!.events.filter((e) => e.id !== TERM_START.id));
        return lost();
      },
    });

    await get(eventRow(w, HOLIDAY.id), 'event-delete').trigger('click');
    await flushPromises();
    const confirm = w.get('dialog[open][role="alertdialog"]');
    expect(confirm.text()).toContain(HOLIDAY.title);
    await get(confirm, 'confirm-no').trigger('click');
    await flushPromises();
    expect(calls(fetch, 'DELETE')).toHaveLength(0);

    await get(eventRow(w, HOLIDAY.id), 'event-delete').trigger('click');
    await flushPromises();
    await get(w.get('dialog[open]'), 'confirm-yes').trigger('click');
    await flushPromises();
    expect(calls(fetch, 'DELETE')).toHaveLength(1);
    expect(useToast().message).toBe(`Đã xóa mốc lịch “${HOLIDAY.title}”.`);
    expect(w.find(`[data-test="event-row"][data-event-id="${HOLIDAY.id}"]`).exists()).toBe(false);

    vi.spyOn(console, 'error').mockImplementation(() => {});
    const regions = statusRegions(w);
    await get(eventRow(w, TERM_START.id), 'event-delete').trigger('click');
    await flushPromises();
    await get(w.get('dialog[open]'), 'confirm-yes').trigger('click');
    await flushPromises();
    expect(deleteCall).toBe(1);
    expect(get(w, 'admin-notice').text()).toBe(ADMIN_MESSAGES.vi.problem.confirmed);
    expect(regions).toContain(statusRegionOf(get(w, 'admin-notice')));
    useLocale().set('en');
    await flushPromises();
    expect(get(w, 'admin-notice').text()).toBe(ADMIN_MESSAGES.en.problem.confirmed);
    expect(w.find(`[data-test="event-row"][data-event-id="${TERM_START.id}"]`).exists()).toBe(false);
  });

  it.each([
    ['PATCH', 'event-edit', 'dialog-save', 'dialog-cancel'],
    ['DELETE', 'event-delete', 'confirm-yes', 'confirm-no'],
  ])('offers a reload once a %s finds that the date is already gone', async (method, opener, confirmed, closer) => {
    const { w } = await render({
      [`${method} ${EVENTS_PATH}/${HOLIDAY.id}`]: () => {
        savedByProgram.ZZPROG = calendar(savedByProgram.ZZPROG!.events.filter((e) => e.id !== HOLIDAY.id));
        return Response.json({ statusCode: 404, code: 'not_found', message: 'No such date' }, { status: 404 });
      },
    });
    await get(eventRow(w, HOLIDAY.id), opener).trigger('click');
    await flushPromises();
    if (method === 'PATCH') await get(w.get('dialog[open]'), 'event-notes-input').setValue('Ghi chú thử');
    await get(w.get('dialog[open]'), confirmed).trigger(method === 'PATCH' ? 'submit' : 'click');
    await flushPromises();
    await get(w.get('dialog[open]'), closer).trigger('click');
    await flushPromises();
    expect(document.activeElement?.id).toBe('calendar-reload');
    expect(get(w, 'calendar-stale').text()).toContain(OUT_OF_DATE_VI);
    expect(get(w, 'calendar-stale').text()).not.toContain('Chưa tải lại được');
    await get(w, 'calendar-reload').trigger('click');
    await flushPromises();
    expect(w.find(`[data-test="event-row"][data-event-id="${HOLIDAY.id}"]`).exists()).toBe(false);
    expect(has(w, 'calendar-stale')).toBe(false);
  });
});
