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
    expect(headings(w)).toEqual(['H1 Quyền riêng tư', 'H2 Chúng tôi lưu gì', 'H2 Lưu bao lâu', 'H2 Xuất hoặc xóa dữ liệu', 'H2 Bản sao lưu', 'H2 Email', 'H2 Cloudflare', 'H2 AI']);
    const stored = w.findAll('[data-test="stored"] li').map((li) => li.text());
    for (const start of ['Tài khoản:', 'Câu trả lời khi bắt đầu:', 'Bảng điểm:', 'Lộ trình:', 'Phiên đăng nhập:', 'Số lần dùng AI:', 'Liên kết chia sẻ:', 'Thông báo:']) {
      expect(stored.some((item) => item.startsWith(start)), start).toBe(true);
    }
    expect(stored[0]).toContain('mã số sinh viên và lớp nếu bạn đã nhập');
    expect(stored[0]).toContain('thời điểm bạn đồng ý');
    expect(stored.find((item) => item.startsWith('Phiên đăng nhập:'))).toContain('lần dùng gần nhất');
    expect(stored).toEqual(PRIVACY_MESSAGES.vi.stored);
    const text = w.text();
    expect(text).toContain(PRIVACY_MESSAGES.vi.kept);
    expect(text).toContain('Sau 30 ngày');
    expect(text).toContain('Đăng nhập lại trước hạn đó sẽ hủy việc xóa.');
    expect(text).toContain('14 bản gần nhất');
    expect(text).toContain('Mỗi đêm, máy chủ cũng lưu một bản sao và giữ 14 bản gần nhất');
    expect(text).not.toContain('chưa chạy');
    expect(text).toContain('Cloudflare xử lý địa chỉ IP của bạn');
    expect(text).toContain('Không bao giờ gửi tên, email hay mã số sinh viên từ tài khoản của bạn.');
    expect(text).toContain(PRIVACY_MESSAGES.vi.notExported);
    expect(text).toContain('không bao giờ hỏi hay lưu mật khẩu cổng thông tin');
    expect(text).toContain('Cập nhật ngày 29/12/2026.');
  });

  it('makes each promise once', async () => {
    const { w } = await render();
    for (const promise of ['không bao giờ hỏi hay lưu mật khẩu cổng thông tin', 'Không bao giờ gửi tên, email hay mã số sinh viên từ tài khoản của bạn.']) {
      expect(w.text().split(promise), promise).toHaveLength(2);
    }
  });

  it('names the Settings labels the student will see to export or delete', async () => {
    const { w } = await render();
    expect(w.get('[data-test="export"]').text()).toContain('Cài đặt → Dữ liệu của bạn → Xuất dữ liệu');
    expect(w.get('[data-test="delete"]').text()).toContain('Cài đặt → Dữ liệu của bạn → Xóa tài khoản');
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
    expect(headings(w)).toEqual(['H1 Privacy notice', 'H2 What we store', 'H2 How long we keep it', 'H2 Export or delete your data', 'H2 Backups', 'H2 Email', 'H2 Cloudflare', 'H2 AI']);
    expect(document.title).toBe('Privacy notice · OmniCourse');
    expect(document.documentElement.lang).toBe('en');
    const text = w.text();
    expect(text).not.toMatch(/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i);
    expect(text).toContain(PRIVACY_MESSAGES.en.kept);
    expect(text).toContain('After 30 days');
    expect(text).toContain('Signing in again before then cancels the deletion.');
    expect(text).toContain('when it was last used');
    expect(text).toContain('AI usage counts');
    expect(text).toContain('Never what you asked or what the AI answered.');
    expect(text).toContain('Last updated 29 Dec 2026.');
    expect(w.get('[data-test="export"]').text()).toContain('Settings → Your data → Export data');
    expect(w.get('[data-test="delete"]').text()).toContain('Settings → Your data → Delete account');
    expect(w.get('[data-test="open-data"]').text()).toBe('Open Your data in Settings');
  });

  it('opens for a signed-in student too', async () => {
    const { router } = await render(true);
    expect(router.currentRoute.value.fullPath).toBe('/privacy');
  });
});
