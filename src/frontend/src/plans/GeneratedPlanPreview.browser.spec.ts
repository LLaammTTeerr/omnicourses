import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { RouterView } from 'vue-router';
import { type Lang, useLocale } from '../locale.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import '../styles.css';
import { degreeAudit } from '../audit/testing/fixtures.js';
import { textContrast } from '../testing/contrast.js';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { goalTerms, termKey, termName } from '../terms.js';
import type { GeneratedPlan } from './api.js';
import { nextTerm } from './board.js';
import { GENERATOR_MESSAGES } from './generator-messages.js';
import { PLANNER_MESSAGES } from './messages.js';
import { CORE_GROUP, course, CURRICULUM, issue, report } from './testing/fixtures.js';

const PHONE = 360;
const DESKTOP = 1280;
const HEIGHT = 800;
const TEXT_CONTRAST_MIN = 4.5;
const CAPS = { min: 14, max: 24 };
const FIRST = goalTerms()[0]!;
const EMPTY = nextTerm(FIRST);
const LAST = nextTerm(EMPTY);
const compulsory = (code: string) => ({ ...course(code), reason: { code: 'compulsory', courseCode: null, term: null, requirementGroupId: CORE_GROUP } as const });
const { planId: _planId, ...check } = report({
  terms: [
    { term: FIRST, kind: 'main', credits: 4, caps: CAPS },
    { term: EMPTY, kind: 'main', credits: 0, caps: CAPS },
    { term: LAST, kind: 'main', credits: 4, caps: CAPS },
  ],
  issues: [issue({ code: 'load_below_minimum', kind: 'flag', term: EMPTY, credits: 0, limit: CAPS.min })],
});
const GENERATED: GeneratedPlan = {
  programCode: 'APCS',
  cohortYear: 2024,
  terms: [{ term: FIRST, placements: [compulsory('ZZ101')] }, { term: LAST, placements: [compulsory('ZZ102')] }],
  emptyTerms: [EMPTY],
  check,
  leftOut: [],
  estimatedGraduationTerm: LAST,
  goalNotMet: [],
};

let wrapper: VueWrapper | undefined;

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  localStorage.clear();
  vi.restoreAllMocks();
});

async function preview(lang: Lang): Promise<VueWrapper> {
  mockApi({
    'GET /users/me/onboarding': onboarding({ targetGraduationTerm: null }),
    'GET /users/me/audit': degreeAudit({ terms: [] }),
    'POST /plans/generate': GENERATED,
    'GET /programs/APCS/curricula/2024': CURRICULUM,
  });
  const { pinia, router } = await setup('/plans/generate', { onboarded: null });
  useLocale().set(lang);
  wrapper = mount(RouterView, { global: { plugins: [pinia, router] }, attachTo: document.body });
  await expect.poll(() => wrapper!.find('form.generator-form').exists()).toBe(true);
  await wrapper.get('form.generator-form').trigger('submit');
  await expect.poll(() => wrapper!.find(`[data-test="generated-term-${termKey(EMPTY)}"]`).exists()).toBe(true);
  return wrapper;
}

describe.each(['vi', 'en'] as const)('a generated plan with an empty main term, in %s (#739)', (lang) => {
  it.each([PHONE, DESKTOP])('shows the empty term and its notice readable and unclipped %ipx wide', async (width) => {
    await page.viewport(width, HEIGHT);
    const w = await preview(lang);
    const card = w.get(`[data-test="generated-term-${termKey(EMPTY)}"]`).element as HTMLElement;
    const notices = [w.get('[data-test="empty-term"]').element, w.get('[data-test="empty-terms"]').element] as HTMLElement[];
    expect(notices.map((notice) => notice.textContent)).toEqual([PLANNER_MESSAGES[lang].emptyTerm, GENERATOR_MESSAGES[lang].emptyTerms([termName(EMPTY, lang)])]);
    expect(card.getBoundingClientRect().width).toBeGreaterThan(0);
    for (const notice of notices) {
      expect(notice.scrollWidth).toBeLessThanOrEqual(notice.clientWidth);
      expect(textContrast(notice)).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });
});
