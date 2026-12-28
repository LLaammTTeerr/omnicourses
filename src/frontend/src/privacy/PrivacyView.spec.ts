import { mount, type VueWrapper } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { useLocale } from '../locale.js';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import PrivacyView from './PrivacyView.vue';
import { PRIVACY_MESSAGES } from './messages.js';

let wrapper: VueWrapper | undefined;

async function render(signedIn = false) {
  const fetch = mockApi({});
  const { pinia, router } = await setup('/privacy', { signedIn });
  wrapper = mount(PrivacyView, { global: { plugins: [pinia, router] }, attachTo: document.body });
  return { w: wrapper, router, fetch };
}

const headings = (w: VueWrapper) => w.findAll('h1, h2').map((h) => `${h.element.tagName} ${h.text()}`);

describe('PrivacyView (UC-01 step 2, TC-B1-USER-01p)', () => {
  it('opens signed out, with no API call', async () => {
    const { w, router, fetch } = await render();
    expect(router.currentRoute.value.name).toBe('privacy');
    expect(w.get('h1').text()).toBe(PRIVACY_MESSAGES.vi.title);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('states what is stored, how long, the deletion grace period, backups and AI, in Vietnamese', async () => {
    const { w } = await render();
    expect(headings(w)).toEqual(['H1 Quyền riêng tư', 'H2 Cam kết', 'H2 OmniCourse lưu gì', 'H2 Khi bạn dùng AI', 'H2 Xuất hoặc xóa dữ liệu', 'H2 Bản sao lưu']);
    expect(w.findAll('[data-test="stored"] dt').map((dt) => dt.text())).toEqual(['Tài khoản', 'Mục tiêu', 'Bảng điểm', 'Lộ trình', 'Thiết bị', 'Thông báo', 'Lượt dùng AI']);
    const stored = w.findAll('[data-test="stored"] dd').map((dd) => dd.text());
    expect(stored[0]).toContain('thời điểm bạn đồng ý');
    expect(stored[0]).toContain('mã số sinh viên và lớp nếu bạn nhập');
    expect(stored[0]).toContain('quyền quản trị nếu bạn được cấp');
    expect(stored[4]).toContain('lần dùng gần nhất');
    const text = w.text();
    expect(text).toContain('Dữ liệu được giữ đến khi bạn xóa tài khoản.');
    expect(text).toContain('Sau 30 ngày');
    expect(text).toContain('Đăng nhập lại trước hạn đó sẽ hủy việc xóa.');
    expect(text).toContain('Bản sao lưu bị xóa muộn hơn');
    expect(text).not.toContain('xóa hẳn');
    expect(text).not.toContain('chưa chạy');
    expect(text).toContain('Cập nhật ngày 28/12/2026');
  });

  it('makes each promise once', async () => {
    const { w } = await render();
    expect(w.findAll('[data-test="promises"] li')).toHaveLength(3);
    for (const promise of ['không bao giờ hỏi hay lưu mật khẩu cổng thông tin', 'không bao giờ gửi tên, email, mã số sinh viên hay lớp']) {
      expect(w.text().split(promise), promise).toHaveLength(2);
    }
  });

  it('has one link to Your data in Settings, named after where it goes', async () => {
    const { w } = await render();
    const links = w.findAll('[aria-labelledby="privacy-control"] a');
    expect(links.map((link) => [link.text(), link.attributes('href')])).toEqual([['Mở mục Dữ liệu của bạn trong Cài đặt', '/settings#data']]);
    expect(w.find('[aria-labelledby="privacy-control"] .btn').exists()).toBe(false);
  });

  it('switches every heading and sentence, and the tab title, to English', async () => {
    const { w } = await render();
    expect(document.title).toBe('Quyền riêng tư · OmniCourse');
    useLocale().set('en');
    await nextTick();
    expect(headings(w)).toEqual(['H1 Privacy notice', 'H2 Promises', 'H2 What OmniCourse stores', 'H2 When you use AI', 'H2 Export or delete your data', 'H2 Backups']);
    expect(document.title).toBe('Privacy notice · OmniCourse');
    expect(document.documentElement.lang).toBe('en');
    const text = w.text();
    expect(text).not.toMatch(/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i);
    expect(text).toContain('Your data is kept until you delete your account.');
    expect(text).toContain('After 30 days');
    expect(text).toContain('Signing in again before then cancels the deletion.');
    expect(text).toContain('when it was last used');
    expect(text).toContain('AI use');
    expect(text).toContain('Never what you asked or what the AI answered.');
    expect(text).toContain('Last updated 28 Dec 2026');
    expect(w.get('[data-test="open-data"]').text()).toBe('Open Your data in Settings');
  });

  it('opens for a signed-in student too', async () => {
    const { router } = await render(true);
    expect(router.currentRoute.value.fullPath).toBe('/privacy');
  });
});
