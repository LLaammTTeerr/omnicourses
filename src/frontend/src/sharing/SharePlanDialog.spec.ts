import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import { useAuth } from '../auth/store.js';
import { useLocale } from '../locale.js';
import { PLAN_ID } from '../plans/testing/fixtures.js';
import { mockApi, sentBody, status } from '../testing/fetch.js';
import { signedInPinia } from '../testing/signed-in.js';
import { statusRegionOf, statusRegions } from '../testing/status-region.js';
import type { PlanShare } from './api.js';
import SharePlanDialog from './SharePlanDialog.vue';

const SHARE_TOKEN = 'q3T0c6mJm0mB1bqT8mWl2k0E1e8b6Zb1K3w1r5yX9aA';

function makeShare(overrides: Partial<PlanShare> = {}): PlanShare {
  return {
    token: SHARE_TOKEN,
    showName: false,
    showTranscriptChecks: false,
    createdAt: '2026-11-25T10:30:00.000Z',
    ...overrides,
  };
}

let wrapper: VueWrapper | undefined;

function mountDialog(open = true, planName = 'Kế hoạch chính') {
  const pinia = signedInPinia();
  wrapper = mount(SharePlanDialog, {
    props: { open, planId: PLAN_ID, planName },
    global: { plugins: [pinia] },
    attachTo: document.body,
  });
  return { w: wrapper, pinia };
}

const QUESTION = '[data-test="share-discard-question"]';
async function answer(w: VueWrapper, choice: 'share-keep-editing' | 'share-discard'): Promise<void> {
  await w.get(`[data-test="${choice}"]`).trigger('click');
  await flushPromises();
}

