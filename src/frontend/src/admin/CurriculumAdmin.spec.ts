import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { RouterView } from 'vue-router';
import type { Curriculum, Program } from '../curriculum/api.js';
import { useLocale } from '../locale.js';
import { useToast } from '../shell/toast.js';
import { mockApi, sentBody, status, callsOf as calls, lost, pathOf, writesOf as writes } from '../testing/fetch.js';
import { WARM_ROUTES_TIMEOUT_MS, warmRoutes } from '../testing/routes.js';
import { chooseOption, optionsOf } from '../testing/select.js';
import { setup } from '../testing/signed-in.js';
import { statusRegionOf, statusRegions } from '../testing/status-region.js';
import type { UserGrants } from './grants.js';
import { ADMIN_MESSAGES } from './messages.js';
import { useAdminAccess } from './access.js';
import {
  adminPrograms,
  BASE_GROUP,
  CATALOG_MAINTAINER,
  grants,
  NO_GRANTS,
  OTHER_PROGRAM_ID,
  programGrant,
  course,
  curriculum,
  CURRICULUM_2025_ID,
  CURRICULUM_ID,
  ELECTIVE_GROUP,
  group,
  GROUP_BASE_ID,
  GROUP_ELECTIVE_ID,
  PROGRAM_ADMIN,
  PROGRAM_ID,
  BOTH_PROGRAMS,
  NO_PROGRAM_PERMISSION,
} from './testing/fixtures.js';
import { get, has, type Scope } from './testing/screen.js';

const READ = 'GET /programs/ZZPROG/curricula/2024';
const COHORT = `/admin/programs/${PROGRAM_ID}/cohorts/${CURRICULUM_ID}`;
const GROUPS = `${COHORT}/requirement-groups`;
const NEW_GROUP_ID = '00000000-0000-4000-8000-000000000a09';
const ONLY_EMPTY_PROGRAM = grants({ programs: [programGrant({ programId: OTHER_PROGRAM_ID, programCode: 'ZZEMPTY' })] });
const NEW_COHORT_ID = '00000000-0000-4000-8000-0000000000c9';
const PROGRAM_DETAILS = {
  code: 'ZZPROG',
  nameVi: 'Chương trình thử',
  nameEn: null,
  faculty: 'Khoa thử',
  trainingType: null,
  cohortYears: [2024, 2025],
  offeredCohortYears: [2024],
} satisfies Program;
const cohortDetails = (overrides: Record<string, unknown> = {}) => ({
  id: CURRICULUM_ID,
  programId: PROGRAM_ID,
  cohortYear: 2024,
  code: 'ZZPROG2024',
  nameVi: 'CTĐT thử khóa 2024',
  nameEn: null,
  language: 'vi',
  totalCreditsMin: null,
  offered: false,
  updatedAt: '2026-11-25T02:00:00.000Z',
  ...overrides,
});

let wrapper: VueWrapper | undefined;

beforeAll(() => warmRoutes('admin-curriculum'), WARM_ROUTES_TIMEOUT_MS);
let saved: Curriculum;
let own: UserGrants;

