import { describe, expect, it } from 'vitest';
import { pickText } from './pick-text.js';

describe('pickText (UC-10 A8)', () => {
  it('picks the screen language when the guide has it', () => {
    expect(pickText({ vi: 'vi text', en: 'en text' }, 'en')).toEqual({ text: 'en text', lang: 'en', fallback: false });
  });

  it('falls back to the one language the guide has', () => {
    expect(pickText({ vi: 'vi text' }, 'en')).toEqual({ text: 'vi text', lang: 'vi', fallback: true });
    expect(pickText({ en: 'en text' }, 'vi')).toEqual({ text: 'en text', lang: 'en', fallback: true });
  });

  it('gives nothing for a guide with no text', () => {
    expect(pickText({}, 'vi')).toBeNull();
  });
});

describe('portal labels', () => {
  it('shows the gloss of a long school name, and the site without its page', async () => {
    const { portalLabel, portalSiteLabel } = await import('./present.js');
    const name = 'Portal Chương trình đề án: Kết Quả Học Phần (special programs portal: course results)';
    expect(portalLabel(name)).toBe('Special programs portal: course results');
    expect(portalSiteLabel(name)).toBe('Special programs portal');
    expect(portalLabel('Moodle CTDA')).toBe('Moodle CTDA');
  });
});

describe('a guide nobody has checked', () => {
  it('is told apart from a guide checked on a real date', async () => {
    const { neverChecked } = await import('./present.js');
    expect(neverChecked('1970-01-01')).toBe(true);
    expect(neverChecked('2026-11-02')).toBe(false);
  });
});
