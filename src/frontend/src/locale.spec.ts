import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { formatDate, formatDateTime, useLocale } from './locale.js';
import { TIME_ZONE_FAR_FROM_VIETNAM } from './testing/time-zone.js';

describe('locale store', () => {
  beforeEach(() => {
    document.documentElement.lang = '';
    setActivePinia(createPinia());
  });

  it('starts in Vietnamese and sets <html lang>', () => {
    expect(useLocale().lang).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');
  });

  it('switches language, updates <html lang> and remembers the choice after a reload', async () => {
    useLocale().set('en');
    await nextTick();
    expect(document.documentElement.lang).toBe('en');
    setActivePinia(createPinia());
    expect(useLocale().lang).toBe('en');
  });

  it('reads the choice students saved before this version', () => {
    localStorage.setItem('omnicourse.lang', 'en');
    expect(useLocale().lang).toBe('en');
  });

  it.each(['fr', 'toString'])('ignores the stored value %j, which is not a language', (value) => {
    localStorage.setItem('omnicourse.lang', value);
    expect(useLocale().lang).toBe('vi');
  });

  it('still switches when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const locale = useLocale();
    expect(locale.lang).toBe('vi');
    locale.set('en');
    expect(locale.lang).toBe('en');
  });
});

describe('formatDate', () => {
  it('writes a date the way each language does', () => {
    expect(formatDate('2026-11-13', 'vi')).toBe('13/11/2026');
    expect(formatDate('2026-11-13', 'en')).toBe('13 Nov 2026');
  });

  it('keeps the calendar date in a time zone behind UTC', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    try {
      expect(new Date('2026-01-01T00:00:00Z').getDate()).toBe(31);
      expect(formatDate('2026-01-01', 'en')).toBe('1 Jan 2026');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('September in English', () => {
  it('is written Sep, as the calendar writes it, not Sept', () => {
    expect(formatDate('2026-09-14', 'en')).toBe('14 Sep 2026');
    expect(formatDateTime('2026-09-14T05:00:00.000Z', 'en')).toBe('13 Sep 2026, 19:00');
  });
});

describe('formatDateTime', () => {
  it('writes an instant the way each language does, in the browser time zone', () => {
    vi.stubEnv('TZ', 'Asia/Ho_Chi_Minh');
    try {
      expect(formatDateTime('2026-12-09T08:05:00.000Z', 'vi')).toBe('15:05 09/12/2026');
      expect(formatDateTime('2026-12-09T08:05:00.000Z', 'en')).toBe('9 Dec 2026, 15:05');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('reads an instant on the clock of the machine, which for these tests is far from Vietnam', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(TIME_ZONE_FAR_FROM_VIETNAM);
    expect(formatDateTime('2026-11-20T02:00:00.000Z', 'vi')).toBe('16:00 19/11/2026');
  });
});