async function render(routes: Record<string, unknown> = {}) {
  const fetch = mockApi({ 'GET /admin/grants': () => Response.json(own), 'GET /admin/programs': adminPrograms(), [READ]: () => Response.json(saved), ...routes });
  const app = await setup('/admin/curriculum');
  wrapper = mount(RouterView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await flushPromises();
  await chooseOption(wrapper.get('[data-test="admin-program"]'), 'ZZPROG · Chương trình thử');
  await flushPromises();
  return { w: wrapper, fetch, ...app };
}

const groupRow = (w: VueWrapper, name: string) => w.find(`[data-test="group-row"][data-group-name="${name}"]`);
const groupAction = async (w: VueWrapper, name: string, action: 'group-edit' | 'group-delete') => {
  await groupRow(w, name).get('[data-test="group-open"]').trigger('click');
  await flushPromises();
  return get(get(w, 'group-panel'), action);
};
const courseRow = (w: VueWrapper, code: string) => w.find(`[data-test="course-row"][data-course="${code}"]`);
const topDialog = (w: VueWrapper) => w.findAll('dialog[open]').at(-1)!;
const ruleButton = async (w: VueWrapper, code: string, rule: string) => {
  await get(courseRow(w, code), 'course-open').trigger('click');
  await flushPromises();
  return get(w.get('dialog[open][data-test="course-drawer"]'), rule);
};
const problem = (w: VueWrapper) => topDialog(w).get('[data-test="admin-problem"]');
const submit = async (w: VueWrapper) => {
  await topDialog(w).get('form').trigger('submit');
  await flushPromises();
};

describe('CurriculumAdmin (F12, UC-11): the curriculum editor of a program administrator', () => {
  beforeEach(() => {
    saved = curriculum();
    own = BOTH_PROGRAMS;
  });

  it('offers only the programs and cohorts the API lists for this user, and shows the groups of the chosen cohort', async () => {
    const { w } = await render();
    expect(w.get('[data-test="admin-tabs"]').findAll('a').map((a) => a.text())).toEqual(['Tổng quan', 'Nhóm yêu cầu', 'Lịch năm học', 'Nhập CSV']);
    expect(optionsOf(get(w, 'admin-program'))).toEqual(['ZZEMPTY · Chương trình thử chưa có khóa', 'ZZPROG · Chương trình thử']);
    expect(optionsOf(get(w, 'admin-cohort'))).toEqual(['Khóa 2024', 'Khóa 2025']);
    expect(get(w, 'admin-program').attributes('aria-label')).toBe(ADMIN_MESSAGES.vi.curriculum.program);
    expect(get(w, 'admin-cohort').attributes('aria-label')).toBe(ADMIN_MESSAGES.vi.curriculum.cohort);
    expect(get(w, 'admin-program').element.closest('label')).toBeNull();
    expect(get(w, 'admin-cohort').element.closest('label')).toBeNull();
    expect(get(w, 'groups-title').text()).toBe('2 nhóm');
    expect(w.findAll('[data-test="group-row"]').map((row) => row.findAll('th, td').slice(0, 3).map((cell) => cell.text()))).toEqual([
      ['Kiến thức cơ sở thử', '12 tín chỉ', '3 học phần'],
      ['Tự chọn thử', 'Tối thiểu 8 tín chỉ', '0 học phần'],
    ]);
    expect(get(w, 'group-panel').get('h3').text()).toBe('Kiến thức cơ sở thử · 3 học phần');
    expect(get(w, 'group-kind').text()).toBe('Bắt buộc');
    expect(has(w, 'group-note')).toBe(false);
    expect(groupRow(w, BASE_GROUP.name).get('[data-test="group-open"]').attributes('aria-expanded')).toBe('true');
    expect(groupRow(w, BASE_GROUP.name).get('[data-test="group-open"]').attributes('aria-controls')).toBe('group-panel');
    expect(w.findAll('[data-test="course-row"]').map((row) => row.attributes('data-course'))).toEqual(['ZZ101', 'ZZ102', 'ZZ103']);
  });

  it('names each program, cohort and group button with the words it shows, open or not, so a speech user can say them', async () => {
    const { w } = await render();
    const groupButtons = [BASE_GROUP.name, ELECTIVE_GROUP.name].flatMap((name) => groupRow(w, name).findAll('button'));
    for (const button of [get(w, 'program-edit'), get(w, 'cohort-edit'), ...groupButtons]) expect(button.attributes('aria-label') ?? button.text()).toContain(button.text());
  });

  it('builds no control for what has no route: no program creation here, no credit-total or training-type box', async () => {
    const { w } = await render();
    expect(w.text()).not.toMatch(/Thêm chương trình/);
    expect(w.find('input[type="file"]').exists()).toBe(false);
    expect(get(w, 'open-import').attributes('href')).toBe(`/admin/import?type=group_links&program=${PROGRAM_ID}&cohort=${CURRICULUM_ID}`);
    await get(w, 'add-group').trigger('click');
    await flushPromises();
    expect(topDialog(w).findAll('input, textarea').map((field) => field.attributes('id') ?? field.attributes('name'))).toEqual(['group-name', 'group-kind', 'group-kind', 'group-notes']);
    expect(get(w, 'group-panel').get('.icon-label').attributes('title')).toBe(ADMIN_MESSAGES.vi.curriculum.totalsReadOnly);
  });

  it('shows "not recorded" (null) differently from "none" ([]), in words, for prerequisites and offering terms', async () => {
    const { w } = await render();
    const cells = (code: string) => [get(courseRow(w, code), 'prerequisites'), get(courseRow(w, code), 'offering-terms')] as const;
    expect(cells('ZZ101').map((cell) => [cell.attributes('data-state'), cell.text()])).toEqual([
      ['none', 'Không có'],
      ['recorded', 'HK1, HK3'],
    ]);
    expect(cells('ZZ102').map((cell) => [cell.attributes('data-state'), cell.text()])).toEqual([
      ['recorded', 'ZZ101'],
      ['not-recorded', 'Chưa ghi nhận'],
    ]);
    expect(cells('ZZ103').map((cell) => [cell.attributes('data-state'), cell.text()])).toEqual([
      ['not-recorded', 'Chưa ghi nhận'],
      ['not-recorded', 'Chưa ghi nhận'],
    ]);
    useLocale().set('en');
    await flushPromises();
    expect(cells('ZZ101').map((cell) => cell.text())).toEqual(['None', 'Term 1, Term 3']);
    expect(cells('ZZ103').map((cell) => cell.text())).toEqual(['Not recorded', 'Not recorded']);
    expect(courseRow(w, 'ZZ101').text()).toContain('Test course ZZ101');
  });

  it('creates a group with what was typed, then shows what the API saved and puts the focus back', async () => {
    const created = group(NEW_GROUP_ID, 'Nhóm thử mới', { kind: 'elective', officialNotes: 'Ghi chú thử' });
    const { w, fetch } = await render({
      [`POST ${GROUPS}`]: () => {
        saved = curriculum([BASE_GROUP, created, ELECTIVE_GROUP]);
        return Response.json({ ...created, curriculumId: CURRICULUM_ID, updatedAt: '2026-11-24T02:00:00.000Z', courses: undefined }, { status: 201 });
      },
    });
    const add = get(w, 'add-group');
    (add.element as HTMLElement).focus();
    await add.trigger('click');
    await flushPromises();
    const dialog = topDialog(w);
    expect(dialog.get('h2').text()).toBe(ADMIN_MESSAGES.vi.curriculum.groupNew);
    await get(dialog, 'group-name').setValue('  Nhóm thử mới ');
    await get(dialog, 'group-kind-elective').setValue(true);
    await get(dialog, 'group-notes').setValue('Ghi chú thử');
    await submit(w);

    expect(sentBody(calls(fetch, 'POST')[0]![1])).toEqual({ name: '  Nhóm thử mới ', kind: 'elective', officialNotes: 'Ghi chú thử' });
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(useToast().message).toBe('Đã thêm nhóm Nhóm thử mới.');
    expect(get(w, 'groups-title').text()).toBe('3 nhóm');
    expect(get(w, 'group-panel').attributes('data-group-id')).toBe(NEW_GROUP_ID);
    expect(get(w, 'no-courses').text()).toBe(ADMIN_MESSAGES.vi.curriculum.noCourses);
    expect(document.activeElement).toBe(add.element);
  });

  it('on a narrow screen opens the drawer of a new group, and closes it once the group is deleted', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: media === '(max-width: 1099px)', media, addEventListener: () => {}, removeEventListener: () => {} }));
    onTestFinished(() => void vi.unstubAllGlobals());
    const created = group(NEW_GROUP_ID, 'Nhóm thử mới', { kind: 'elective' });
    const { w } = await render({
      [`POST ${GROUPS}`]: () => {
        saved = curriculum([BASE_GROUP, created, ELECTIVE_GROUP]);
        return Response.json({ ...created, curriculumId: CURRICULUM_ID, updatedAt: '2026-11-24T02:00:00.000Z', courses: undefined }, { status: 201 });
      },
      [`DELETE ${GROUPS}/${NEW_GROUP_ID}`]: () => {
        saved = curriculum([BASE_GROUP, ELECTIVE_GROUP]);
        return new Response(null, { status: 204 });
      },
    });
    expect(w.find('dialog[open]').exists()).toBe(false);
    await get(w, 'add-group').trigger('click');
    await flushPromises();
    await get(topDialog(w), 'group-name').setValue('Nhóm thử mới');
    await get(topDialog(w), 'group-kind-elective').setValue(true);
    await submit(w);
    expect(get(topDialog(w), 'group-panel').attributes('data-group-id')).toBe(NEW_GROUP_ID);
    expect(groupRow(w, 'Nhóm thử mới').get('[data-test="group-open"]').attributes('aria-expanded')).toBe('true');

    await get(topDialog(w), 'group-delete').trigger('click');
    await flushPromises();
    await get(topDialog(w), 'confirm-yes').trigger('click');
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(false);
  });

  it('sends a form with nothing chosen as it is, and shows the API\'s field errors under the fields they name (UC-11 A3)', async () => {
    const { w, fetch } = await render({
      [`POST ${GROUPS}`]: status(400, {
        statusCode: 400,
        code: 'validation_failed',
        message: ['name should not be empty', 'kind must be one of the following values: compulsory, elective', 'property creditsTotal should not exist'],
      }),
    });
    await get(w, 'add-group').trigger('click');
    await flushPromises();
    await submit(w);
    expect(sentBody(calls(fetch, 'POST')[0]![1])).toEqual({ name: '', kind: null, officialNotes: null });

    const dialog = topDialog(w);
    expect(problem(w).attributes('data-code')).toBe('validation_failed');
    expect(problem(w).get('p').text()).toBe(ADMIN_MESSAGES.vi.problem.validation);
    expect(problem(w).findAll('li').map((li) => [li.text(), li.attributes('lang')])).toEqual([['property creditsTotal should not exist', 'en']]);
    const name = get(dialog, 'group-name');
    expect(name.attributes('aria-invalid')).toBe('true');
    expect(name.attributes('aria-describedby')!.split(' ').map((id) => document.getElementById(id)?.textContent?.trim())).toEqual([
      'name should not be empty',
    ]);
    expect(dialog.get('#group-kind-error').text()).toBe('kind must be one of the following values: compulsory, elective');
    expect(get(w, 'groups-title').text()).toBe('2 nhóm');
  });

  it('words each field error the API names by field and rule in the page language, naming the field by its label, and keeps an unknown rule in English (#154)', async () => {
    const fieldErrors = [
      { field: 'name', rule: 'isNotEmpty', each: false, values: {}, message: 'name should not be empty' },
      { field: 'kind', rule: 'isIn', each: false, values: { allowed: ['compulsory', 'elective'] }, message: 'kind must be one of the following values: compulsory, elective' },
      { field: 'officialNotes', rule: 'zzNewRule', each: false, values: {}, message: 'officialNotes broke a new rule' },
      { field: 'creditsTotal', rule: 'whitelistValidation', each: false, values: {}, message: 'creditsTotal: property creditsTotal should not exist' },
    ];
    const { w } = await render({
      [`POST ${GROUPS}`]: status(400, { statusCode: 400, code: 'validation_failed', message: fieldErrors.map((error) => error.message), fieldErrors }),
    });
    await get(w, 'add-group').trigger('click');
    await flushPromises();
    await get(topDialog(w), 'group-kind-elective').setValue(true);
    await get(topDialog(w), 'group-notes').setValue('Ghi chú thử');
    await submit(w);

    const dialog = topDialog(w);
    expect(problem(w).get('p').text()).toBe(ADMIN_MESSAGES.vi.problem.validation);
    expect(problem(w).findAll('li').map((li) => [li.text(), li.attributes('lang')])).toEqual([['Máy chủ không nhận trường creditsTotal', undefined]]);
    const spans = (id: string) => dialog.get(id).findAll('span').map((span) => [span.text(), span.attributes('lang')]);
    expect(dialog.get('#group-name-error').attributes('lang')).toBeUndefined();
    expect(spans('#group-name-error')).toEqual([['Tên nhóm không được để trống', undefined]]);
    expect(spans('#group-kind-error')).toEqual([['Loại nhóm phải là một trong các giá trị: compulsory, elective', undefined]]);
    expect(spans('#group-notes-error')).toEqual([['officialNotes broke a new rule', 'en']]);
  });

  it('edits a group by sending only what changed', async () => {
    const { w, fetch } = await render({
      [`PATCH ${GROUPS}/${GROUP_ELECTIVE_ID}`]: () => {
        saved = curriculum([BASE_GROUP, { ...ELECTIVE_GROUP, name: 'Tự chọn thử (sửa)', officialNotes: null }]);
        return Response.json({});
      },
    });
    const edit = (await groupAction(w, ELECTIVE_GROUP.name, 'group-edit'));
    expect(edit.attributes('aria-label')).toBe('Sửa nhóm Tự chọn thử');
    (edit.element as HTMLElement).focus();
    await edit.trigger('click');
    await flushPromises();
    const dialog = topDialog(w);
    expect((get(dialog, 'group-name').element as HTMLInputElement).value).toBe('Tự chọn thử');
    expect((get(dialog, 'group-kind-elective').element as HTMLInputElement).checked).toBe(true);
    expect((get(dialog, 'group-notes').element as HTMLTextAreaElement).value).toBe('Chọn tối thiểu 8 tín chỉ.');
    await get(dialog, 'group-name').setValue('Tự chọn thử (sửa)');
    await get(dialog, 'group-notes').setValue('   ');
    await submit(w);
    expect(sentBody(calls(fetch, 'PATCH')[0]![1])).toEqual({ name: 'Tự chọn thử (sửa)', officialNotes: null });
    expect(useToast().message).toBe('Đã lưu nhóm Tự chọn thử (sửa).');
    expect(groupRow(w, 'Tự chọn thử (sửa)').exists()).toBe(true);
    expect(document.activeElement).toBe(get(get(w, 'group-panel'), 'group-edit').element);
  });

  it('sends nothing when the form is saved unchanged', async () => {
    const { w, fetch } = await render();
    await (await groupAction(w, ELECTIVE_GROUP.name, 'group-edit')).trigger('click');
    await flushPromises();
    await submit(w);
    expect(writes(fetch)).toEqual([]);
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(useToast().message).toBe('Không có gì thay đổi.');
  });

  it('discards an unsaved edit on Cancel and on Escape, and sends nothing (UC-11 A6)', async () => {
    const { w, fetch } = await render();
    const edit = (await groupAction(w, ELECTIVE_GROUP.name, 'group-edit'));
    (edit.element as HTMLElement).focus();
    await edit.trigger('click');
    await flushPromises();
    await get(topDialog(w), 'group-name').setValue('Tên chưa lưu');
    await get(topDialog(w), 'dialog-cancel').trigger('click');
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(document.activeElement).toBe(edit.element);

    await edit.trigger('click');
    await flushPromises();
    expect((get(topDialog(w), 'group-name').element as HTMLInputElement).value).toBe('Tự chọn thử');
    await get(topDialog(w), 'group-name').setValue('Tên chưa lưu');
    await topDialog(w).trigger('cancel');
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(writes(fetch)).toEqual([]);
    expect(groupRow(w, 'Tự chọn thử').exists()).toBe(true);
  });

  it('names the missing permission on 403 permission_required, and saves nothing (UC-11 A4)', async () => {
    const { w } = await render({
      [`PATCH ${GROUPS}/${GROUP_ELECTIVE_ID}`]: status(403, { statusCode: 403, code: 'permission_required', permission: 'program_admin', message: 'This needs the program_admin permission' }),
    });
    await (await groupAction(w, ELECTIVE_GROUP.name, 'group-edit')).trigger('click');
    await flushPromises();
    await get(topDialog(w), 'group-name').setValue('Tên khác');
    await submit(w);
    expect(problem(w).attributes('data-code')).toBe('permission_required');
    expect(problem(w).text()).toBe('Thao tác này cần quyền “Quản trị chương trình”. Tài khoản của bạn không có quyền đó. Chưa lưu gì.');
    expect(groupRow(w, 'Tự chọn thử').exists()).toBe(true);
  });

  it('says a duplicate name in words (409 duplicate_name)', async () => {
    const { w } = await render({ [`POST ${GROUPS}`]: status(409, { statusCode: 409, code: 'duplicate_name', message: 'This cohort already has a requirement group with this name' }) });
    await get(w, 'add-group').trigger('click');
    await flushPromises();
    await get(topDialog(w), 'group-name').setValue('Tự chọn thử');
    await get(topDialog(w), 'group-kind-elective').setValue(true);
    await submit(w);
    expect(problem(w).attributes('data-code')).toBe('duplicate_name');
    expect(problem(w).text()).toBe(ADMIN_MESSAGES.vi.problem.conflict.duplicate_name);
  });

  it('says in words how many saved plans still use a group it could not delete (UC-11 A5)', async () => {
    const { w } = await render({
      [`DELETE ${GROUPS}/${GROUP_ELECTIVE_ID}`]: status(409, { statusCode: 409, code: 'referenced_item', message: 'Saved plans use the group; it stays while they name it', references: ['3 saved plans use it'] }),
    });
    await (await groupAction(w, ELECTIVE_GROUP.name, 'group-delete')).trigger('click');
    await flushPromises();
    await get(topDialog(w), 'confirm-yes').trigger('click');
    await flushPromises();
    expect(problem(w).findAll('li').map((li) => li.text())).toEqual(['3 lộ trình đã lưu đang dùng nhóm này']);
  });

  it('asks before deleting a group, says what still uses it on a refusal, and deletes an empty one (UC-11 A5)', async () => {
    let linkedMeanwhile = true;
    const { w, fetch } = await render({
      [`DELETE ${GROUPS}/${GROUP_ELECTIVE_ID}`]: () =>
        linkedMeanwhile
          ? Response.json({ statusCode: 409, code: 'referenced_item', message: 'The group still links courses; remove them from it first', references: ['links ZZ101', 'links ZZ102'] }, { status: 409 })
          : new Response(null, { status: 204 }),
    });
    await (await groupAction(w, ELECTIVE_GROUP.name, 'group-delete')).trigger('click');
    await flushPromises();
    const dialog = topDialog(w);
    expect(dialog.attributes('role')).toBe('alertdialog');
    expect(dialog.text()).toContain('Xóa nhóm “Tự chọn thử”?');
    expect(writes(fetch)).toEqual([]);
    await get(dialog, 'confirm-yes').trigger('click');
    await flushPromises();
    expect(problem(w).attributes('data-code')).toBe('referenced_item');
    expect(problem(w).get('p').text()).toBe(ADMIN_MESSAGES.vi.problem.conflict.referenced_item);
    expect(problem(w).findAll('li').map((li) => li.text())).toEqual(['nhóm còn học phần ZZ101', 'nhóm còn học phần ZZ102']);
    await get(dialog, 'confirm-no').trigger('click');
    await flushPromises();
    expect(groupRow(w, ELECTIVE_GROUP.name).exists()).toBe(true);

    saved = curriculum([BASE_GROUP]);
    linkedMeanwhile = false;
    await (await groupAction(w, ELECTIVE_GROUP.name, 'group-delete')).trigger('click');
    await flushPromises();
    await get(topDialog(w), 'confirm-yes').trigger('click');
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(useToast().message).toBe('Đã xóa nhóm Tự chọn thử.');
    expect(w.findAll('[data-test="group-row"]')).toHaveLength(1);
    expect(document.activeElement?.id).toBe('add-group');
  });

  it.each([
    ['vi', 'Bỏ 3 học phần khỏi nhóm trước', 'Đóng'],
    ['en', 'Remove its 3 courses first', 'Close'],
  ] as const)('offers no delete for a group that still has courses, and says what to do first (%s)', async (lang, title, close) => {
    const { w, fetch } = await render();
    useLocale().set(lang);
    await (await groupAction(w, BASE_GROUP.name, 'group-delete')).trigger('click');
    await flushPromises();
    const dialog = topDialog(w);
    expect(dialog.get('h2').text()).toBe(title);
    expect(dialog.text()).toContain(BASE_GROUP.name);
    expect(dialog.findAll('button').map((button) => button.text())).toEqual([close]);
    await get(dialog, 'confirm-no').trigger('click');
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(writes(fetch)).toEqual([]);
  });

  it('names a group in the page language, once', async () => {
    saved = curriculum([{ ...BASE_GROUP, nameEn: 'Test foundation' }, ELECTIVE_GROUP]);
    const { w } = await render();
    expect(get(w, 'group-panel').get('h3').text()).toContain('Kiến thức cơ sở thử');
    useLocale().set('en');
    await flushPromises();
    expect(groupRow(w, BASE_GROUP.name).get('th').text()).toBe('Test foundation');
    expect(get(w, 'group-panel').get('h3').text()).toContain('Test foundation');
    expect(get(w, 'group-panel').text()).not.toContain('Kiến thức cơ sở thử');
    expect(get(w, 'group-delete').attributes('aria-label')).toBe('Delete the group Test foundation');
  });

  it('edits a rule from the course drawer only, and comes back to it', async () => {
    const { w } = await render();
    expect(courseRow(w, 'ZZ101').findAll('button').map((button) => button.attributes('data-test'))).toEqual(['course-open', 'unlink-course']);
    const edit = await ruleButton(w, 'ZZ101', 'edit-terms');
    (edit.element as HTMLElement).focus();
    await edit.trigger('click');
    await flushPromises();
    await get(topDialog(w), 'dialog-cancel').trigger('click');
    await flushPromises();
    expect(topDialog(w).attributes('data-test')).toBe('course-drawer');
    expect(document.activeElement).toBe(edit.element);
  });

  it('words the refusal of a malformed course code in the page language, naming the box by its label', async () => {
    const fieldError = { field: 'courseCode', rule: 'isCourseCode', each: false, values: { value: 'zz.1' }, message: 'courseCode: "zz.1" is not a course code (letters A-Z and digits, 2 to 20)' };
    const { w } = await render({
      [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/zz.1`]: status(400, { statusCode: 400, code: 'validation_failed', message: [fieldError.message], fieldErrors: [fieldError] }),
    });
    await get(w, 'link-code').setValue('zz.1');
    await get(w, 'group-panel').get('form').trigger('submit');
    await flushPromises();
    expect(w.get('#link-error').text()).toBe('Mã học phần: “zz.1” không phải là mã học phần (chữ A-Z và chữ số, dài 2 đến 20 ký tự)');
  });

  it('links a catalog course by its code, sent as typed, and shows it once the API has it', async () => {
    const link = `PUT ${GROUPS}/${GROUP_BASE_ID}/courses/%20zz104%20`;
    const { w, fetch } = await render({
      [link]: () => {
        saved = curriculum([{ ...BASE_GROUP, courses: [...BASE_GROUP.courses, course('ZZ104')] }, ELECTIVE_GROUP]);
        return new Response(null, { status: 204 });
      },
    });
    expect(get(w, 'link-submit').attributes('disabled')).toBeDefined();
    await get(w, 'link-code').setValue(' zz104 ');
    await get(w, 'group-panel').get('form').trigger('submit');
    await flushPromises();
    expect(calls(fetch, 'PUT').map(pathOf)).toEqual([`${GROUPS}/${GROUP_BASE_ID}/courses/%20zz104%20`]);
    expect(calls(fetch, 'PUT')[0]![1]!.body).toBeUndefined();
    expect(courseRow(w, 'ZZ104').exists()).toBe(true);
    expect(useToast().message).toBe('Đã thêm ZZ104 vào nhóm Kiến thức cơ sở thử.');
    expect((get(w, 'link-code').element as HTMLInputElement).value).toBe('');
    expect(document.activeElement?.id).toBe('link-code');
  });

  it('says when the catalog has no such course (404), and shows the API\'s refusal of a malformed code under the box (400)', async () => {
    const { w } = await render({
      [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/ZZ999`]: status(404, { statusCode: 404, code: 'not_found', message: 'No catalog course has the code ZZ999; a catalog maintainer adds it first' }),
      [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/zz.1`]: status(400, { statusCode: 400, code: 'validation_failed', message: 'courseCode: "zz.1" is not a course code (letters A-Z and digits, 2 to 20)' }),
    });
    await get(w, 'link-code').setValue('ZZ999');
    await get(w, 'group-panel').get('form').trigger('submit');
    await flushPromises();
    const note = get(w, 'group-panel').get('[data-test="admin-problem"]');
    expect(note.attributes('data-code')).toBe('not_found');
    expect(note.text()).toContain('Danh mục không có mã này');
    expect((get(w, 'link-code').element as HTMLInputElement).value).toBe('ZZ999');

    await get(w, 'link-code').setValue('zz.1');
    await get(w, 'group-panel').get('form').trigger('submit');
    await flushPromises();
    expect(get(w, 'link-code').attributes('aria-invalid')).toBe('true');
    expect(w.get('#link-error').text()).toBe('courseCode: "zz.1" is not a course code (letters A-Z and digits, 2 to 20)');
    expect(get(w, 'group-panel').get('[data-test="admin-problem"]').get('p').text()).toBe(ADMIN_MESSAGES.vi.problem.validation);
  });

  it('removes a course from a group after asking, and lists the rules that still name it on a refusal', async () => {
    const { w } = await render({
      [`DELETE ${GROUPS}/${GROUP_BASE_ID}/courses/ZZ101`]: status(409, {
        statusCode: 409,
        code: 'referenced_item',
        message: 'ZZ101 would leave the curriculum while its rules still name it; clear them first',
        references: ['prerequisites of ZZ101 are recorded', 'offering terms of ZZ101 are recorded', 'ZZ102 requires ZZ101'],
      }),
      [`DELETE ${GROUPS}/${GROUP_BASE_ID}/courses/ZZ103`]: () => {
        saved = curriculum([{ ...BASE_GROUP, courses: BASE_GROUP.courses.slice(0, 2) }, ELECTIVE_GROUP]);
        return new Response(null, { status: 204 });
      },
    });
    await get(courseRow(w, 'ZZ101'), 'unlink-course').trigger('click');
    await flushPromises();
    expect(topDialog(w).text()).toContain('ZZ101 sẽ rời nhóm “Kiến thức cơ sở thử” nhưng vẫn còn trong danh mục và các nhóm khác.');
    await get(topDialog(w), 'confirm-yes').trigger('click');
    await flushPromises();
    expect(problem(w).findAll('li').map((li) => li.text())).toEqual(['tiên quyết của ZZ101 đã được ghi nhận', 'kỳ mở của ZZ101 đã được ghi nhận', 'ZZ102 cần ZZ101 làm tiên quyết']);
    await get(topDialog(w), 'confirm-no').trigger('click');
    await flushPromises();
    expect(courseRow(w, 'ZZ101').exists()).toBe(true);

    await get(courseRow(w, 'ZZ103'), 'unlink-course').trigger('click');
    await flushPromises();
    await get(topDialog(w), 'confirm-yes').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="course-row"][data-course="ZZ103"]').exists()).toBe(false);
    expect(useToast().message).toBe('Đã bỏ ZZ103 khỏi nhóm.');
    expect(document.activeElement?.id).toBe('link-code');
  });

  it('finds a course by code or by name without accents, says when nothing matches, and clears the search', async () => {
    saved = curriculum([{ ...BASE_GROUP, courses: [course('ZZ101', { nameVi: 'Đại số thử' }), course('ZZ102', { nameVi: 'Lập trình thử' })] }, ELECTIVE_GROUP]);
    const { w } = await render();
    const codes = () => w.findAll('[data-test="course-row"]').map((row) => row.attributes('data-course'));
    await get(w, 'course-filter').setValue('dai so');
    expect(codes()).toEqual(['ZZ101']);
    await get(w, 'course-filter').setValue('zz102');
    expect(codes()).toEqual(['ZZ102']);
    await get(w, 'course-filter').setValue('không có');
    expect(get(w, 'no-match').text()).toContain('Không có học phần nào khớp “không có”');
    await get(w, 'no-match').get('button').trigger('click');
    expect(codes()).toEqual(['ZZ101', 'ZZ102']);
  });

  it('sorts the courses by a column, up, down and back to the recorded order, and says which way', async () => {
    saved = curriculum([{ ...BASE_GROUP, courses: [course('ZZ103', { credits: 4 }), course('ZZ101', { credits: 2 }), course('ZZ102', { credits: 3 })] }, ELECTIVE_GROUP]);
    const { w } = await render();
    const credits = () => w.get('.admin-courses thead').findAll('th')[3]!;
    const codes = () => w.findAll('[data-test="course-row"]').map((row) => row.attributes('data-course'));
    const seen = [[credits().attributes('aria-sort'), codes()]];
    for (let press = 0; press < 3; press++) {
      await credits().get('button').trigger('click');
      seen.push([credits().attributes('aria-sort'), codes()]);
    }
    expect(seen).toEqual([
      ['none', ['ZZ103', 'ZZ101', 'ZZ102']],
      ['ascending', ['ZZ101', 'ZZ102', 'ZZ103']],
      ['descending', ['ZZ103', 'ZZ102', 'ZZ101']],
      ['none', ['ZZ103', 'ZZ101', 'ZZ102']],
    ]);
  });

  it('opens a course beside the table from its whole row, with its other name and a way to edit each rule', async () => {
    const { w } = await render();
    await get(courseRow(w, 'ZZ101'), 'prerequisites').trigger('click');
    await flushPromises();
    const drawer = w.get('dialog[open][data-test="course-drawer"]');
    expect(drawer.text()).toContain('ZZ101');
    expect(get(drawer, 'course-other-name').text()).toBe('Test course ZZ101');
    expect(get(drawer, 'detail-terms').text()).toContain('HK1');
    await get(drawer, 'edit-terms').trigger('click');
    await flushPromises();
    expect(w.get('dialog[open][data-test="terms-dialog"]').get('h2').text()).toBe('Kỳ mở của ZZ101');
  });

  describe('offering terms of several courses at once', () => {
    const path = (code: string) => `${COHORT}/courses/${code}/offering-terms`;
    const save = (code: string) => (init: RequestInit) => {
      const { terms } = sentBody(init) as { terms: number[] };
      saved = curriculum([{ ...BASE_GROUP, courses: saved.requirementGroups[0]!.courses.map((item) => (item.code === code ? { ...item, offeringTerms: terms } : item)) }, ELECTIVE_GROUP]);
      return Response.json({ courseCode: code, terms });
    };

    it('counts what is missing once, and fills it in with one request a course', async () => {
      const { w, fetch } = await render({ [`PUT ${path('ZZ102')}`]: save('ZZ102'), [`PUT ${path('ZZ103')}`]: save('ZZ103') });
      expect(get(w, 'terms-gap').text()).toContain('Thiếu kỳ mở: 2/3');
      await get(w, 'fill-terms').trigger('click');
      await flushPromises();
      const dialog = topDialog(w);
      expect(dialog.get('h2').text()).toBe('Kỳ mở của 2 học phần');
      expect(get(dialog, 'dialog-save').attributes('disabled')).toBeDefined();
      await get(dialog, 'term-1').setValue(true);
      await submit(w);
      expect(calls(fetch, 'PUT').map((call) => [pathOf(call), sentBody(call[1])])).toEqual([
        [path('ZZ102'), { terms: [1], expected: null }],
        [path('ZZ103'), { terms: [1], expected: null }],
      ]);
      expect(useToast().message).toBe('Đã lưu kỳ mở của 2 học phần.');
      expect(has(w, 'fill-terms')).toBe(false);
    });

    it('sets the terms of the ticked courses only', async () => {
      const { w, fetch } = await render({ [`PUT ${path('ZZ101')}`]: save('ZZ101') });
      await get(courseRow(w, 'ZZ101'), 'pick-course').trigger('change');
      expect(get(w, 'terms-gap').text()).toContain('Đã chọn 1 học phần');
      await get(w, 'bulk-terms').trigger('click');
      await flushPromises();
      await get(topDialog(w), 'term-2').setValue(true);
      await submit(w);
      expect(calls(fetch, 'PUT').map(pathOf)).toEqual([path('ZZ101')]);
    });

    it('stops at the first refusal, keeps the form for the courses still left, and does not send the saved ones again', async () => {
      let refuse = true;
      const { w, fetch } = await render({
        [`PUT ${path('ZZ102')}`]: save('ZZ102'),
        [`PUT ${path('ZZ103')}`]: (init: RequestInit) => (refuse ? status(429, { statusCode: 429, message: 'x' })() : save('ZZ103')(init)),
      });
      await get(w, 'fill-terms').trigger('click');
      await flushPromises();
      await get(topDialog(w), 'term-1').setValue(true);
      await submit(w);
      expect(topDialog(w).get('h2').text()).toBe('Kỳ mở của 1 học phần');
      expect(problem(w).text()).toContain(ADMIN_MESSAGES.vi.problem.rateLimited);
      refuse = false;
      await submit(w);
      expect(calls(fetch, 'PUT').map(pathOf)).toEqual([path('ZZ102'), path('ZZ103'), path('ZZ103')]);
      expect(w.find('dialog[open]').exists()).toBe(false);
    });
  });

  describe('prerequisites of a course', () => {
    const RULE = (code: string) => `${COHORT}/courses/${code}/prerequisites`;
    const openFor = async (w: VueWrapper, code: string) => {
      await (await ruleButton(w, code, 'edit-prerequisites')).trigger('click');
      await flushPromises();
      return topDialog(w);
    };
    const checked = (dialog: Scope) => ['not_recorded', 'none', 'list'].filter((state) => (get(dialog, `prerequisite-state-${state}`).element as HTMLInputElement).checked);

    it('opens on what is recorded: not recorded, none, or the list', async () => {
      const { w } = await render();
      expect(checked(await openFor(w, 'ZZ103'))).toEqual(['not_recorded']);
      expect(w.find('[data-test="prerequisite-codes"]').exists()).toBe(false);
      await get(topDialog(w), 'dialog-cancel').trigger('click');
      expect(checked(await openFor(w, 'ZZ101'))).toEqual(['none']);
      await get(topDialog(w), 'dialog-cancel').trigger('click');
      const dialog = await openFor(w, 'ZZ102');
      expect(checked(dialog)).toEqual(['list']);
      expect((get(dialog, 'prerequisite-codes').element as HTMLInputElement).value).toBe('ZZ101');
    });

    it('sets a list as typed, records "none" as an empty list, and clears back to not recorded: three different requests', async () => {
      const { w, fetch } = await render({
        [`PUT ${RULE('ZZ103')}`]: (init: RequestInit) => {
          const { prerequisites } = sentBody(init) as { prerequisites: string[] };
          saved = curriculum([{ ...BASE_GROUP, courses: [BASE_GROUP.courses[0]!, BASE_GROUP.courses[1]!, course('ZZ103', { prerequisites: prerequisites.map((code) => code.trim().toUpperCase()).sort() })] }, ELECTIVE_GROUP]);
          return Response.json({ courseCode: 'ZZ103', prerequisites: saved.requirementGroups[0]!.courses[2]!.prerequisites });
        },
        [`DELETE ${RULE('ZZ103')}`]: () => {
          saved = curriculum();
          return Response.json({ courseCode: 'ZZ103', prerequisites: null });
        },
      });
      const cell = () => get(courseRow(w, 'ZZ103'), 'prerequisites');

      let dialog = await openFor(w, 'ZZ103');
      await get(dialog, 'prerequisite-state-list').setValue(true);
      await get(dialog, 'prerequisite-codes').setValue('zz102, ZZ101');
      await submit(w);
      expect(sentBody(calls(fetch, 'PUT')[0]![1])).toEqual({ prerequisites: ['zz102', 'ZZ101'], expected: null });
      expect([cell().attributes('data-state'), cell().text()]).toEqual(['recorded', 'ZZ101ZZ102']);
      expect(useToast().message).toBe('Đã lưu tiên quyết của ZZ103.');

      dialog = await openFor(w, 'ZZ103');
      await get(dialog, 'prerequisite-state-none').setValue(true);
      await submit(w);
      expect(sentBody(calls(fetch, 'PUT')[1]![1])).toEqual({ prerequisites: [], expected: ['ZZ101', 'ZZ102'] });
      expect([cell().attributes('data-state'), cell().text()]).toEqual(['none', 'Không có']);

      dialog = await openFor(w, 'ZZ103');
      await get(dialog, 'prerequisite-state-not_recorded').setValue(true);
      await submit(w);
      expect(calls(fetch, 'DELETE').map(pathOf)).toEqual([RULE('ZZ103')]);
      expect(calls(fetch, 'PUT')).toHaveLength(2);
      expect([cell().attributes('data-state'), cell().text()]).toEqual(['not-recorded', 'Chưa ghi nhận']);
      expect(useToast().message).toBe('Tiên quyết của ZZ103 trở về “Chưa ghi nhận”.');
    });

    it('never records "none" from an empty box: it asks for a code or for the choice "No prerequisite"', async () => {
      const { w, fetch } = await render();
      const dialog = await openFor(w, 'ZZ103');
      await get(dialog, 'prerequisite-state-list').setValue(true);
      await get(dialog, 'prerequisite-codes').setValue('  ,  ');
      await submit(w);
      expect(get(dialog, 'prerequisite-codes-needed').text()).toBe(ADMIN_MESSAGES.vi.curriculum.prerequisiteCodesNeeded);
      expect(get(dialog, 'prerequisite-codes').attributes('aria-invalid')).toBe('true');
      expect(writes(fetch)).toEqual([]);
    });

    it('spells out a prerequisite cycle the API refuses, and its refusal of a code outside the cohort', async () => {
      let answer = status(400, { statusCode: 400, code: 'prerequisite_cycle', cycle: ['ZZ101', 'ZZ102', 'ZZ101'], message: 'Prerequisite cycle: ZZ101 → ZZ102 → ZZ101' });
      const { w } = await render({ [`PUT ${RULE('ZZ101')}`]: () => answer() });
      const dialog = await openFor(w, 'ZZ101');
      await get(dialog, 'prerequisite-state-list').setValue(true);
      await get(dialog, 'prerequisite-codes').setValue('ZZ102');
      await submit(w);
      expect(problem(w).attributes('data-code')).toBe('prerequisite_cycle');
      expect(problem(w).text()).toBe('Vòng tiên quyết: ZZ101 → ZZ102 → ZZ101. Mỗi học phần trong vòng cần học phần đứng sau nó, nên không học phần nào học được. Chưa lưu gì.');
      expect(get(courseRow(w, 'ZZ101'), 'prerequisites').attributes('data-state')).toBe('none');

      answer = status(400, { statusCode: 400, code: 'validation_failed', message: 'prerequisites: ZZ900 not a course of this curriculum; link it to a group first' });
      await get(dialog, 'prerequisite-codes').setValue('ZZ900');
      await submit(w);
      expect(problem(w).attributes('data-code')).toBe('validation_failed');
      expect(dialog.get('#prerequisite-codes-error').text()).toBe('prerequisites: ZZ900 not a course of this curriculum; link it to a group first');
      expect(get(dialog, 'prerequisite-codes').attributes('aria-describedby')).toBe('prerequisite-codes-error');
    });
  });

  describe('a list another administrator changed meanwhile (409 list_changed)', () => {
    const changed = status(409, { statusCode: 409, code: 'list_changed', message: 'x' });
    const zz103 = (overrides: Parameters<typeof course>[1], options: string[][] = []) =>
      curriculum([{ ...BASE_GROUP, options, courses: [BASE_GROUP.courses[0]!, BASE_GROUP.courses[1]!, course('ZZ103', overrides)] }, ELECTIVE_GROUP]);
    const theirs = zz103({ prerequisites: ['ZZ101'], offeringTerms: [2], registrationRule: { earliest: null, creditMinimum: null, isInternship: true, directlyAfter: null } }, [['ZZ102']]);
    const rulePath = (rule: string) => `${COHORT}/courses/ZZ103/${rule}`;

    it('says so, shows what is saved now, keeps what was typed, and saves over it on the second try', async () => {
      let first = true;
      const { w, fetch } = await render({
        [`PUT ${rulePath('prerequisites')}`]: () => {
          if (!first) return Response.json({ courseCode: 'ZZ103', prerequisites: ['ZZ102'] });
          first = false;
          saved = theirs;
          return changed();
        },
      });
      await (await ruleButton(w, 'ZZ103', 'edit-prerequisites')).trigger('click');
      await flushPromises();
      const dialog = topDialog(w);
      await get(dialog, 'prerequisite-state-list').setValue(true);
      await get(dialog, 'prerequisite-codes').setValue('ZZ102');
      await submit(w);
      expect(problem(w).attributes('data-code')).toBe('list_changed');
      expect(problem(w).text()).toContain(ADMIN_MESSAGES.vi.problem.conflict.list_changed);
      expect(problem(w).findAll('li').map((item) => item.text())).toEqual(['Bản đã lưu: ZZ101']);
      expect((get(dialog, 'prerequisite-codes').element as HTMLInputElement).value).toBe('ZZ102');

      await submit(w);
      expect(calls(fetch, 'PUT').map(([, init]) => sentBody(init!))).toEqual([
        { prerequisites: ['ZZ102'], expected: null },
        { prerequisites: ['ZZ102'], expected: ['ZZ101'] },
      ]);
      expect(w.find('dialog[open][data-test="prerequisites-dialog"]').exists()).toBe(false);
      expect(topDialog(w).attributes('data-test')).toBe('course-drawer');
    });

    it('asks for a reload, not a second save, when what is saved cannot be read again', async () => {
      let offline = false;
      const { w } = await render({
        [READ]: () => (offline ? lost() : Response.json(saved)),
        [`PUT ${rulePath('offering-terms')}`]: () => {
          offline = true;
          return changed();
        },
      });
      await (await ruleButton(w, 'ZZ103', 'edit-terms')).trigger('click');
      await flushPromises();
      await get(topDialog(w), 'term-1').setValue(true);
      await submit(w);
      expect(problem(w).attributes('data-code')).toBe('list_changed');
      expect(problem(w).text()).toBe(ADMIN_MESSAGES.vi.stale);
    });

    it.each([
      { open: 'edit-prerequisites', tick: 'prerequisite-state-not_recorded', route: `DELETE ${rulePath('prerequisites')}`, sent: { expected: null }, now: 'ZZ101' },
      { open: 'edit-terms', tick: 'term-1', route: `PUT ${rulePath('offering-terms')}`, sent: { terms: [1], expected: null }, now: 'HK2' },
      { open: 'edit-registration', tick: 'is-internship', route: `PUT ${rulePath('registration-rule')}`, sent: { earliest: null, creditMinimum: null, isInternship: true, directlyAfter: null, expected: null }, now: 'Thực tập' },
      { open: 'edit-options', tick: null, route: `PUT ${GROUPS}/${GROUP_BASE_ID}/options`, sent: { options: [], expected: [] }, now: '1: ZZ102' },
    ])('sends what it saw and shows what is saved now: $route', async ({ open, tick, route, sent, now }) => {
      const { w, fetch } = await render({
        [route]: () => {
          saved = theirs;
          return changed();
        },
      });
      await (open === 'edit-options' ? get(w, open) : await ruleButton(w, 'ZZ103', open)).trigger('click');
      await flushPromises();
      if (tick) await get(topDialog(w), tick).setValue(true);
      await submit(w);
      const [, init] = calls(fetch, route.split(' ')[0]!)[0]!;
      expect(sentBody(init!)).toEqual(sent);
      expect(problem(w).findAll('li').map((item) => item.text())).toEqual([`Bản đã lưu: ${now}`]);
    });
  });

  describe('offering terms of a course', () => {
    const RULE = (code: string) => `${COHORT}/courses/${code}/offering-terms`;
    const openFor = async (w: VueWrapper, code: string) => {
      await (await ruleButton(w, code, 'edit-terms')).trigger('click');
      await flushPromises();
      return topDialog(w);
    };
    const ticked = (dialog: Scope) => [1, 2, 3].filter((term) => (get(dialog, `term-${term}`).element as HTMLInputElement).checked);

    it('opens on what is recorded, with nothing ticked for a course with nothing recorded', async () => {
      const { w, fetch } = await render();
      expect(ticked(await openFor(w, 'ZZ103'))).toEqual([]);
      await get(topDialog(w), 'dialog-cancel').trigger('click');
      expect(ticked(await openFor(w, 'ZZ101'))).toEqual([1, 3]);
      await get(topDialog(w), 'dialog-cancel').trigger('click');
      expect(writes(fetch)).toEqual([]);
    });

    it('sets the ticked terms, and clears back to not recorded when none is ticked', async () => {
      const { w, fetch } = await render({
        [`PUT ${RULE('ZZ103')}`]: (init: RequestInit) => {
          const { terms } = sentBody(init) as { terms: number[] };
          saved = curriculum([{ ...BASE_GROUP, courses: [BASE_GROUP.courses[0]!, BASE_GROUP.courses[1]!, course('ZZ103', { offeringTerms: terms })] }, ELECTIVE_GROUP]);
          return Response.json({ courseCode: 'ZZ103', terms });
        },
        [`DELETE ${RULE('ZZ103')}`]: () => {
          saved = curriculum();
          return Response.json({ courseCode: 'ZZ103', terms: null });
        },
      });
      const cell = () => get(courseRow(w, 'ZZ103'), 'offering-terms');
      let dialog = await openFor(w, 'ZZ103');
      await get(dialog, 'term-3').setValue(true);
      await get(dialog, 'term-2').setValue(true);
      await submit(w);
      expect(sentBody(calls(fetch, 'PUT')[0]![1])).toEqual({ terms: [2, 3], expected: null });
      expect([cell().attributes('data-state'), cell().text()]).toEqual(['recorded', 'HK2, HK3']);
      expect(useToast().message).toBe('Đã lưu kỳ mở của ZZ103.');

      dialog = await openFor(w, 'ZZ103');
      await get(dialog, 'term-2').setValue(false);
      await get(dialog, 'term-3').setValue(false);
      await submit(w);
      expect(calls(fetch, 'PUT')).toHaveLength(1);
      expect(calls(fetch, 'DELETE').map(pathOf)).toEqual([RULE('ZZ103')]);
      expect([cell().attributes('data-state'), cell().text()]).toEqual(['not-recorded', 'Chưa ghi nhận']);
      expect(useToast().message).toBe('Kỳ mở của ZZ103 trở về “Chưa ghi nhận”.');
    });
  });

  describe('registration rule of a course (#452, ADR 0022)', () => {
    const RULE = (code: string) => `${COHORT}/courses/${code}/registration-rule`;
    const THESIS = { earliest: { yearOfStudy: 4, number: 2 }, creditMinimum: { credits: 140, from: { year: 2026, number: 1 } }, isInternship: false, directlyAfter: null } as const;
    const openFor = async (w: VueWrapper, code: string) => {
      await (await ruleButton(w, code, 'edit-registration')).trigger('click');
      await flushPromises();
      return topDialog(w);
    };
    const withRule = (rule: unknown) => curriculum([{ ...BASE_GROUP, courses: [BASE_GROUP.courses[0]!, BASE_GROUP.courses[1]!, course('ZZ103', { registrationRule: rule as never })] }, ELECTIVE_GROUP]);

    it('shows a course with no rule as “none”, and a recorded rule in words', async () => {
      saved = withRule(THESIS);
      const { w } = await render();
      const cell = (code: string) => get(courseRow(w, code), 'registration-rule');
      expect([cell('ZZ101').attributes('data-state'), cell('ZZ101').text()]).toEqual(['none', 'Không có']);
      expect(cell('ZZ103').attributes('data-state')).toBe('recorded');
      expect(cell('ZZ103').findAll('.rule-word').map((chip) => chip.text())).toEqual(['Năm 4 HK2', '≥ 140 tín chỉ']);
      await get(courseRow(w, 'ZZ103'), 'course-open').trigger('click');
      expect(get(w, 'detail-registration').findAll('.chip').map((chip) => chip.text())).toEqual(['Sớm nhất năm 4 HK2', 'Tối thiểu 140 tín chỉ tích lũy, từ HK1 2026–2027']);
    });

    it('opens on the recorded rule, sends the whole rule, and clears it when nothing is chosen', async () => {
      saved = withRule(THESIS);
      const { w, fetch } = await render({
        [`PUT ${RULE('ZZ103')}`]: (init: RequestInit) => {
          saved = withRule(sentBody(init));
          return Response.json({ courseCode: 'ZZ103', registrationRule: sentBody(init) });
        },
        [`DELETE ${RULE('ZZ103')}`]: () => {
          saved = curriculum();
          return Response.json({ courseCode: 'ZZ103', registrationRule: null });
        },
      });
      let dialog = await openFor(w, 'ZZ103');
      expect((get(dialog, 'year-of-study').element as HTMLInputElement).value).toBe('4');
      expect(get(dialog, 'from-year').text()).toBe('2026–2027');
      await get(dialog, 'has-credit-minimum').setValue(false);
      await get(dialog, 'is-internship').setValue(true);
      await submit(w);
      expect(sentBody(calls(fetch, 'PUT')[0]![1])).toEqual({ earliest: { yearOfStudy: 4, number: 2 }, creditMinimum: null, isInternship: true, directlyAfter: null, expected: THESIS });
      expect(get(courseRow(w, 'ZZ103'), 'registration-rule').findAll('.rule-word').map((chip) => chip.text())).toEqual(['Năm 4 HK2', 'Thực tập']);
      expect(useToast().message).toBe('Đã lưu điều kiện đăng ký của ZZ103.');

      dialog = await openFor(w, 'ZZ103');
      await get(dialog, 'has-earliest').setValue(false);
      await get(dialog, 'is-internship').setValue(false);
      await submit(w);
      expect(calls(fetch, 'DELETE').map(pathOf)).toEqual([RULE('ZZ103')]);
      expect(get(courseRow(w, 'ZZ103'), 'registration-rule').attributes('data-state')).toBe('none');
      expect(useToast().message).toBe('ZZ103 không còn điều kiện đăng ký.');
    });

    it('shows and keeps the course a course is registered right after, and sends the code as typed (#449 PR 3)', async () => {
      saved = withRule({ ...THESIS, earliest: null, creditMinimum: null, directlyAfter: 'ZZ102' });
      const { w, fetch } = await render({
        [`PUT ${RULE('ZZ103')}`]: (init: RequestInit) => Response.json({ courseCode: 'ZZ103', registrationRule: sentBody(init) }),
      });
      expect(get(courseRow(w, 'ZZ103'), 'registration-rule').findAll('.rule-word').map((chip) => chip.text())).toEqual(['Sau ZZ102']);
      let dialog = await openFor(w, 'ZZ103');
      expect((get(dialog, 'directly-after').element as HTMLInputElement).value).toBe('ZZ102');
      await get(dialog, 'is-internship').setValue(true);
      await submit(w);
      expect(sentBody(calls(fetch, 'PUT')[0]![1])).toEqual({ earliest: null, creditMinimum: null, isInternship: true, directlyAfter: 'ZZ102', expected: { ...THESIS, earliest: null, creditMinimum: null, directlyAfter: 'ZZ102' } });

      dialog = await openFor(w, 'ZZ103');
      await get(dialog, 'directly-after').setValue(' zz101 ');
      await submit(w);
      expect(sentBody(calls(fetch, 'PUT')[1]![1])).toMatchObject({ directlyAfter: 'zz101' });
    });

    it('sends a typed year as it is, and names a second internship the API refuses (409 duplicate_internship)', async () => {
      const { w, fetch } = await render({
        [`PUT ${RULE('ZZ101')}`]:
          status(409, { statusCode: 409, code: 'duplicate_internship', message: 'x', references: ['ZZ404 is the internship'] }),
      });
      const dialog = await openFor(w, 'ZZ101');
      await get(dialog, 'has-earliest').setValue(true);
      await get(dialog, 'year-of-study').setValue('bốn');
      await get(dialog, 'is-internship').setValue(true);
      await submit(w);
      expect(sentBody(calls(fetch, 'PUT')[0]![1])).toEqual({ earliest: { yearOfStudy: 'bốn', number: 1 }, creditMinimum: null, isInternship: true, directlyAfter: null, expected: null });
      expect(problem(w).attributes('data-code')).toBe('duplicate_internship');
      expect(problem(w).text()).toContain('Khóa này đã ghi nhận một học phần thực tập khác.');
      expect(problem(w).text()).toContain('ZZ404 đang là học phần thực tập của khóa');
    });

    it('shows a field error the API names under the part of the rule it is about', async () => {
      const { w } = await render({
        [`PUT ${RULE('ZZ101')}`]:
          status(400, {
            statusCode: 400,
            code: 'validation_failed',
            message: ['creditMinimum.from.year must not be less than 2000'],
            fieldErrors: [{ field: 'creditMinimum.from.year', rule: 'min', each: false, values: { min: 2000 }, message: 'creditMinimum.from.year must not be less than 2000' }],
          }),
      });
      const dialog = await openFor(w, 'ZZ101');
      await get(dialog, 'has-credit-minimum').setValue(true);
      await get(dialog, 'credits').setValue('140');
      const [oldest] = optionsOf(get(dialog, 'from-year'));
      await chooseOption(get(dialog, 'from-year'), oldest!);
      await submit(w);
      expect(w.get('#registration-creditMinimum-error').text()).toBe('Tín chỉ tích lũy tối thiểu (số tín chỉ, năm học và học kỳ áp dụng) phải từ 2000 trở lên');
      expect(get(topDialog(w), 'has-credit-minimum').attributes('aria-describedby')).toBe('registration-creditMinimum-error');
    });
  });

  describe('options of a group (#452, ADR 0022)', () => {
    const OPTIONS = `${GROUPS}/${GROUP_BASE_ID}/options`;
    const withOptions = (options: string[][]) => curriculum([{ ...BASE_GROUP, options }, ELECTIVE_GROUP]);
    const openOptions = async (w: VueWrapper) => {
      await get(w, 'edit-options').trigger('click');
      await flushPromises();
      return topDialog(w);
    };

    it('shows the recorded options, one line each in the dialog, and sends the lines typed as options', async () => {
      saved = withOptions([['ZZ101']]);
      const { w, fetch } = await render({
        [`PUT ${OPTIONS}`]: (init: RequestInit) => {
          const { options } = sentBody(init) as { options: string[][] };
          saved = withOptions(options.map((codes) => codes.map((code) => code.toUpperCase()).sort()));
          return Response.json({ requirementGroupId: GROUP_BASE_ID, options });
        },
      });
      expect(w.findAll('[data-test="group-option"]').map((chip) => chip.text())).toEqual(['1: ZZ101']);
      const dialog = await openOptions(w);
      expect((get(dialog, 'options-codes').element as HTMLTextAreaElement).value).toBe('ZZ101');
      await get(dialog, 'options-codes').setValue('ZZ101\n\nzz103 + ZZ102, \n');
      await submit(w);
      expect(sentBody(calls(fetch, 'PUT')[0]![1])).toEqual({ options: [['ZZ101'], ['zz103', 'ZZ102']], expected: [['ZZ101']] });
      expect(w.findAll('[data-test="group-option"]').map((chip) => chip.text())).toEqual(['1: ZZ101', '2: ZZ102 + ZZ103']);
      expect(useToast().message).toBe(`Đã lưu các phương án của nhóm ${BASE_GROUP.name}.`);
    });

    it('records no options for an empty box, and shows the API’s refusal of a course outside the group under the box', async () => {
      saved = withOptions([['ZZ101']]);
      let refuse = true;
      const { w, fetch } = await render({
        [`PUT ${OPTIONS}`]: () => {
          if (refuse) {
            return status(400, {
              statusCode: 400,
              code: 'validation_failed',
              message: 'options: ZZ999 not a course of this group; link it to the group first',
              fieldErrors: [{ field: 'options', rule: 'optionCourseOutsideGroup', each: false, values: { codes: ['ZZ999'] }, message: 'x' }],
            })();
          }
          saved = withOptions([]);
          return Response.json({ requirementGroupId: GROUP_BASE_ID, options: [] });
        },
      });
      const dialog = await openOptions(w);
      await get(dialog, 'options-codes').setValue('ZZ999');
      await submit(w);
      expect(w.get('#options-error').text()).toBe('Phương án có học phần chưa gắn vào nhóm này: ZZ999. Hãy gắn học phần vào nhóm trước');
      refuse = false;
      await get(topDialog(w), 'options-codes').setValue('');
      await submit(w);
      expect(sentBody(calls(fetch, 'PUT')[1]![1])).toEqual({ options: [], expected: [['ZZ101']] });
      expect([get(w, 'group-options').attributes('data-state'), get(w, 'group-options').text()]).toEqual(['none', 'Phương ánKhông có phương án']);
      expect(useToast().message).toBe(`Nhóm ${BASE_GROUP.name} không còn phương án nào.`);
    });
  });

  describe('a write whose answer is lost (UC-11 A7)', () => {
    const editElective = async (w: VueWrapper, name: string) => {
      await (await groupAction(w, ELECTIVE_GROUP.name, 'group-edit')).trigger('click');
      await flushPromises();
      await get(topDialog(w), 'group-name').setValue(name);
      await submit(w);
    };
    beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));

    it('reloads the saved data, and says the change is saved only because the reloaded data has it', async () => {
      const { w, fetch } = await render({
        [`PATCH ${GROUPS}/${GROUP_ELECTIVE_ID}`]: () => {
          saved = curriculum([BASE_GROUP, { ...ELECTIVE_GROUP, name: 'Tự chọn thử B' }]);
          return lost();
        },
      });
      const reads = calls(fetch, 'GET').length;
      const regions = statusRegions(w);
      await editElective(w, 'Tự chọn thử B');
      expect(calls(fetch, 'GET').length).toBe(reads + 1);
      expect(calls(fetch, 'PATCH')).toHaveLength(1);
      expect(w.find('dialog[open]').exists()).toBe(false);
      expect(get(w, 'admin-notice').text()).toBe(ADMIN_MESSAGES.vi.problem.confirmed);
      expect(regions).toContain(statusRegionOf(get(w, 'admin-notice')));
      useLocale().set('en');
      await flushPromises();
      expect(get(w, 'admin-notice').text()).toBe(ADMIN_MESSAGES.en.problem.confirmed);
      expect(useToast().message).toBe('');
      expect(groupRow(w, 'Tự chọn thử B').exists()).toBe(true);
    });

    it('keeps the form open and says the saved data does not have the change, without sending the write again', async () => {
      const { w, fetch } = await render({ [`PATCH ${GROUPS}/${GROUP_ELECTIVE_ID}`]: lost });
      await editElective(w, 'Tự chọn thử B');
      expect(calls(fetch, 'PATCH')).toHaveLength(1);
      expect(problem(w).attributes('data-code')).toBe('not_applied');
      expect(problem(w).text()).toBe(ADMIN_MESSAGES.vi.problem.notApplied);
      expect((get(topDialog(w), 'group-name').element as HTMLInputElement).value).toBe('Tự chọn thử B');
      expect(useToast().message).toBe('');
      expect(has(w, 'admin-notice')).toBe(false);
    });

    it('says the outcome is unknown when the saved data cannot be reloaded either, never "saved", and offers the reload', async () => {
      let offline = false;
      const { w, fetch } = await render({
        [READ]: () => (offline ? lost() : Response.json(saved)),
        [`PATCH ${GROUPS}/${GROUP_ELECTIVE_ID}`]: () => {
          saved = curriculum([BASE_GROUP, { ...ELECTIVE_GROUP, name: 'Tự chọn thử B' }]);
          offline = true;
          return lost();
        },
      });
      await editElective(w, 'Tự chọn thử B');
      expect(problem(w).attributes('data-code')).toBe('unknown');
      expect(problem(w).text()).toContain('Chưa rõ đã lưu hay chưa vì máy chủ không trả lời. Tải lại dữ liệu trước khi thử lại.');
      expect(useToast().message).toBe('');
      expect(w.text()).not.toContain('Đã lưu nhóm');
      expect(groupRow(w, 'Tự chọn thử').exists()).toBe(true);

      offline = false;
      await get(topDialog(w), 'admin-reload').trigger('click');
      await flushPromises();
      expect(calls(fetch, 'PATCH')).toHaveLength(1);
      expect(w.find('dialog[open]').exists()).toBe(false);
      expect(get(w, 'admin-notice').text()).toBe(ADMIN_MESSAGES.vi.problem.confirmed);
      expect(useToast().message).toBe('');
      expect(groupRow(w, 'Tự chọn thử B').exists()).toBe(true);
    });

    it('replaces "unknown" with "not saved" when the reload shows the saved data without the change', async () => {
      let offline = false;
      const { w, fetch } = await render({
        [READ]: () => (offline ? lost() : Response.json(saved)),
        [`PATCH ${GROUPS}/${GROUP_ELECTIVE_ID}`]: () => {
          offline = true;
          return lost();
        },
        [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/ZZ104`]: () => {
          offline = true;
          return lost();
        },
      });
      await editElective(w, 'Tự chọn thử B');
      expect(problem(w).attributes('data-code')).toBe('unknown');
      await get(topDialog(w), 'admin-reload').trigger('click');
      await flushPromises();
      expect(problem(w).attributes('data-code')).toBe('unknown');
      offline = false;
      await get(topDialog(w), 'admin-reload').trigger('click');
      await flushPromises();
      expect(problem(w).attributes('data-code')).toBe('not_applied');
      expect(w.find('dialog[open] [data-test="admin-reload"]').exists()).toBe(false);
      expect((get(topDialog(w), 'group-name').element as HTMLInputElement).value).toBe('Tự chọn thử B');
      expect(calls(fetch, 'PATCH')).toHaveLength(1);
      await get(topDialog(w), 'dialog-cancel').trigger('click');
      await flushPromises();

      await groupRow(w, BASE_GROUP.name).get('[data-test="group-open"]').trigger('click');
      await flushPromises();
      await get(w, 'link-code').setValue('ZZ104');
      await get(w, 'group-panel').get('form').trigger('submit');
      await flushPromises();
      const note = () => get(w, 'group-panel').get('[data-test="admin-problem"]');
      expect(note().attributes('data-code')).toBe('unknown');
      saved = curriculum([{ ...BASE_GROUP, courses: [...BASE_GROUP.courses, course('ZZ104')] }, ELECTIVE_GROUP]);
      offline = false;
      await get(note(), 'admin-reload').trigger('click');
      await flushPromises();
      expect(get(w, 'group-panel').find('[data-test="admin-problem"]').exists()).toBe(false);
      expect(get(w, 'admin-notice').text()).toContain(ADMIN_MESSAGES.vi.problem.confirmed);
      expect(courseRow(w, 'ZZ104').exists()).toBe(true);
      expect((get(w, 'link-code').element as HTMLInputElement).value).toBe('');
      expect(calls(fetch, 'PUT')).toHaveLength(1);
    });

    it('treats a server error the same way: unknown until the saved data is read', async () => {
      const { w } = await render({ [`DELETE ${GROUPS}/${GROUP_ELECTIVE_ID}`]: status(500, { statusCode: 500, message: 'Internal server error' }) });
      await (await groupAction(w, ELECTIVE_GROUP.name, 'group-delete')).trigger('click');
      await flushPromises();
      await get(topDialog(w), 'confirm-yes').trigger('click');
      await flushPromises();
      expect(problem(w).attributes('data-code')).toBe('not_applied');
      expect(groupRow(w, ELECTIVE_GROUP.name).exists()).toBe(true);
    });

    it('settles a lost link the same way, beside the code box', async () => {
      const { w } = await render({
        [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/ZZ104`]: () => {
          saved = curriculum([{ ...BASE_GROUP, courses: [...BASE_GROUP.courses, course('ZZ104')] }, ELECTIVE_GROUP]);
          return lost();
        },
        [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/ZZ105`]: lost,
      });
      await get(w, 'link-code').setValue('ZZ104');
      await get(w, 'group-panel').get('form').trigger('submit');
      await flushPromises();
      expect(get(w, 'admin-notice').text()).toContain(ADMIN_MESSAGES.vi.problem.confirmed);
      expect(courseRow(w, 'ZZ104').exists()).toBe(true);

      await get(w, 'link-code').setValue('ZZ105');
      await get(w, 'group-panel').get('form').trigger('submit');
      await flushPromises();
      expect(has(w, 'admin-notice')).toBe(false);
      expect(get(w, 'group-panel').get('[data-test="admin-problem"]').attributes('data-code')).toBe('not_applied');
      expect((get(w, 'link-code').element as HTMLInputElement).value).toBe('ZZ105');
    });

    it('asks for the reload before another write when a lost link cannot be checked, also from the Add group button', async () => {
      let offline = false;
      const { w, fetch } = await render({
        [READ]: () => (offline ? lost() : Response.json(saved)),
        [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/ZZ104`]: () => {
          offline = true;
          return lost();
        },
      });
      await get(w, 'link-code').setValue('ZZ104');
      await get(w, 'group-panel').get('form').trigger('submit');
      await flushPromises();
      expect(get(w, 'group-panel').get('[data-test="admin-problem"]').attributes('data-code')).toBe('unknown');

      await get(w, 'add-group').trigger('click');
      await flushPromises();
      expect(w.find('dialog[open]').exists()).toBe(false);
      expect(has(w, 'curriculum-stale')).toBe(true);
      expect(get(w, 'add-group').attributes('disabled')).toBeDefined();
      expect(writes(fetch)).toHaveLength(1);
    });
  });

  it('says so when a confirmed save cannot be shown, and reloads on request', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let offline = false;
    const { w } = await render({
      [READ]: () => (offline ? lost() : Response.json(saved)),
      [`DELETE ${GROUPS}/${GROUP_ELECTIVE_ID}`]: () => {
        saved = curriculum([BASE_GROUP]);
        offline = true;
        return new Response(null, { status: 204 });
      },
    });
    await (await groupAction(w, ELECTIVE_GROUP.name, 'group-delete')).trigger('click');
    await flushPromises();
    await get(topDialog(w), 'confirm-yes').trigger('click');
    await flushPromises();
    expect(useToast().message).toBe('Đã xóa nhóm Tự chọn thử.');
    expect(get(w, 'curriculum-stale').text()).toContain('Dữ liệu đang hiện có thể đã cũ.');
    offline = false;
    await get(w, 'curriculum-reload').trigger('click');
    await flushPromises();
    expect(has(w, 'curriculum-stale')).toBe(false);
    expect(w.findAll('[data-test="group-row"]')).toHaveLength(1);
  });

  describe('a save the API refuses because the grant was revoked meanwhile (UC-11 A4)', () => {
    it('keeps the form, the draft and the refusal on screen when the only grant is gone, while the navigation loses its entry', async () => {
      const { w, pinia } = await render({
        [`POST ${GROUPS}`]: () => {
          own = NO_GRANTS;
          return NO_PROGRAM_PERMISSION();
        },
      });
      await get(w, 'add-group').trigger('click');
      await flushPromises();
      await get(topDialog(w), 'group-name').setValue('Nhóm đang nhập dở');
      await get(topDialog(w), 'group-kind-elective').setValue(true);
      await submit(w);
      await flushPromises();

      expect(useAdminAccess(pinia).any).toBe(false);
      expect(problem(w).attributes('data-code')).toBe('permission_required');
      expect(problem(w).text()).toBe('Thao tác này cần quyền “Quản trị chương trình”. Tài khoản của bạn không có quyền đó. Chưa lưu gì.');
      expect((get(topDialog(w), 'group-name').element as HTMLInputElement).value).toBe('Nhóm đang nhập dở');
      expect(has(w, 'admin-no-permission')).toBe(false);

      await get(topDialog(w), 'dialog-cancel').trigger('click');
      await flushPromises();
      const refused = get(w, 'admin-refused');
      expect(refused.attributes('role')).toBe('alert');
      expect(refused.attributes('data-permission')).toBe('program_admin');
      expect(refused.text()).toContain('Lần lưu vừa rồi bị từ chối: thao tác đó cần quyền “Quản trị chương trình”, mà tài khoản của bạn không có. Chưa lưu gì.');
      expect(groupRow(w, BASE_GROUP.name).exists()).toBe(true);
      expect(has(w, 'admin-no-permission')).toBe(false);

      await get(w, 'admin-refused-close').trigger('click');
      await flushPromises();
      expect(has(w, 'admin-refused')).toBe(false);
      expect(has(w, 'admin-no-permission')).toBe(true);
      expect(w.find('[data-test="group-row"]').exists()).toBe(false);
    });

    it('says the save was refused when the administrator still holds another kind of permission, and keeps the link form as typed', async () => {
      const { w } = await render({
        [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/ZZ104`]: () => {
          own = CATALOG_MAINTAINER;
          return NO_PROGRAM_PERMISSION();
        },
      });
      await get(w, 'link-code').setValue('ZZ104');
      await get(w, 'group-panel').get('form').trigger('submit');
      await flushPromises();
      await flushPromises();
      expect(w.findAll('.admin-tabs a').map((a) => a.text())).toEqual(['Danh mục học phần', 'Nhập CSV']);
      expect(has(w, 'admin-section-denied')).toBe(false);
      const note = get(w, 'group-panel').get('[data-test="admin-problem"]');
      expect(note.attributes('data-code')).toBe('permission_required');
      expect(note.text()).toContain('“Quản trị chương trình”');
      expect((get(w, 'link-code').element as HTMLInputElement).value).toBe('ZZ104');
      expect(get(w, 'admin-refused').text()).toContain('Lần lưu vừa rồi bị từ chối');
      expect(get(w, 'admin-refused').text()).toContain(ADMIN_MESSAGES.vi.refusedKept);
      useLocale().set('en');
      await flushPromises();
      expect(get(w, 'admin-refused').text()).toContain('The last save was refused: it needs the “Program administrator” permission, which your account does not hold. Nothing was saved.');
      expect(get(w, 'admin-refused-close').text()).toBe(ADMIN_MESSAGES.en.refusedReload);

      await get(w, 'admin-refused-close').trigger('click');
      await flushPromises();
      expect(get(w, 'admin-section-denied').attributes('data-permission')).toBe('program_admin');
      expect(has(w, 'group-panel')).toBe(false);
    });

    it('keeps the offering-terms form open with its choice', async () => {
      const { w } = await render({
        [`PUT ${COHORT}/courses/ZZ103/offering-terms`]: () => {
          own = NO_GRANTS;
          return NO_PROGRAM_PERMISSION();
        },
      });
      await (await ruleButton(w, 'ZZ103', 'edit-terms')).trigger('click');
      await flushPromises();
      await get(topDialog(w), 'term-2').setValue(true);
      await submit(w);
      await flushPromises();
      expect(problem(w).attributes('data-code')).toBe('permission_required');
      expect((get(topDialog(w), 'term-2').element as HTMLInputElement).checked).toBe(true);
      expect(has(w, 'admin-no-permission')).toBe(false);
    });

    it('stops offering a program whose grant was revoked, once the refusal has been read, and never sends the kept draft to another program', async () => {
      const { w, fetch } = await render({
        'GET /admin/programs': () => Response.json(own === BOTH_PROGRAMS ? adminPrograms() : { programs: [adminPrograms().programs[0]] }),
        [`PATCH ${GROUPS}/${GROUP_ELECTIVE_ID}`]: () => {
          own = ONLY_EMPTY_PROGRAM;
          return NO_PROGRAM_PERMISSION();
        },
      });
      await (await groupAction(w, ELECTIVE_GROUP.name, 'group-edit')).trigger('click');
      await flushPromises();
      await get(topDialog(w), 'group-name').setValue('Tên khác');
      await submit(w);
      await flushPromises();
      expect(problem(w).attributes('data-code')).toBe('permission_required');
      expect(optionsOf(get(w, 'admin-program'))).toHaveLength(2);
      await submit(w);
      await flushPromises();
      expect(calls(fetch, 'PATCH').map(pathOf)).toEqual(Array(2).fill(`${GROUPS}/${GROUP_ELECTIVE_ID}`));
      await get(topDialog(w), 'dialog-cancel').trigger('click');
      await flushPromises();
      await get(w, 'admin-refused-close').trigger('click');
      await flushPromises();
      expect(optionsOf(get(w, 'admin-program'))).toEqual(['ZZEMPTY · Chương trình thử chưa có khóa']);
      expect(has(w, 'no-cohorts')).toBe(true);
    });

    it('follows a change of the program grants that comes with no refusal at once', async () => {
      const { w, pinia } = await render({ 'GET /admin/programs': () => Response.json(own === BOTH_PROGRAMS ? adminPrograms() : { programs: [adminPrograms().programs[0]] }) });
      expect(optionsOf(get(w, 'admin-program'))).toHaveLength(2);
      own = ONLY_EMPTY_PROGRAM;
      useAdminAccess(pinia).seed(own.userId, own);
      await flushPromises();
      expect(optionsOf(get(w, 'admin-program'))).toEqual(['ZZEMPTY · Chương trình thử chưa có khóa']);
    });
  });

  describe('a lost answer is settled from the right saved data (UC-11 A7)', () => {
    beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
    const reads = (fetch: ReturnType<typeof mockApi>, year: number) => calls(fetch, 'GET').filter((call) => pathOf(call) === `/programs/ZZPROG/curricula/${year}`).length;

    it('checks a link against the cohort it was sent to, after the administrator has moved to another cohort', async () => {
      let lose!: () => void;
      const other = curriculum([group('00000000-0000-4000-8000-000000000b01', 'Nhóm thử khóa 2025')], { id: CURRICULUM_2025_ID, code: 'ZZPROG2025', cohortYear: 2025, nameVi: 'CTĐT thử khóa 2025' });
      const { w, fetch } = await render({
        'GET /programs/ZZPROG/curricula/2025': other,
        [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/ZZ104`]: () =>
          new Promise<Response>((_resolve, reject) => {
            lose = () => {
              saved = curriculum([{ ...BASE_GROUP, courses: [...BASE_GROUP.courses, course('ZZ104')] }, ELECTIVE_GROUP]);
              reject(new TypeError('Failed to fetch'));
            };
          }),
      });
      await get(w, 'link-code').setValue('ZZ104');
      await get(w, 'group-panel').get('form').trigger('submit');
      await flushPromises();
      await chooseOption(get(w, 'admin-cohort'), 'Khóa 2025');
      await flushPromises();
      expect(get(w, 'admin-cohort').text()).toContain('Khóa 2025');
      const [before2024, before2025] = [reads(fetch, 2024), reads(fetch, 2025)];
      lose();
      await flushPromises();
      expect([reads(fetch, 2024), reads(fetch, 2025)]).toEqual([before2024 + 1, before2025]);
      const late = get(w, 'admin-late');
      expect(late.text()).toContain('ZZPROG · Khóa 2024');
      expect(late.text()).toContain(ADMIN_MESSAGES.vi.problem.confirmed);
      expect(w.find('[data-test="admin-problem"]').exists()).toBe(false);
      expect(w.findAll('[data-test="group-row"]').map((row) => row.attributes('data-group-name'))).toEqual(['Nhóm thử khóa 2025']);
    });

    it('reads the saved data again for a new group even when a group of that name is already on screen', async () => {
      const { w, fetch } = await render({ [`POST ${GROUPS}`]: lost });
      const before = reads(fetch, 2024);
      await get(w, 'add-group').trigger('click');
      await flushPromises();
      await get(topDialog(w), 'group-name').setValue(ELECTIVE_GROUP.name);
      await get(topDialog(w), 'group-kind-elective').setValue(true);
      await get(topDialog(w), 'group-notes').setValue(ELECTIVE_GROUP.officialNotes!);
      await submit(w);
      expect(reads(fetch, 2024)).toBe(before + 1);
      expect(problem(w).attributes('data-code')).toBe('not_applied');
    });

    it('finds a new group by an ID that was not there before, whatever its name', async () => {
      const twin = group(NEW_GROUP_ID, 'Nhóm thử mới', { kind: 'elective' });
      const { w } = await render({
        [`POST ${GROUPS}`]: () => {
          saved = curriculum([BASE_GROUP, twin, ELECTIVE_GROUP]);
          return lost();
        },
      });
      await get(w, 'add-group').trigger('click');
      await flushPromises();
      await get(topDialog(w), 'group-name').setValue('Nhóm thử mới');
      await get(topDialog(w), 'group-kind-elective').setValue(true);
      await submit(w);
      expect(w.find('dialog[open]').exists()).toBe(false);
      expect(get(w, 'admin-notice').text()).toContain(ADMIN_MESSAGES.vi.problem.confirmed);
      expect(get(w, 'group-panel').attributes('data-group-id')).toBe(NEW_GROUP_ID);
    });

    it('warns that the page may be out of date after Cancel on an unknown outcome, and asks for the reload before another write', async () => {
      let offline = false;
      const { w, fetch } = await render({
        [READ]: () => (offline ? lost() : Response.json(saved)),
        [`PATCH ${GROUPS}/${GROUP_ELECTIVE_ID}`]: () => {
          saved = curriculum([BASE_GROUP, { ...ELECTIVE_GROUP, name: 'Tự chọn thử B' }]);
          offline = true;
          return lost();
        },
      });
      await (await groupAction(w, ELECTIVE_GROUP.name, 'group-edit')).trigger('click');
      await flushPromises();
      await get(topDialog(w), 'group-name').setValue('Tự chọn thử B');
      await submit(w);
      expect(problem(w).attributes('data-code')).toBe('unknown');
      expect(get(topDialog(w), 'dialog-save').attributes('disabled')).toBeDefined();
      await submit(w);
      expect(calls(fetch, 'PATCH')).toHaveLength(1);

      await get(topDialog(w), 'dialog-cancel').trigger('click');
      await flushPromises();
      expect(get(w, 'curriculum-stale').text()).toContain('Dữ liệu đang hiện có thể đã cũ.');
      await groupRow(w, BASE_GROUP.name).get('[data-test="group-open"]').trigger('click');
      await flushPromises();
      await get(courseRow(w, 'ZZ101'), 'course-open').trigger('click');
      await flushPromises();
      for (const control of ['add-group', 'group-edit', 'group-delete', 'edit-prerequisites', 'edit-terms', 'edit-registration', 'edit-options', 'unlink-course']) expect(get(w, control).attributes('disabled'), control).toBeDefined();
      await get(w, 'link-code').setValue('ZZ104');
      expect(get(w, 'link-submit').attributes('disabled')).toBeDefined();

      offline = false;
      await get(w, 'curriculum-reload').trigger('click');
      await flushPromises();
      expect(has(w, 'curriculum-stale')).toBe(false);
      expect(groupRow(w, 'Tự chọn thử B').exists()).toBe(true);
      expect(get(w, 'add-group').attributes('disabled')).toBeUndefined();
      expect(get(w, 'link-submit').attributes('disabled')).toBeUndefined();
      expect(get(w, 'link-submit').attributes('aria-disabled')).toBeUndefined();
    });
  });

  it('stays on the page while a write is out, and leaves once it is answered', async () => {
    let answer!: (response: Response) => void;
    const { w, router } = await render({ [`PATCH ${GROUPS}/${GROUP_ELECTIVE_ID}`]: () => new Promise<Response>((resolve) => (answer = resolve)) });
    await (await groupAction(w, ELECTIVE_GROUP.name, 'group-edit')).trigger('click');
    await flushPromises();
    await get(topDialog(w), 'group-name').setValue('Tên khác');
    await submit(w);
    await router.push('/admin/access').catch(() => {});
    expect(router.currentRoute.value.name).toBe('admin-curriculum');
    expect(w.find('dialog[open]').exists()).toBe(true);
    answer(NO_PROGRAM_PERMISSION());
    await flushPromises();
    expect(problem(w).attributes('data-code')).toBe('permission_required');
    await router.push('/admin/access');
    expect(router.currentRoute.value.name).toBe('admin-access');
  });

  it('clears a refused link code\'s error when the administrator does something else', async () => {
    const { w } = await render({
      [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/a%20b!`]: status(400, { statusCode: 400, code: 'validation_failed', message: 'courseCode: "a b!" is not a course code (letters A-Z and digits, 2 to 20)' }),
    });
    await get(w, 'link-code').setValue('a b!');
    await get(w, 'group-panel').get('form').trigger('submit');
    await flushPromises();
    expect(w.find('#link-error').exists()).toBe(true);
    await get(w, 'link-code').setValue('ZZ104');
    expect(w.find('#link-error').exists()).toBe(false);
    expect(get(w, 'group-panel').find('[data-test="admin-problem"]').exists()).toBe(false);

    await get(w, 'link-code').setValue('a b!');
    await get(w, 'group-panel').get('form').trigger('submit');
    await flushPromises();
    expect(w.find('#link-error').exists()).toBe(true);
    await (await ruleButton(w, 'ZZ103', 'edit-terms')).trigger('click');
    await flushPromises();
    expect(w.find('#link-error').exists()).toBe(false);
    expect(get(w, 'link-code').attributes('aria-invalid')).toBeUndefined();
  });

  it('shows a long printed rule in two lines with a control to read all of it, and a short one in full', async () => {
    const long = 'Sinh viên chọn tối thiểu 12 tín chỉ trong nhóm này, trong đó có ít nhất một học phần thực hành, theo ghi chú in dưới bảng của văn bản chính thức năm 2024.';
    saved = curriculum([BASE_GROUP, { ...ELECTIVE_GROUP, officialNotes: 'Chọn 8 tín chỉ.' }, group(NEW_GROUP_ID, 'Tự chọn thử khác', { kind: 'elective', officialNotes: long })]);
    const { w } = await render();
    await groupRow(w, ELECTIVE_GROUP.name).get('[data-test="group-open"]').trigger('click');
    await flushPromises();
    expect(get(w, 'group-note').classes()).not.toContain('clamped');
    expect(has(w, 'group-note-toggle')).toBe(false);
    await groupRow(w, 'Tự chọn thử khác').get('[data-test="group-open"]').trigger('click');
    await flushPromises();
    const note = get(w, 'group-note');
    const toggle = get(w, 'group-note-toggle');
    expect(note.text()).toBe(long);
    expect(note.classes()).toContain('clamped');
    expect([toggle.element.tagName, toggle.text(), toggle.attributes('aria-expanded'), toggle.attributes('aria-controls')]).toEqual(['BUTTON', 'Xem thêm', 'false', note.attributes('id')]);
    expect(toggle.attributes('aria-label')).toBe('Xem thêm ghi chú quy tắc của nhóm Tự chọn thử khác');
    await toggle.trigger('click');
    expect(note.classes()).not.toContain('clamped');
    expect([toggle.text(), toggle.attributes('aria-expanded'), toggle.attributes('aria-label')]).toEqual(['Thu gọn', 'true', 'Thu gọn ghi chú quy tắc của nhóm Tự chọn thử khác']);
    await toggle.trigger('click');
    expect(note.classes()).toContain('clamped');
  });

  it('opens another cohort of the program, and says when a program has no cohort', async () => {
    const other = curriculum([group('00000000-0000-4000-8000-000000000b01', 'Nhóm thử khóa 2025')], { id: CURRICULUM_2025_ID, code: 'ZZPROG2025', cohortYear: 2025, nameVi: 'CTĐT thử khóa 2025' });
    const { w, fetch } = await render({
      'GET /programs/ZZPROG/curricula/2025': other,
      [`POST /admin/programs/${PROGRAM_ID}/cohorts/${CURRICULUM_2025_ID}/requirement-groups`]: status(409, { statusCode: 409, code: 'duplicate_name', message: 'x' }),
    });
    await chooseOption(get(w, 'admin-cohort'), 'Khóa 2025');
    await flushPromises();
    expect(get(w, 'admin-cohort').text()).toContain('Khóa 2025');
    expect(w.findAll('[data-test="group-row"]').map((row) => row.attributes('data-group-name'))).toEqual(['Nhóm thử khóa 2025']);
    await get(w, 'add-group').trigger('click');
    await flushPromises();
    await submit(w);
    expect(calls(fetch, 'POST').map(pathOf)).toEqual([`/admin/programs/${PROGRAM_ID}/cohorts/${CURRICULUM_2025_ID}/requirement-groups`]);
    await get(topDialog(w), 'dialog-cancel').trigger('click');

    await chooseOption(get(w, 'admin-program'), 'ZZEMPTY · Chương trình thử chưa có khóa');
    await flushPromises();
    expect(get(w, 'no-cohorts').text()).toBe(ADMIN_MESSAGES.vi.curriculum.noCohorts);
    expect(has(w, 'admin-cohort')).toBe(false);
    expect(has(w, 'add-group')).toBe(false);
  });

  it('says when the programs or the curriculum cannot be loaded, and tries again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let programsDown = true;
    let curriculumDown = true;
    mockApi({
      'GET /admin/grants': PROGRAM_ADMIN,
      'GET /admin/programs': () => (programsDown ? new Response(null, { status: 503 }) : Response.json({ programs: [adminPrograms().programs[1]] })),
      [READ]: () => (curriculumDown ? new Response(null, { status: 503 }) : Response.json(saved)),
    });
    const app = await setup('/admin/curriculum');
    wrapper = mount(RouterView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
    await flushPromises();
    expect(get(wrapper, 'programs-failed').text()).toContain('Chưa tải được các chương trình bạn quản trị.');
    programsDown = false;
    await get(wrapper, 'programs-failed').get('button').trigger('click');
    await flushPromises();
    expect(get(wrapper, 'curriculum-failed').text()).toContain(ADMIN_MESSAGES.vi.curriculum.loadFailed);
    curriculumDown = false;
    await get(wrapper, 'curriculum-failed').get('button').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('[data-test="group-row"]')).toHaveLength(2);
  });

  it('says when the cohort has no curriculum (404), which is not a failure', async () => {
    const { w } = await render({ [READ]: status(404, { statusCode: 404, code: 'not_found', message: 'No curriculum for this program and cohort' }) });
    expect(get(w, 'no-curriculum').text()).toBe(ADMIN_MESSAGES.vi.curriculum.noCurriculum);
    expect(has(w, 'curriculum-failed')).toBe(false);
  });

  it('reads in English', async () => {
    const { w } = await render();
    useLocale().set('en');
    await flushPromises();
    expect(get(w, 'groups-title').text()).toBe('2 groups');
    expect(groupRow(w, ELECTIVE_GROUP.name).findAll('td').slice(0, 2).map((cell) => cell.text())).toEqual(['At least 8 credits', '0 courses']);
    expect(get(w, 'add-group').text()).toBe(ADMIN_MESSAGES.en.curriculum.addGroup);
    expect(get(w, 'link-submit').text()).toBe(ADMIN_MESSAGES.en.curriculum.linkSubmit);
    expect((await ruleButton(w, 'ZZ101', 'edit-prerequisites')).attributes('aria-label')).toBe('Edit the prerequisites of ZZ101');
    await (await ruleButton(w, 'ZZ101', 'edit-terms')).trigger('click');
    await flushPromises();
    expect(topDialog(w).get('h2').text()).toBe('Offering terms of ZZ101');
    expect(topDialog(w).findAll('label.check').map((label) => label.text())).toEqual(['Term 1', 'Term 2', 'Term 3']);
  });

  it('says the late answer of a link sent for another group with that group, not under the box of the group now open (#160)', async () => {
    let answer!: (res: Response) => void;
    const { w } = await render({ [`PUT ${GROUPS}/${GROUP_BASE_ID}/courses/ZZ999`]: () => new Promise<Response>((resolve) => (answer = resolve)) });
    await get(w, 'link-code').setValue('ZZ999');
    await get(w, 'group-panel').get('form').trigger('submit');
    await flushPromises();
    await groupRow(w, ELECTIVE_GROUP.name).get('[data-test="group-open"]').trigger('click');
    await flushPromises();
    answer(Response.json({ statusCode: 404, code: 'not_found', message: 'x' }, { status: 404 }));
    await flushPromises();
    expect(get(w, 'group-panel').attributes('data-group-id')).toBe(GROUP_ELECTIVE_ID);
    expect(get(w, 'group-panel').find('[data-test="admin-problem"]').exists()).toBe(false);
    expect(get(w, 'admin-late').text()).toContain(BASE_GROUP.name);
    expect(get(w, 'admin-late').text()).toContain('Danh mục không có mã này');
  });

});

