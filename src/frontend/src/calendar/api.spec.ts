import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../api.js';
import { contractEnum } from '../testing/contract.js';
import { signedInPinia } from '../testing/signed-in.js';
import { CALENDAR_EVENT_KINDS, fetchAcademicCalendar } from './api.js';
import { restoreMocksAfterCheckingCalls } from '../testing/fetch.js';

describe('academic calendar values against the contract (ADR 0017)', () => {
  it('has the kinds and terms of the contract', () => {
    expect([...CALENDAR_EVENT_KINDS].sort()).toEqual(contractEnum('AcademicCalendarEventDto', 'kind'));
    expect(contractEnum('AcademicCalendarEventDto', 'term').filter((t) => t !== null)).toEqual([1, 2, 3]);
  });
});

describe('fetchAcademicCalendar', () => {
  beforeEach(() => signedInPinia());
  afterEach(() => restoreMocksAfterCheckingCalls());

  it('asks for the school dates with the token of the signed-in student', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ program: null, events: [] }));
    await expect(fetchAcademicCalendar()).resolves.toEqual({ program: null, events: [] });
    expect(fetch).toHaveBeenCalledWith(`${API_URL}/academic-calendar`, expect.objectContaining({ method: 'GET', headers: { Authorization: 'Bearer zz-token' } }));
  });
});
