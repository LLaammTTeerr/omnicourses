import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../api.js';
import { PLACEMENT_KINDS, PLAN_ISSUE_CODES, PLAN_ISSUE_KINDS, TERM_KINDS } from '../plans/api.js';
import { PLAN_ID } from '../plans/testing/fixtures.js';
import { contractEnum, contractNullable, contractShape, type Shape } from '../testing/contract.js';
import { signedInPinia } from '../testing/signed-in.js';
import {
  fetchPlanShare,
  fetchSharedPlan,
  sharedPlanUrl,
  stopPlanShare,
  updatePlanShare,
} from './api.js';
import { restoreMocksAfterCheckingCalls } from '../testing/fetch.js';

describe('sharing types against the contract (F9, ADR 0010)', () => {
  it.each([
    ['NotSharedDto', { statusCode: 'required', code: 'required', message: 'required' } satisfies Shape<{ statusCode: number; code: string; message: string }>],
  ])('has the fields of %s', (schema, shape) => {
    expect(contractShape(schema)).toEqual(shape);
    expect(contractNullable(schema)).toEqual([]);
  });

  it('matches the enums of the sharing contract', () => {
    expect([...PLACEMENT_KINDS].sort()).toEqual(contractEnum('SharedPlacementDto', 'kind'));
    expect([...TERM_KINDS, null].sort()).toEqual(contractEnum('SharedPlanTermDto', 'kind'));
    expect([...PLAN_ISSUE_CODES].sort()).toEqual(contractEnum('SharedPlanIssueDto', 'code'));
    expect([...PLAN_ISSUE_CODES].sort()).toEqual(contractEnum('SharedPlanDto', 'issueCodesNotShown'));
    expect([...PLAN_ISSUE_KINDS].sort()).toEqual(contractEnum('SharedPlanIssueDto', 'kind'));
    expect(contractEnum('SharedGroupCoverageDto', 'kind')).toEqual(['compulsory', 'elective']);
    expect(contractEnum('SharedPlanCoverageDto', 'graduation')).toEqual(['done', 'not_yet']);
  });
});

describe('sharing requests', () => {
  beforeEach(() => signedInPinia());
  afterEach(() => restoreMocksAfterCheckingCalls());

  it('sends owner share calls with the bearer token and body', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (_url, init) => (init?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ share: null })));

    await fetchPlanShare(PLAN_ID);
    await updatePlanShare(PLAN_ID);
    await updatePlanShare(PLAN_ID, { showName: true, showTranscriptChecks: false });
    await expect(stopPlanShare(PLAN_ID)).resolves.toBeUndefined();

    const calls = fetch.mock.calls.map(([url, init]) => [
      init?.method,
      String(url).slice(API_URL.length),
      init?.body === undefined ? undefined : JSON.parse(String(init.body)),
    ]);
    expect(calls).toEqual([
      ['GET', `/plans/${PLAN_ID}/share`, undefined],
      ['PUT', `/plans/${PLAN_ID}/share`, {}],
      ['PUT', `/plans/${PLAN_ID}/share`, { showName: true, showTranscriptChecks: false }],
      ['DELETE', `/plans/${PLAN_ID}/share`, undefined],
    ]);
    for (const [, init] of fetch.mock.calls) {
      expect(init).toMatchObject({ headers: { Authorization: 'Bearer zz-token' } });
    }
  });

  it('reads a shared plan publicly without requiring a session, returning null on 404 and rethrowing server errors', async () => {
    setActivePinia(createPinia());
    const token = 'q3T0c6mJm0mB1bqT8mWl2k0E1e8b6Zb1K3w1r5yX9aA';
    const payload = { name: 'Main plan' };
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(payload))
      .mockResolvedValueOnce(Response.json({ statusCode: 404, code: 'not_found', message: 'This plan is not shared' }, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));

    await expect(fetchSharedPlan(token)).resolves.toEqual(payload);
    await expect(fetchSharedPlan('dead-token')).resolves.toBeNull();
    await expect(fetchSharedPlan(token)).rejects.toMatchObject({ status: 503 });

    expect(String(fetch.mock.calls[0]![0])).toBe(`${API_URL}/shared-plans/${token}`);
    expect((fetch.mock.calls[0]![1]?.headers as Record<string, string> | undefined)?.Authorization).toBeUndefined();
  });

  it('escapes path segments and builds full shared URLs', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ share: null }));
    await fetchPlanShare('a/b');
    await fetchSharedPlan('x/y');
    expect(String(fetch.mock.calls[0]![0])).toBe(`${API_URL}/plans/a%2Fb/share`);
    expect(String(fetch.mock.calls[1]![0])).toBe(`${API_URL}/shared-plans/x%2Fy`);
    expect(sharedPlanUrl('tok_123', 'https://omnicourse.example')).toBe('https://omnicourse.example/shared/tok_123');
  });
});