describe("CurriculumAdmin (UC-11 A1): the program's details and its cohorts", () => {
  beforeEach(() => {
    saved = curriculum();
    own = BOTH_PROGRAMS;
  });

  const withNewCohort = () => {
    const list = adminPrograms();
    list.programs[1]!.curricula.push({ id: NEW_COHORT_ID, code: 'ZZ-PROG-2026', cohortYear: 2026 });
    return list;
  };

  it("edits the program's details from what the read API holds, sending only what changed, with no training-type box", async () => {
    const { w, fetch } = await render({
      'GET /programs': { programs: [PROGRAM_DETAILS] },
      [`PATCH /admin/programs/${PROGRAM_ID}`]: () => Response.json({ ...PROGRAM_DETAILS, id: PROGRAM_ID, nameEn: 'Test program', updatedAt: '2026-11-25T03:00:00.000Z' }),
    });
    await get(w, 'program-edit').trigger('click');
    await flushPromises();
    const dialog = topDialog(w);
    expect(dialog.get('h2').text()).toBe('Sửa chương trình ZZPROG');
    expect(dialog.findAll('input, select, textarea').map((field) => field.attributes('id'))).toEqual(['program-code', 'program-nameVi', 'program-nameEn', 'program-faculty']);
    expect(get(dialog, 'program-code').attributes('readonly')).toBeDefined();
    expect((get(dialog, 'program-faculty').element as HTMLInputElement).value).toBe('Khoa thử');
    await get(dialog, 'program-nameEn').setValue('Test program');
    await submit(w);
    expect(writes(fetch).map((call) => [pathOf(call), sentBody(call[1])])).toEqual([[`/admin/programs/${PROGRAM_ID}`, { nameEn: 'Test program' }]]);
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(useToast().message).toBe('Đã lưu chương trình ZZPROG.');
    expect(calls(fetch, 'GET').filter((call) => pathOf(call) === '/admin/programs')).toHaveLength(2);
  });

  it('adds a cohort, offered to students when ticked, then opens it empty; the cohort box takes no credit total (#427)', async () => {
    let listed = adminPrograms();
    const { w, fetch } = await render({
      'GET /admin/programs': () => Response.json(listed),
      [`POST /admin/programs/${PROGRAM_ID}/cohorts`]: () => {
        listed = withNewCohort();
        return Response.json(cohortDetails({ id: NEW_COHORT_ID, cohortYear: 2026, code: 'ZZ-PROG-2026', nameVi: 'Khóa thử 2026', language: null }), { status: 201 });
      },
      'GET /programs/ZZPROG/curricula/2026': curriculum([], { id: NEW_COHORT_ID, code: 'ZZ-PROG-2026', cohortYear: 2026, nameVi: 'Khóa thử 2026' }),
    });
    await get(w, 'cohort-add').trigger('click');
    await flushPromises();
    const dialog = topDialog(w);
    expect(dialog.get('h2').text()).toBe('Khóa mới của ZZPROG');
    expect(dialog.findAll('input').map((field) => field.attributes('id'))).toEqual(['cohort-cohortYear', 'cohort-code', 'cohort-nameVi', 'cohort-nameEn', 'cohort-language', 'cohort-offered']);
    expect((get(dialog, 'cohort-offered').element as HTMLInputElement).checked).toBe(false);
    await get(dialog, 'cohort-cohortYear').setValue(' 2026 ');
    await get(dialog, 'cohort-code').setValue('zz-prog-2026');
    await get(dialog, 'cohort-nameVi').setValue('Khóa thử 2026');
    await get(dialog, 'cohort-offered').setValue(true);
    await submit(w);
    expect(writes(fetch).map((call) => sentBody(call[1]))).toEqual([{ cohortYear: 2026, code: 'zz-prog-2026', nameVi: 'Khóa thử 2026', nameEn: null, language: null, offered: true }]);
    expect(useToast().message).toBe('Đã thêm khóa 2026.');
    expect(optionsOf(get(w, 'admin-cohort'))).toEqual(['Khóa 2024', 'Khóa 2025', 'Khóa 2026']);
    expect(get(w, 'admin-cohort').text()).toContain('Khóa 2026');
    expect(has(w, 'no-groups')).toBe(true);
  });

  it('says a second cohort of a year, and a curriculum code in use, in words, and keeps the dialog as typed', async () => {
    let code = 'duplicate_cohort';
    const { w } = await render({ [`POST /admin/programs/${PROGRAM_ID}/cohorts`]: () => Response.json({ statusCode: 409, code, message: 'x' }, { status: 409 }) });
    await get(w, 'cohort-add').trigger('click');
    await flushPromises();
    await get(topDialog(w), 'cohort-cohortYear').setValue('2024');
    await submit(w);
    expect(problem(w).attributes('data-code')).toBe('duplicate_cohort');
    expect(problem(w).text()).toBe(ADMIN_MESSAGES.vi.problem.conflict.duplicate_cohort);
    code = 'duplicate_code';
    await submit(w);
    expect(problem(w).text()).toBe(ADMIN_MESSAGES.vi.programs.duplicateCohortCode);
    expect((get(topDialog(w), 'cohort-cohortYear').element as HTMLInputElement).value).toBe('2024');
  });

  it('offers "Add a cohort" for a program that has none yet, and no cohort to edit', async () => {
    const { w } = await render();
    await chooseOption(get(w, 'admin-program'), 'ZZEMPTY · Chương trình thử chưa có khóa');
    await flushPromises();
    expect(get(w, 'no-cohorts').text()).toBe(ADMIN_MESSAGES.vi.curriculum.noCohorts);
    expect(has(w, 'cohort-add')).toBe(true);
    expect(has(w, 'cohort-edit')).toBe(false);
    expect(has(w, 'open-import')).toBe(false);
  });

  it('edits a cohort from its saved details; its year and code stay as they are', async () => {
    let details = cohortDetails();
    const { w, fetch } = await render({
      [`GET ${COHORT}`]: () => Response.json(details),
      [`PATCH ${COHORT}`]: (init: RequestInit | undefined) => {
        details = { ...details, ...(sentBody(init) as object) };
        saved = curriculum(undefined, { nameEn: 'Test curriculum 2024' });
        return Response.json(details);
      },
    });
    await get(w, 'cohort-edit').trigger('click');
    await flushPromises();
    const dialog = topDialog(w);
    expect(dialog.get('h2').text()).toBe('Sửa khóa 2024 của ZZPROG');
    expect(['cohort-cohortYear', 'cohort-code'].map((test) => get(dialog, test).attributes('readonly'))).toEqual(['', '']);
    await get(dialog, 'cohort-nameEn').setValue('Test curriculum 2024');
    await submit(w);
    expect(writes(fetch).map((call) => sentBody(call[1]))).toEqual([{ nameEn: 'Test curriculum 2024' }]);
    expect(useToast().message).toBe('Đã lưu khóa 2024.');
  });

  it('settles a new cohort whose answer was lost from the saved cohorts, and sends it once', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let listed = adminPrograms();
    const { w, fetch } = await render({
      'GET /admin/programs': () => Response.json(listed),
      [`POST /admin/programs/${PROGRAM_ID}/cohorts`]: () => {
        listed = withNewCohort();
        throw new TypeError('Failed to fetch');
      },
      [`GET /admin/programs/${PROGRAM_ID}/cohorts`]: () =>
        Response.json({ cohorts: [cohortDetails(), cohortDetails({ id: NEW_COHORT_ID, cohortYear: 2026, code: 'ZZ-PROG-2026', nameVi: 'Khóa thử 2026', language: null })] }),
      'GET /programs/ZZPROG/curricula/2026': curriculum([], { id: NEW_COHORT_ID, code: 'ZZ-PROG-2026', cohortYear: 2026, nameVi: 'Khóa thử 2026' }),
    });
    await get(w, 'cohort-add').trigger('click');
    await flushPromises();
    const dialog = topDialog(w);
    await get(dialog, 'cohort-cohortYear').setValue('2026');
    await get(dialog, 'cohort-code').setValue('ZZ-PROG-2026');
    await get(dialog, 'cohort-nameVi').setValue('Khóa thử 2026');
    await submit(w);
    expect(calls(fetch, 'POST')).toHaveLength(1);
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(get(w, 'admin-notice').text()).toBe(ADMIN_MESSAGES.vi.problem.confirmed);
    expect(get(w, 'admin-cohort').text()).toContain('Khóa 2026');
  });

  it('sends nothing on Cancel', async () => {
    const { w, fetch } = await render();
    await get(w, 'cohort-add').trigger('click');
    await flushPromises();
    await get(topDialog(w), 'cohort-cohortYear').setValue('2030');
    await get(topDialog(w), 'dialog-cancel').trigger('click');
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(writes(fetch)).toEqual([]);
  });
});
