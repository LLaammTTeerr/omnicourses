import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { nextTick } from 'vue';
import { createMemoryHistory, RouterView, type Router } from 'vue-router';
import { IDLE_EXCHANGE_RETRIES, QUIET_BEFORE_ROTATION_MS, SESSION_ACCOUNT_KEY, SESSION_STORAGE_KEY, useAuth } from '../auth/store.js';
import { authResult, session, user } from '../auth/testing/fixtures.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { createAppRouter } from '../router.js';
import { formatDateTime, useLocale } from '../locale.js';
import { useTheme } from '../shell/theme.js';
import { useToast } from '../shell/toast.js';
import { callsOf, closeNatively, hung, mockApi, pathOf, sentBody, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { timeAgo } from './relative-time.js';
import SettingsView from './SettingsView.vue';
import { SETTINGS_MESSAGES } from './messages.js';
import { warmRoutes } from '../testing/routes.js';

const PHONE = session({
  id: '00000000-0000-4000-8000-0000000000b2',
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  createdAt: '2026-11-02T08:00:00.000Z',
});
const OLD = session({ id: '00000000-0000-4000-8000-0000000000b3', userAgent: null, createdAt: '2026-10-30T08:00:00.000Z' });
const HERE = session({ id: '00000000-0000-4000-8000-0000000000b1', current: true, createdAt: '2026-11-01T08:00:00.000Z' });
const PURGE_AFTER = '2026-12-09T08:00:00.000Z';

let wrapper: VueWrapper | undefined;
let router: Router;

async function render(routes: Record<string, unknown> = {}, { routed = false } = {}) {
  const fetch = mockApi({ 'GET /auth/sessions': [OLD, PHONE, HERE], 'GET /programs': { programs: [] }, 'GET /users/me/onboarding': onboarding(), ...routes });
  const app = await setup('/settings');
  router = app.router;
  wrapper = mount(routed ? RouterView : SettingsView, { global: { plugins: [app.pinia, router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch };
}

const rows = (w: VueWrapper) => w.findAll('[data-test="sessions"] tbody tr');

const CONFIRMED = authResult({ token: 'zz-fresh', user: user({ className: '24CTT9' }) });
const LONGER_THAN_EVERY_IDLE_RETRY = 100;

async function renderReloaded(refreshAnswer: unknown) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-saved');
  sessionStorage.setItem(SESSION_ACCOUNT_KEY, JSON.stringify({ user: user({ className: '24CTT0' }), onboarding: onboarding() }));
  const fetch = mockApi({
    'GET /auth/sessions': [HERE],
    'GET /programs': { programs: [] },
    'GET /users/me/onboarding': onboarding(),
    'POST /auth/refresh': refreshAnswer,
    'PATCH /users/me': user(),
  });
  const pinia = createPinia();
  setActivePinia(pinia);
  const appRouter = createAppRouter(createMemoryHistory());
  await appRouter.push('/settings');
  const w = mount(SettingsView, { global: { plugins: [pinia, appRouter] }, attachTo: document.body });
  onTestFinished(() => {
    w.unmount();
    useAuth().clear();
    vi.useRealTimers();
  });
  await flushPromises();
  return { w, fetch };
}

beforeAll(() => warmRoutes('home'));

describe('SettingsView', () => {
  it('shows last use and offers one confirmed action for all other devices', async () => {
    let listed = 0;
    const mostRecent = '2026-11-03T08:00:00.000Z';
    const { w, fetch } = await render({
      'GET /auth/sessions': () => Response.json(listed++ === 0 ? [OLD, { ...PHONE, lastUsedAt: mostRecent }, HERE] : [HERE]),
      'DELETE /auth/sessions/others': status(204),
    });
    const lastUsed = rows(w)[1]!.get('time');
    expect(lastUsed.text()).toBe(timeAgo(mostRecent, 'vi'));
    expect(lastUsed.attributes('title')).toBe(formatDateTime(mostRecent, 'vi'));
    await w.get('[data-test="sign-out-others"]').trigger('click');
    await w.get('[data-test="confirm-sign-out-others"]').trigger('click');
    await flushPromises();
    expect(rows(w)).toHaveLength(1);
    expect(w.find('[data-test="sign-out-others"]').exists()).toBe(false);
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(1);
  });

  it('says that the other devices may still be signed in when signing them out fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ 'DELETE /auth/sessions/others': status(500) });
    await w.get('[data-test="sign-out-others"]').trigger('click');
    await w.get('[data-test="confirm-sign-out-others"]').trigger('click');
    await flushPromises();
    expect(useToast().message).toBe(SETTINGS_MESSAGES.vi.signOutOthersFailed);
    expect(rows(w)).toHaveLength(3);
  });

  it('shows the profile the API knows', async () => {
    const { w } = await render();
    expect(w.get('h1').text()).toBe(SETTINGS_MESSAGES.vi.title);
    expect(w.get('[data-test="display-name"]').text()).toBe('Sinh viên thử');
    expect(w.text()).toContain('zz-student@example.com');
  });

  it('keeps the user ID out of the profile, in a closed group after every student section (ADR 0011)', async () => {
    const { w } = await render();
    const group = w.get('[data-test="staff-access"]');
    expect(group.attributes('open')).toBeUndefined();
    expect(group.get('summary').text()).toBe('Dành cho quản trị');
    expect(w.get('.settings .stack').element.lastElementChild).toBe(group.element);
    expect(w.findAll('.settings .stack > section').slice(0, 2).map((section) => section.attributes('id'))).toEqual(['profile', 'study']);
    expect(w.get('#profile').find('[data-test="user-id"]').exists()).toBe(false);
    const field = w.get('[data-test="user-id"]');
    expect((field.element as HTMLInputElement).value).toBe('00000000-0000-4000-8000-000000000001');
    expect(field.attributes('readonly')).toBeDefined();
    expect(w.get('label[for="user-id"]').text()).toBe('Mã người dùng');
  });

  it('copies the user ID, says so, and keeps the focus on the button', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const { w, fetch } = await render();
    const calls = fetch.mock.calls.length;
    const copy = w.get('[data-test="copy-user-id"]');
    expect(copy.text()).toBe(SETTINGS_MESSAGES.vi.copy);
    (copy.element as HTMLElement).focus();
    await copy.trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenCalledExactlyOnceWith('00000000-0000-4000-8000-000000000001');
    expect(useToast().message).toBe(SETTINGS_MESSAGES.vi.userIdCopied);
    expect(document.activeElement).toBe(copy.element);
    expect(fetch.mock.calls.length).toBe(calls);
    vi.unstubAllGlobals();
  });

  it('selects the user ID for a manual copy when the browser refuses the clipboard', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn(() => Promise.reject(new DOMException('Denied', 'NotAllowedError'))) } });
    const { w } = await render();
    await w.get('[data-test="copy-user-id"]').trigger('click');
    await flushPromises();
    const field = w.get('[data-test="user-id"]').element as HTMLInputElement;
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length]);
    expect(useToast().message).toBe(SETTINGS_MESSAGES.vi.userIdNotCopied);
    vi.unstubAllGlobals();
  });

  it('saves the student ID and the class name, trimmed, and keeps them on the signed-in account (Lâm 4B, ADR 0019)', async () => {
    const saved = user({ studentId: '99999001', className: '24CTT0' });
    const { w, fetch } = await render({ 'PATCH /users/me': saved });
    expect(w.get('label[for="student-id"]').text()).toBe('Mã số sinh viên (MSSV)');
    await w.get('[data-test="student-id"]').setValue(' 99999001 ');
    await w.get('[data-test="class-name"]').setValue(' 24CTT0 ');
    await w.get('[data-test="profile-form"]').trigger('submit');
    await flushPromises();
    const call = fetch.mock.calls.find(([, init]) => init?.method === 'PATCH')!;
    expect(sentBody(call[1])).toEqual({ studentId: '99999001', className: '24CTT0' });
    expect(useAuth().user).toEqual(saved);
    expect(useToast().message).toBe(SETTINGS_MESSAGES.vi.profileSaved);
  });

  it('keeps the profile fields read-only until the API has confirmed a reloaded session, then shows what the API knows', async () => {
    const { w } = await renderReloaded(CONFIRMED);
    const className = w.get('[data-test="class-name"]');
    expect(className.attributes('readonly')).toBeDefined();
    expect((className.element as HTMLInputElement).value).toBe('24CTT0');

    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);
    await flushPromises();
    expect(className.attributes('readonly')).toBeUndefined();
    expect((className.element as HTMLInputElement).value).toBe('24CTT9');
  });

  it('sends only what the student changed since the API confirmed the profile', async () => {
    const { w, fetch } = await renderReloaded(CONFIRMED);
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS);
    await flushPromises();
    await w.get('[data-test="student-id"]').setValue('99999002');
    await w.get('[data-test="profile-form"]').trigger('submit');
    await flushPromises();
    expect(callsOf(fetch, 'PATCH').map(([, init]) => sentBody(init))).toEqual([{ studentId: '99999002' }]);
  });

  it('asks the API to confirm the session again from Save once the idle retries are spent, says so while that fails, and saves nothing from the copy', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let down = true;
    const { w, fetch } = await renderReloaded(() => (down ? new Response(null, { status: 503 }) : Response.json(CONFIRMED)));
    const exchanges = () => fetch.mock.calls.filter((call) => pathOf(call) === '/auth/refresh').length;
    await vi.advanceTimersByTimeAsync(QUIET_BEFORE_ROTATION_MS * LONGER_THAN_EVERY_IDLE_RETRY);
    expect(exchanges()).toBe(1 + IDLE_EXCHANGE_RETRIES);

    await w.get('[data-test="profile-form"]').trigger('submit');
    await flushPromises();
    expect(exchanges()).toBe(2 + IDLE_EXCHANGE_RETRIES);
    expect(w.get('[data-test="profile-save-failed"]').text()).toBe(SETTINGS_MESSAGES.vi.profileSaveFailed);
    expect(w.get('[data-test="class-name"]').attributes('readonly')).toBeDefined();
    expect(w.get('[data-test="profile-form"]').classes('shake')).toBe(true);

    down = false;
    await w.get('[data-test="profile-form"]').trigger('submit');
    await flushPromises();
    expect(w.find('[data-test="profile-save-failed"]').exists()).toBe(false);
    expect(w.get('[data-test="class-name"]').attributes('readonly')).toBeUndefined();
    expect((w.get('[data-test="class-name"]').element as HTMLInputElement).value).toBe('24CTT9');
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it('shows the saved values and clears both with blank fields', async () => {
    const fetch = mockApi({ 'GET /auth/sessions': [HERE], 'GET /programs': { programs: [] }, 'GET /users/me/onboarding': onboarding(), 'PATCH /users/me': user() });
    const app = await setup('/settings');
    useAuth().user = user({ studentId: '99999001', className: '24CTT0' });
    wrapper = mount(SettingsView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
    await flushPromises();
    expect((wrapper.get('[data-test="student-id"]').element as HTMLInputElement).value).toBe('99999001');
    expect((wrapper.get('[data-test="class-name"]').element as HTMLInputElement).value).toBe('24CTT0');
    await wrapper.get('[data-test="student-id"]').setValue('  ');
    await wrapper.get('[data-test="class-name"]').setValue('');
    await wrapper.get('[data-test="profile-form"]').trigger('submit');
    await flushPromises();
    const call = fetch.mock.calls.find(([, init]) => init?.method === 'PATCH')!;
    expect(sentBody(call[1])).toEqual({ studentId: null, className: null });
    expect(useAuth().user).toMatchObject({ studentId: null, className: null });
  });

  it('sends only the field the student changed, so the other one is not written back', async () => {
    const fetch = mockApi({ 'GET /auth/sessions': [HERE], 'GET /programs': { programs: [] }, 'GET /users/me/onboarding': onboarding(), 'PATCH /users/me': user({ studentId: '99999002', className: '24CTT3' }) });
    const app = await setup('/settings');
    useAuth().user = user({ studentId: '99999001', className: '24CTT0' });
    wrapper = mount(SettingsView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
    await flushPromises();
    const submit = async () => {
      await wrapper!.get('[data-test="profile-form"]').trigger('submit');
      await flushPromises();
    };
    await wrapper.get('[data-test="student-id"]').setValue('99999002');
    await submit();
    expect((wrapper.get('[data-test="class-name"]').element as HTMLInputElement).value).toBe('24CTT3');
    await wrapper.get('[data-test="class-name"]').setValue('24CTT1');
    await submit();
    expect(callsOf(fetch, 'PATCH').map(([, init]) => sentBody(init))).toEqual([{ studentId: '99999002' }, { className: '24CTT1' }]);
  });

  it.each(['9999900', '999990011', '9999900a', '９９９９９００１'])('refuses the student ID %s without calling the API', async (value) => {
    const { w, fetch } = await render();
    await w.get('[data-test="student-id"]').setValue(value);
    await w.get('[data-test="profile-form"]').trigger('submit');
    await flushPromises();
    expect(w.get('#student-id-error').text()).toBe(SETTINGS_MESSAGES.vi.studentIdInvalid);
    expect(w.get('[data-test="student-id"]').attributes('aria-invalid')).toBe('true');
    expect(w.get('[data-test="student-id"]').attributes('aria-describedby')).toBe('student-id-error');
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it('refuses a class name longer than 32 characters, counted in code points', async () => {
    const { w, fetch } = await render();
    await w.get('[data-test="class-name"]').setValue('😀'.repeat(33));
    await w.get('[data-test="profile-form"]').trigger('submit');
    await flushPromises();
    expect(w.get('#class-name-error').text()).toBe(SETTINGS_MESSAGES.vi.classNameTooLong);
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it.each([
    ['student-id', '99999001', 'studentId must be exactly 8 digits 0-9', 'studentIdInvalid'],
    ['class-name', '24CTT\t0', 'className must not contain control characters', 'classNameRefused'],
  ] as const)('marks the %s the API refuses, with no outage message (400)', async (field, typed, detail, key) => {
    const { w } = await render({ 'PATCH /users/me': status(400, { statusCode: 400, code: 'validation_failed', message: [detail] }) });
    const input = w.get(`[data-test="${field}"]`);
    await input.setValue(typed);
    await w.get('[data-test="profile-form"]').trigger('submit');
    await flushPromises();
    expect(w.get(`#${field}-error`).text()).toBe(SETTINGS_MESSAGES.vi[key]);
    expect(input.attributes('aria-invalid')).toBe('true');
    expect(input.attributes('aria-describedby')).toBe(`${field}-error`);
    expect(document.activeElement).toBe(input.element);
    expect(w.find('[data-test="profile-save-failed"]').exists()).toBe(false);
  });

  it('drops an old "could not save" when the next try is refused', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ 'PATCH /users/me': status(500) });
    const submit = async () => {
      await w.get('[data-test="profile-form"]').trigger('submit');
      await flushPromises();
    };
    await w.get('[data-test="student-id"]').setValue('99999001');
    await submit();
    expect(w.find('[data-test="profile-save-failed"]').exists()).toBe(true);
    await w.get('[data-test="student-id"]').setValue('123');
    await submit();
    expect(w.find('#student-id-error').exists()).toBe(true);
    expect(w.find('[data-test="profile-save-failed"]').exists()).toBe(false);
  });

  it('says when saving failed, keeps what was typed, and logs no value', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ 'PATCH /users/me': status(500) });
    await w.get('[data-test="student-id"]').setValue('99999001');
    await w.get('[data-test="class-name"]').setValue('24CTT0');
    await w.get('[data-test="profile-form"]').trigger('submit');
    await flushPromises();
    expect(w.get('[data-test="profile-save-failed"]').text()).toBe(SETTINGS_MESSAGES.vi.profileSaveFailed);
    expect((w.get('[data-test="student-id"]').element as HTMLInputElement).value).toBe('99999001');
    expect(useAuth().user?.studentId).toBeNull();
    expect(JSON.stringify(error.mock.calls)).not.toMatch(/99999001|24CTT0/);
  });

  it('lists the sessions, this device first, then the newest, each named after its browser (ADR 0002)', async () => {
    const { w } = await render();
    expect(rows(w).map((row) => row.get('td').text())).toEqual(['Chrome · Linux', 'Safari · iPhone', 'Thiết bị không rõ']);
    expect(rows(w)[0]!.get('td:last-child').text()).toBe('Thiết bị này');
    expect(rows(w)[0]!.find('button').exists()).toBe(false);
    expect(rows(w)[1]!.get('button').attributes('aria-label')).toBe('Đăng xuất Safari · iPhone');
  });

  it('revokes another session after asking, then lists the sessions again', async () => {
    let listed = 0;
    const { w, fetch } = await render({
      'GET /auth/sessions': () => Response.json(listed++ === 0 ? [OLD, PHONE, HERE] : [HERE]),
      [`DELETE /auth/sessions/${PHONE.id}`]: status(204),
    });
    await rows(w)[1]!.get('button').trigger('click');
    await flushPromises();
    const dialog = w.get('dialog[open]');
    expect(dialog.attributes('role')).toBe('alertdialog');
    expect(dialog.text()).toContain('Safari · iPhone phải đăng nhập lại.');
    expect(fetch).not.toHaveBeenCalledWith(expect.stringContaining(PHONE.id), expect.anything());

    await dialog.findAll('button').find((b) => b.text() === SETTINGS_MESSAGES.vi.revoke)!.trigger('click');
    await flushPromises();
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining(`/auth/sessions/${PHONE.id}`), expect.objectContaining({ method: 'DELETE' }));
    expect(rows(w)).toHaveLength(1);
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(useToast().message).toBe(SETTINGS_MESSAGES.vi.revoked);
  });

  it('keeps the revoke dialog open until the answer arrives', async () => {
    let answer!: (response: Response) => void;
    const { w } = await render({
      [`DELETE /auth/sessions/${PHONE.id}`]: () => new Promise<Response>((resolve) => (answer = resolve)),
    });
    await rows(w)[1]!.get('button').trigger('click');
    await flushPromises();
    const button = (name: string) => w.get('dialog[open]').findAll('button').find((b) => b.text() === name)!;
    await button(SETTINGS_MESSAGES.vi.revoke).trigger('click');
    expect(button(SETTINGS_MESSAGES.vi.cancel).attributes('disabled')).toBeDefined();

    await w.get('dialog[open]').trigger('cancel');
    expect(w.find('dialog[open]').exists()).toBe(true);

    answer(new Response(null, { status: 204 }));
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(false);
  });

  it('puts the focus on the sessions heading after a revoke, since the row that opened the dialog is gone (A11Y-01b, #119)', async () => {
    let listed = 0;
    const { w } = await render({
      'GET /auth/sessions': () => Response.json(listed++ === 0 ? [OLD, PHONE, HERE] : [HERE]),
      [`DELETE /auth/sessions/${PHONE.id}`]: status(204),
    });
    await rows(w)[1]!.get('button').trigger('click');
    await flushPromises();
    await w.get('dialog[open]').findAll('button').find((b) => b.text() === SETTINGS_MESSAGES.vi.revoke)!.trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(w.get('#security-title').element);
  });

  it('treats a session that already ended as revoked: says so, lists the sessions again and moves the focus like a plain revoke', async () => {
    let listed = 0;
    const { w } = await render({
      'GET /auth/sessions': () => Response.json(listed++ === 0 ? [OLD, PHONE, HERE] : [HERE]),
      [`DELETE /auth/sessions/${OLD.id}`]: status(404),
    });
    await rows(w)[2]!.get('button').trigger('click');
    await flushPromises();
    await w.get('dialog[open]').findAll('button').find((b) => b.text() === SETTINGS_MESSAGES.vi.revoke)!.trigger('click');
    await flushPromises();
    expect(useToast().message).toBe(SETTINGS_MESSAGES.vi.revoked);
    expect(rows(w)).toHaveLength(1);
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(document.activeElement).toBe(w.get('#security-title').element);
  });

  it('keeps the focus on Save and Export while they work, and sends one request for a second press (A11Y-01b, #119)', async () => {
    const { w, fetch } = await render({ 'PATCH /users/me': hung, 'GET /users/me/export': hung });
    const save = w.get('[data-test="profile-form"] button[type="submit"]');
    const exportButton = w.get('[data-test="export"]');
    (save.element as HTMLElement).focus();
    await w.get('[data-test="profile-form"]').trigger('submit');
    await w.get('[data-test="profile-form"]').trigger('submit');
    await flushPromises();
    expect(document.activeElement).toBe(save.element);
    (exportButton.element as HTMLElement).focus();
    await exportButton.trigger('click');
    await exportButton.trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(exportButton.element);
    for (const busy of [save, exportButton]) {
      expect(busy.attributes('disabled')).toBeUndefined();
      expect(busy.attributes('aria-disabled')).toBe('true');
    }
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(1);
    expect(fetch.mock.calls.filter(([input]) => String(input).endsWith('/users/me/export'))).toHaveLength(1);
  });

  it('keeps the session when the student cancels', async () => {
    const { w, fetch } = await render();
    await rows(w)[1]!.get('button').trigger('click');
    await flushPromises();
    await w.get('dialog[open]').findAll('button').find((b) => b.text() === 'Hủy')!.trigger('click');
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toEqual([]);
  });

  it('downloads the export as a file (ADR 0004)', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:zz'), revokeObjectURL: vi.fn() });
    const downloads: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
    const { w, fetch } = await render({ 'GET /users/me/export': { exportedAt: '2026-11-09T00:00:00.000Z', user: {}, tables: {} } });
    await w.findAll('button').find((b) => b.text().includes('Xuất dữ liệu'))!.trigger('click');
    await flushPromises();
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/users/me/export'), expect.objectContaining({ headers: { Authorization: 'Bearer zz-token' } }));
    const saved = vi.mocked(URL.createObjectURL).mock.calls[0]![0] as Blob;
    expect(JSON.parse(await saved.text())).toEqual({ exportedAt: '2026-11-09T00:00:00.000Z', user: {}, tables: {} });
    expect(downloads).toEqual(['omnicourse-account.json']);
    expect(useToast().message).toBe('Đã tải về omnicourse-account.json.');
  });

  it('says when the export failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ 'GET /users/me/export': status(500) });
    await w.findAll('button').find((b) => b.text().includes('Xuất dữ liệu'))!.trigger('click');
    await flushPromises();
    expect(useToast().message).toBe(SETTINGS_MESSAGES.vi.exportFailed);
  });

  it.each([
    { route: 'GET /users/me/export', press: (w: VueWrapper) => w.get('[data-test="export"]').trigger('click') },
    { route: 'PATCH /users/me', press: (w: VueWrapper) => w.get('[data-test="profile-form"]').trigger('submit') },
  ])('shows and logs no failure when $route finds the session ended', async ({ route, press }) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ [route]: status(401) });
    await press(w);
    await flushPromises();
    expect(useAuth().signedIn).toBe(false);
    expect(w.find('[role="alert"]').exists()).toBe(false);
    expect(consoleError).not.toHaveBeenCalled();
  });

  async function openDeletion(w: VueWrapper) {
    await w.findAll('#data button').find((b) => b.text().includes('Xóa tài khoản'))!.trigger('click');
    await flushPromises();
    return w.get('dialog[open]');
  }

  it('focuses Delete account without scrolling before opening the deletion dialog', async () => {
    const { w, fetch } = await render();
    const button = w.findAll('#data button').find((b) => b.text().includes('Xóa tài khoản'))!;
    const focus = vi.spyOn(button.element as HTMLButtonElement, 'focus');
    await button.trigger('click');
    await flushPromises();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(w.find('dialog[open]').exists()).toBe(true);
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toEqual([]);
  });

  it('focuses "Sign out all other devices" before opening its dialog, so that every browser can return the focus', async () => {
    const { w } = await render();
    const button = w.get<HTMLButtonElement>('[data-test="sign-out-others"]');
    const focus = vi.spyOn(button.element, 'focus');
    await button.trigger('click');
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(w.find('dialog[open]').exists()).toBe(true);
  });

  it('names the account, says what is deleted and when, and asks for the password before deleting (ADR 0004)', async () => {
    const { w } = await render();
    const dialog = await openDeletion(w);
    expect(dialog.text()).toContain('zz-student@example.com');
    expect(dialog.text()).toContain('Bảng điểm, lộ trình và tài khoản bị xóa sau 30 ngày. Bản sao lưu bị xóa muộn hơn.');
    expect(dialog.text()).toContain('Đăng nhập lại trong 30 ngày đó để giữ tài khoản.');
    const go = dialog.findAll('button').find((b) => b.text().includes('Xóa tài khoản'))!;
    expect(go.attributes('disabled')).toBeDefined();
    await dialog.get('#delete-password').setValue('zz-password-1');
    expect(go.attributes('disabled')).toBeUndefined();
  });

  it('keeps the student signed in on a wrong password (403)', async () => {
    const { w } = await render({ 'DELETE /users/me': status(403, { statusCode: 403, code: 'wrong_password', message: 'Wrong password' }) });
    const dialog = await openDeletion(w);
    await dialog.get('#delete-password').setValue('zz-wrong-password');
    await dialog.get('form').trigger('submit');
    await flushPromises();
    expect(dialog.get('[role="alert"]').text()).toBe(SETTINGS_MESSAGES.vi.wrongPassword);
    expect(dialog.get('#delete-password').attributes('aria-invalid')).toBe('true');
    expect(useAuth().signedIn).toBe(true);
    expect(router.currentRoute.value.name).toBe('settings');
  });

  it('says the account is locked for up to 15 minutes when wrong passwords locked it (429 too_many_sign_in_attempts)', async () => {
    const { w } = await render({ 'DELETE /users/me': status(429, { statusCode: 429, code: 'too_many_sign_in_attempts', message: 'locked' }) });
    const dialog = await openDeletion(w);
    await dialog.get('#delete-password').setValue('zz-password-1');
    await dialog.get('form').trigger('submit');
    await flushPromises();
    expect(dialog.get('[role="alert"]').text()).toBe('Nhập sai mật khẩu quá nhiều lần nên tài khoản bị tạm khóa tối đa 15 phút. Đợi rồi thử lại.');
    expect(useAuth().signedIn).toBe(true);
  });

  it('keeps the dialog open while the deletion is out, and says a wrong password there', async () => {
    let answer!: (response: Response) => void;
    const { w } = await render({ 'DELETE /users/me': () => new Promise<Response>((resolve) => (answer = resolve)) });
    const dialog = await openDeletion(w);
    await dialog.get('#delete-password').setValue('zz-wrong-password');
    await dialog.get('form').trigger('submit');
    await flushPromises();
    expect(dialog.findAll('button').find((b) => b.text() === SETTINGS_MESSAGES.vi.keep)!.attributes('disabled')).toBeDefined();
    expect(dialog.get('[role="status"]').text()).toBe('Đang xử lý…');
    await dialog.trigger('cancel');
    closeNatively(dialog.element);
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(true);

    answer(status(403, { statusCode: 403, code: 'wrong_password', message: 'Wrong password' })());
    await flushPromises();
    expect(w.get('dialog[open] [role="alert"]').text()).toBe(SETTINGS_MESSAGES.vi.wrongPassword);
    expect(useAuth().signedIn).toBe(true);
  });

  it('stays on the page when the student goes back during the deletion, then leaves once it is done', async () => {
    let answer!: (response: Response) => void;
    const { w } = await render(
      { 'DELETE /users/me': () => new Promise<Response>((resolve) => (answer = resolve)), 'GET /health': { status: 'ok', database: 'up' }, 'GET /guides': { guides: [] } },
      { routed: true },
    );
    await router.push('/guides');
    await router.push('/settings');
    await flushPromises();
    const dialog = await openDeletion(w);
    await dialog.get('#delete-password').setValue('zz-password-1');
    await dialog.get('form').trigger('submit');
    await flushPromises();
    router.back();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/settings');
    expect(w.find('dialog[open]').exists()).toBe(true);

    answer(Response.json({ purgeAfter: PURGE_AFTER }, { status: 202 }));
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('home');
    expect(useAuth().signedIn).toBe(false);
  });

  it('says a deletion that got no answer may have gone through', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const timer = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timer.signal);
    const { w } = await render({ 'DELETE /users/me': hung });
    const dialog = await openDeletion(w);
    await dialog.get('#delete-password').setValue('zz-password-1');
    await dialog.get('form').trigger('submit');
    await flushPromises();
    timer.abort(new DOMException('The operation timed out.', 'TimeoutError'));
    await flushPromises();
    expect(w.get('dialog[open] [role="alert"]').text()).toBe(
      'OmniCourse chưa trả lời, có thể việc xóa đã xong. Nếu thử lại mà bị đăng xuất thì tài khoản đã được hẹn xóa, và đăng nhập lại sẽ hủy việc xóa.',
    );
    expect(useAuth().signedIn).toBe(true);
  });

  it('signs out here and says when the deletion completes', async () => {
    const { w, fetch } = await render({ 'DELETE /users/me': () => Response.json({ purgeAfter: PURGE_AFTER }, { status: 202 }) });
    const dialog = await openDeletion(w);
    await dialog.get('#delete-password').setValue('zz-password-1');
    await dialog.get('form').trigger('submit');
    await flushPromises();
    expect(sentBody(fetch.mock.calls.at(-1)![1])).toEqual({ password: 'zz-password-1' });
    expect(useAuth().signedIn).toBe(false);
    expect(router.currentRoute.value.name).toBe('home');
    expect(useToast().message).toBe(`Tài khoản sẽ bị xóa sau ${formatDateTime(PURGE_AFTER, 'vi')}. Đăng nhập lại trước đó để giữ tài khoản.`);
  });

  it('signs out on the server and goes to the home page', async () => {
    const { w, fetch } = await render({ 'POST /auth/sign-out': status(204) });
    await w.get('button.sign-out').trigger('click');
    await flushPromises();
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/auth/sign-out'), expect.objectContaining({ method: 'POST' }));
    expect(useAuth().signedIn).toBe(false);
    expect(router.currentRoute.value.name).toBe('home');
    expect(useToast().message).toBe(SETTINGS_MESSAGES.vi.signedOut);
  });

  it('switches the theme and the language', async () => {
    const { w } = await render();
    await w.findAll('#look .seg button').find((b) => b.text() === 'Tối')!.trigger('click');
    expect(useTheme().theme).toBe('dark');
    await w.findAll('#look .seg button').find((b) => b.text() === 'English')!.trigger('click');
    await nextTick();
    expect(useLocale().lang).toBe('en');
    expect(w.get('h1').text()).toBe('Settings');
    expect(w.get('#look .seg button[aria-pressed="true"]').text()).toBe('Dark');
  });

  it('lists each section of the page once, under the name its card has', async () => {
    const { w } = await render({ 'GET /programs': hung });
    for (const link of w.findAll('.snav a')) expect(w.get(`${link.attributes('href')} h2`).text()).toBe(link.text());
    expect(w.findAll('.snav a')).toHaveLength(w.findAll('.settings .stack > section').length);
  });

  it('keeps the label of Save and Export while they work', async () => {
    const { w } = await render({ 'PATCH /users/me': hung, 'GET /users/me/export': hung });
    await w.get('[data-test="profile-form"]').trigger('submit');
    await w.get('[data-test="export"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-test="profile-form"] button[type="submit"]').text()).toBe(SETTINGS_MESSAGES.vi.saveProfile);
    expect(w.get('[data-test="export"]').text()).toBe(SETTINGS_MESSAGES.vi.export);
  });

  it('says when the sessions cannot be loaded, with a way to try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let calls = 0;
    const { w } = await render({ 'GET /auth/sessions': () => (calls++ === 0 ? new Response(null, { status: 500 }) : Response.json([HERE])) });
    expect(w.get('#security [role="alert"]').text()).toContain(SETTINGS_MESSAGES.vi.sessionsFailed);
    await w.get('#security [role="alert"] button').trigger('click');
    await flushPromises();
    expect(rows(w)).toHaveLength(1);
  });

  it('says when the sessions cannot be listed again after a revoke, and keeps the list', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let listed = 0;
    const { w } = await render({
      'GET /auth/sessions': () => (listed++ === 0 ? Response.json([OLD, PHONE, HERE]) : new Response(null, { status: 500 })),
      [`DELETE /auth/sessions/${PHONE.id}`]: status(204),
    });
    await rows(w)[1]!.get('button').trigger('click');
    await flushPromises();
    await w.get('dialog[open]').findAll('button').find((b) => b.text() === SETTINGS_MESSAGES.vi.revoke)!.trigger('click');
    await flushPromises();
    expect(w.get('#security [role="alert"]').text()).toContain(SETTINGS_MESSAGES.vi.sessionsFailed);
    expect(rows(w)).toHaveLength(3);
  });

  it('stays quiet and shows no revoke error toast when revoking a session answers 401', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ [`DELETE /auth/sessions/${PHONE.id}`]: status(401) });
    useToast().message = '';
    await rows(w)[1]!.get('button').trigger('click');
    await flushPromises();
    await w.get('dialog[open]').findAll('button').find((b) => b.text() === SETTINGS_MESSAGES.vi.revoke)!.trigger('click');
    await flushPromises();
    expect(useAuth().signedIn).toBe(false);
    expect(consoleError).not.toHaveBeenCalled();
    expect(useToast().message).toBe('');
  });
});
