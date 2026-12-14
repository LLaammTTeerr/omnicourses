import type { Repository } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { AdvisorConsent } from './advisor-consent.entity.js';
import { AdvisorConsentService } from './advisor-consent.service.js';

const USER_ID = '00000000-0000-4000-8000-0000000000aa';
const CONSENTED_AT = new Date('2026-12-01T03:04:05.000Z');

function setup(saved: Partial<AdvisorConsent> | null = { consentedAt: CONSENTED_AT }) {
  const insert = { values: vi.fn().mockReturnThis(), orIgnore: vi.fn().mockReturnThis(), execute: vi.fn().mockResolvedValue(undefined) };
  const repo = {
    findOneBy: vi.fn().mockResolvedValue(saved),
    existsBy: vi.fn().mockResolvedValue(saved !== null),
    createQueryBuilder: vi.fn(() => ({ insert: () => insert })),
    delete: vi.fn().mockResolvedValue({ affected: 1 }),
  };
  return { repo, insert, service: new AdvisorConsentService(repo as unknown as Repository<AdvisorConsent>) };
}

describe('AdvisorConsentService', () => {
  it('reports the time of consent when the student consented', async () => {
    const { repo, service } = setup();
    await expect(service.statusFor(USER_ID)).resolves.toEqual({ consented: true, consentedAt: '2026-12-01T03:04:05.000Z' });
    expect(repo.findOneBy).toHaveBeenCalledWith({ userId: USER_ID });
  });

  it('reports no consent and no time when the student never consented', async () => {
    await expect(setup(null).service.statusFor(USER_ID)).resolves.toEqual({ consented: false, consentedAt: null });
  });

  it('says whether the student has consented without reading the row', async () => {
    expect(await setup().service.hasConsented(USER_ID)).toBe(true);
    expect(await setup(null).service.hasConsented(USER_ID)).toBe(false);
  });

  it('looks for the consent of the student asked about, not of any student', async () => {
    const { repo, service } = setup();
    await service.hasConsented(USER_ID);
    expect(repo.existsBy).toHaveBeenCalledExactlyOnceWith({ userId: USER_ID });
  });

  it('records consent once, keeping the first time, and returns the new status', async () => {
    const { insert, service } = setup();
    await expect(service.grant(USER_ID)).resolves.toMatchObject({ consented: true });
    expect(insert.values).toHaveBeenCalledWith({ userId: USER_ID });
    expect(insert.orIgnore).toHaveBeenCalledTimes(1);
    expect(insert.execute).toHaveBeenCalledTimes(1);
  });

  it('withdraws consent by deleting the row, then returns the new status', async () => {
    const { repo, service } = setup(null);
    await expect(service.withdraw(USER_ID)).resolves.toEqual({ consented: false, consentedAt: null });
    expect(repo.delete).toHaveBeenCalledWith({ userId: USER_ID });
  });

  it('does not report consent granted when the write fails', async () => {
    const { insert, repo, service } = setup();
    insert.execute.mockRejectedValueOnce(new Error('db down'));
    await expect(service.grant(USER_ID)).rejects.toThrow('db down');
    expect(repo.findOneBy).not.toHaveBeenCalled();
  });
});