describe('SharePlanDialog (F9, UC-09, ADR 0010)', () => {
  it('fetches GET /plans/:id/share only once opened, creates a link, and shows the open link', async () => {
    const puts: unknown[] = [];
    const fetch = mockApi({
      [`GET /plans/${PLAN_ID}/share`]: { share: null },
      [`PUT /plans/${PLAN_ID}/share`]: (init: RequestInit | undefined) => {
        const body = sentBody(init) as { showName?: boolean; showTranscriptChecks?: boolean };
        puts.push(body);
        return Response.json(makeShare({ showName: Boolean(body.showName), showTranscriptChecks: Boolean(body.showTranscriptChecks) }));
      },
    });

    const { w } = mountDialog(false);
    await flushPromises();
    expect(fetch).not.toHaveBeenCalled();

    await w.setProps({ open: true });
    await flushPromises();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(w.find('[data-test="active-share"]').exists()).toBe(false);
    expect(w.find('[data-test="transcript-checks-warning"]').exists()).toBe(false);
    const lead = w.get('#share-plan-lead');
    expect(lead.text()).toBe('Kế hoạch chính');

    await w.get('[data-test="share-show-name"]').setValue(true);
    await w.get('[data-test="create-share-link"]').trigger('click');
    await flushPromises();
    expect(lead.text(), 'the link exists, so nothing is left to create').toBe('Kế hoạch chính');

    expect(puts).toEqual([{ showName: true, showTranscriptChecks: false }]);
    const urlInput = w.get('[data-test="share-url"]').element as HTMLInputElement;
    expect(urlInput.value).toBe(`${window.location.origin}/shared/${SHARE_TOKEN}`);
    const openLink = w.get('[data-test="open-shared-plan"]');
    expect(openLink.attributes('href')).toBe(`/shared/${SHARE_TOKEN}`);
    expect(openLink.attributes('target')).toBe('_blank');
  });

  it('stages active-link option changes so the ADR 0010 privacy warning is shown before saving (vi and en)', async () => {
    let current = makeShare();
    const puts: unknown[] = [];
    mockApi({
      [`GET /plans/${PLAN_ID}/share`]: () => Response.json({ share: current }),
      [`PUT /plans/${PLAN_ID}/share`]: (init: RequestInit | undefined) => {
        const body = sentBody(init) as { showName?: boolean; showTranscriptChecks?: boolean };
        puts.push(body);
        current = { ...current, ...body };
        return Response.json(current);
      },
    });

    const { w } = mountDialog(true);
    await flushPromises();
    expect(w.find('[data-test="transcript-checks-warning"]').exists()).toBe(false);
    expect((w.get('[data-test="save-share-options"]').element as HTMLButtonElement).disabled).toBe(true);

    await w.get('[data-test="share-show-transcript-checks"]').setValue(true);
    await flushPromises();
    expect(puts).toEqual([]);
    expect((w.get('[data-test="save-share-options"]').element as HTMLButtonElement).disabled).toBe(false);
    const warningVi = w.get('[data-test="transcript-checks-warning"]').text();
    expect(warningVi).toContain('đạt, trượt hoặc đang học');
    expect(w.text()).toContain('Điểm số');

    useLocale().set('en');
    await flushPromises();
    const warningEn = w.get('[data-test="transcript-checks-warning"]').text();
    expect(warningEn).toContain('passed, failed or are taking now');
    expect(w.text()).toContain('Grades and contact details stay hidden');

    await w.get('[data-test="save-share-options"]').trigger('click');
    await flushPromises();
    expect(puts).toEqual([{ showTranscriptChecks: true }]);
    expect((w.get('[data-test="save-share-options"]').element as HTMLButtonElement).disabled).toBe(true);

    await w.get('[data-test="share-show-transcript-checks"]').setValue(false);
    await flushPromises();
    expect(puts).toEqual([{ showTranscriptChecks: true }]);
    expect(w.find('[data-test="transcript-checks-warning"]').exists()).toBe(false);
    await w.get('[data-test="save-share-options"]').trigger('click');
    await flushPromises();
    expect(puts).toEqual([{ showTranscriptChecks: true }, { showTranscriptChecks: false }]);
  });

  it('holds the link back while a choice on a live link is unsaved', async () => {
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: { share: makeShare({ showName: true }) } });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const { w } = mountDialog(true);
    useLocale().set('en');
    await flushPromises();
    const copy = () => w.get('[data-test="copy-share-link"]');
    const url = () => w.get('[data-test="share-url"]').element as HTMLInputElement;
    const openLink = () => w.get('[data-test="open-shared-plan"]');
    await copy().trigger('click');
    await flushPromises();
    const regions = statusRegions(w);

    await w.get('[data-test="share-show-name"]').setValue(false);

    expect((copy().element as HTMLButtonElement).disabled).toBe(true);
    expect(copy().text()).toBe('Copy link');
    expect(url().disabled).toBe(true);
    expect(openLink().attributes('href')).toBeUndefined();
    expect(openLink().attributes('aria-disabled')).toBe('true');
    const notice = w.get('[data-test="unsaved-choices-notice"]');
    expect(notice.text()).toBe('Save changes to use the link.');
    expect(regions).toContain(statusRegionOf(notice));

    await w.get('[data-test="share-show-name"]').setValue(true);

    expect((copy().element as HTMLButtonElement).disabled).toBe(false);
    expect(url().disabled).toBe(false);
    expect(openLink().attributes('href')).toBe(`/shared/${SHARE_TOKEN}`);
    expect(openLink().attributes('aria-disabled')).toBeUndefined();
    expect(w.find('[data-test="unsaved-choices-notice"]').exists()).toBe(false);
  });

  it('asks before closing with unsaved choices, from both close buttons and the dialog itself', async () => {
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: { share: makeShare({ showName: true }) } });
    const { w } = mountDialog(true);
    useLocale().set('en');
    await flushPromises();
    const closers = [
      () => w.get('.dialog-close').trigger('click'),
      () => w.findAll('.share-acts button').find((button) => button.text() === 'Close')!.trigger('click'),
      () => w.get('dialog').trigger('cancel'),
    ];

    await w.get('[data-test="share-show-name"]').setValue(false);
    for (const close of closers) {
      await close();
      expect(w.get(`${QUESTION} p`).text()).toBe('Discard your unsaved changes?');
      expect(document.activeElement).toBe(w.get('[data-test="share-keep-editing"]').element);
      await answer(w, 'share-keep-editing');
      expect(w.find(QUESTION).exists()).toBe(false);
      expect((w.get('[data-test="share-show-name"]').element as HTMLInputElement).checked).toBe(false);
    }
    expect(w.emitted('close')).toBeUndefined();

    await closers[0]!();
    await answer(w, 'share-discard');
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('closes without asking when every choice is saved', async () => {
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: { share: makeShare() } });
    const { w } = mountDialog(true);
    await flushPromises();

    await w.get('.dialog-close').trigger('click');

    expect(w.find(QUESTION).exists()).toBe(false);
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('never asks a reader who is signed out', async () => {
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: { share: makeShare() } });
    const { w } = mountDialog(true);
    await flushPromises();
    await w.get('[data-test="share-show-name"]').setValue(true);
    vi.spyOn(useAuth(), 'signedIn', 'get').mockReturnValue(false);

    await w.get('.dialog-close').trigger('click');

    expect(w.find(QUESTION).exists()).toBe(false);
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('takes the question back once the choices match the saved ones again', async () => {
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: { share: makeShare() } });
    const { w } = mountDialog(true);
    await flushPromises();
    await w.get('[data-test="share-show-name"]').setValue(true);
    await w.get('.dialog-close').trigger('click');
    await w.get('[data-test="share-show-name"]').setValue(false);
    await flushPromises();

    expect(w.find(QUESTION).exists()).toBe(false);
    expect(w.emitted('close')).toBeUndefined();
  });

  const hung = () => new Promise<Response>(() => {});
  const OTHER_PLAN_ID = 'another-plan';

  it.each([
    ['is still loading', hung, PLAN_ID],
    ['failed to load', status(500), PLAN_ID],
    ['is for another plan', hung, OTHER_PLAN_ID],
  ])('forgets discarded choices, so closing does not ask again while a reopened dialog %s', async (_, reload, planId) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: { share: makeShare({ showName: true }) } });
    const { w } = mountDialog(true);
    await flushPromises();
    await w.get('[data-test="share-show-name"]').setValue(false);
    await w.get('.dialog-close').trigger('click');
    await answer(w, 'share-discard');
    await w.setProps({ open: false });

    mockApi({ [`GET /plans/${planId}/share`]: reload });
    await w.setProps({ open: true, planId });
    await flushPromises();
    await w.get('.dialog-close').trigger('click');

    expect(w.find(QUESTION).exists()).toBe(false);
    expect(w.emitted('close')).toHaveLength(2);
  });

  it('holds the link back after a save with no answer, even once the tick is put back, until a save succeeds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const puts: unknown[] = [];
    mockApi({
      [`GET /plans/${PLAN_ID}/share`]: { share: makeShare() },
      [`PUT /plans/${PLAN_ID}/share`]: (init: RequestInit | undefined) => {
        puts.push(sentBody(init));
        if (puts.length === 1) throw new TypeError('The answer was lost');
        return Response.json(makeShare());
      },
    });
    const { w } = mountDialog(true);
    await flushPromises();
    const copy = () => w.get('[data-test="copy-share-link"]').element as HTMLButtonElement;

    await w.get('[data-test="share-show-name"]').setValue(true);
    await w.get('[data-test="save-share-options"]').trigger('click');
    await flushPromises();
    await w.get('[data-test="share-show-name"]').setValue(false);

    expect(copy().disabled).toBe(true);
    await w.get('[data-test="save-share-options"]').trigger('click');
    await flushPromises();
    expect(puts).toEqual([{ showName: true }, { showName: false }]);
    expect(copy().disabled).toBe(false);
  });

  it('warns before the page is left only while the open dialog has unsaved choices', async () => {
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: { share: makeShare() } });
    const { w } = mountDialog(true);
    await flushPromises();
    const warns = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(warns()).toBe(false);

    await w.get('[data-test="share-show-name"]').setValue(true);
    expect(warns()).toBe(true);

    await w.get('.dialog-close').trigger('click');
    await answer(w, 'share-discard');
    await w.setProps({ open: false });
    expect(warns()).toBe(false);

    await w.setProps({ open: true });
    await flushPromises();
    await w.get('[data-test="share-show-name"]').setValue(true);
    w.unmount();
    wrapper = undefined;
    expect(warns()).toBe(false);
  });

  it.each([
    ['opening the dialog', { [`GET /plans/${PLAN_ID}/share`]: status(404) }, null],
    ['creating a link', { [`GET /plans/${PLAN_ID}/share`]: { share: null }, [`PUT /plans/${PLAN_ID}/share`]: status(404) }, 'create-share-link'],
    ['stopping a link', { [`GET /plans/${PLAN_ID}/share`]: { share: makeShare() }, [`DELETE /plans/${PLAN_ID}/share`]: status(404) }, 'stop-sharing'],
  ])('says the plan no longer exists, and offers no retry, when %s answers 404', async (_, routes, press) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockApi(routes);
    const { w } = mountDialog(true);
    useLocale().set('en');
    await flushPromises();
    if (press) await w.get(`[data-test="${press}"]`).trigger('click');
    await flushPromises();

    expect(w.get('[data-test="share-plan-gone"]').text()).toBe('This plan no longer exists.');
    expect(w.get('[data-test="share-plan-gone"]').attributes('role')).toBe('alert');
    expect(w.findAll('button').map((button) => button.classes().includes('dialog-close'))).toEqual([true]);
    expect(w.find('#share-plan-lead').exists()).toBe(false);
    expect(w.get('dialog').attributes('aria-describedby')).toBeUndefined();
  });

  it('shows the privacy warning before link creation when ticking showTranscriptChecks in draft state', async () => {
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: { share: null } });
    const { w } = mountDialog(true);
    useLocale().set('en');
    await flushPromises();

    await w.get('[data-test="share-show-transcript-checks"]').setValue(true);
    expect(w.get('[data-test="transcript-checks-warning"]').text()).toContain('passed, failed or are taking now');
  });

  it('copies the full URL via navigator.clipboard and falls back when clipboard write fails', async () => {
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: { share: makeShare() } });
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Denied'));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

    const { w } = mountDialog(true);
    useLocale().set('en');
    await flushPromises();

    const expectedUrl = `${window.location.origin}/shared/${SHARE_TOKEN}`;
    await w.get('[data-test="copy-share-link"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith(expectedUrl);
    expect(w.get('[data-test="copy-share-link"]').text()).toContain('Copied');

    const inputEl = w.get('[data-test="share-url"]').element as HTMLInputElement;
    const selectSpy = vi.spyOn(inputEl, 'select');
    const regions = statusRegions(w);
    await w.get('[data-test="copy-share-link"]').trigger('click');
    await flushPromises();
    expect(selectSpy).toHaveBeenCalled();
    expect(w.get('[data-test="copy-fallback-notice"]').text()).toContain('Ctrl+C');
    expect(regions).toContain(statusRegionOf(w.get('[data-test="copy-fallback-notice"]')));
  });

  it('revokes the live share link via DELETE /plans/:id/share', async () => {
    let deleted = false;
    mockApi({
      [`GET /plans/${PLAN_ID}/share`]: { share: makeShare({ showName: true, showTranscriptChecks: true }) },
      [`DELETE /plans/${PLAN_ID}/share`]: () => {
        deleted = true;
        return new Response(null, { status: 204 });
      },
    });

    const { w } = mountDialog(true);
    await flushPromises();
    expect(w.find('[data-test="active-share"]').exists()).toBe(true);

    await w.get('[data-test="stop-sharing"]').trigger('click');
    await flushPromises();

    expect(deleted).toBe(true);
    expect(w.find('[data-test="active-share"]').exists()).toBe(false);
    expect(w.find('[data-test="create-share-link"]').exists()).toBe(true);
    expect((w.get('[data-test="share-show-name"]').element as HTMLInputElement).checked).toBe(false);
    expect((w.get('[data-test="share-show-transcript-checks"]').element as HTMLInputElement).checked).toBe(false);
  });

  it('reverts a failed choice update and offers retry when loading fails, signing out on 401', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let attempts = 0;
    mockApi({
      [`GET /plans/${PLAN_ID}/share`]: () =>
        ++attempts === 1 ? new Response(null, { status: 503 }) : Response.json({ share: makeShare({ showName: false }) }),
      [`PUT /plans/${PLAN_ID}/share`]: status(503),
    });

    const { w } = mountDialog(true);
    await flushPromises();
    expect(w.find('[data-test="share-load-failed"]').exists()).toBe(true);

    expect(w.get('[data-test="share-load-failed"]').classes()).toContain('load-failed');
    await w.get('[data-test="share-load-failed"] button').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="active-share"]').exists()).toBe(true);

    await w.get('[data-test="share-show-name"]').setValue(true);
    await w.get('[data-test="save-share-options"]').trigger('click');
    await flushPromises();
    expect((w.get('[data-test="share-show-name"]').element as HTMLInputElement).checked).toBe(true);
    expect(w.find('[data-test="share-action-error"]').exists()).toBe(true);

    w.unmount();
    wrapper = undefined;

    mockApi({ [`GET /plans/${PLAN_ID}/share`]: status(401) });
    const ended = mountDialog(true);
    await flushPromises();
    expect(useAuth().signedIn).toBe(false);
    expect(ended.w.find('[data-test="share-load-failed"]').exists()).toBe(false);
  });

  it.each([
    ['/elsewhere', 'discard'],
    ['/plan?view=2', 'discard'],
    ['/elsewhere', 'put back'],
    ['/plan?view=2', 'put back'],
  ])('asks before Back or a link to %s drops unsaved choices, then leaves once they are: %s', async (to, dropping) => {
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: { share: makeShare() } });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/plan', component: { render: () => h(SharePlanDialog, { open: true, planId: PLAN_ID, planName: 'Kế hoạch chính' }) } },
        { path: '/elsewhere', component: { render: () => null } },
      ],
    });
    await router.push('/plan');
    wrapper = mount(RouterView, { global: { plugins: [signedInPinia(), router] }, attachTo: document.body });
    await flushPromises();

    await wrapper.get('[data-test="share-show-name"]').setValue(true);
    const kept = router.push(to);
    await flushPromises();
    await answer(wrapper, 'share-keep-editing');
    await kept;
    expect(router.currentRoute.value.fullPath).toBe('/plan');
    expect((wrapper.get('[data-test="share-show-name"]').element as HTMLInputElement).checked).toBe(true);

    if (dropping === 'discard') {
      const left = router.push(to);
      await flushPromises();
      await answer(wrapper, 'share-discard');
      await left;
    } else {
      await wrapper.get('[data-test="share-show-name"]').setValue(false);
      await router.push(to);
    }
    expect(router.currentRoute.value.fullPath).toBe(to);
  });
});
