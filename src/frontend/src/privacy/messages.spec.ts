// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_LOCKOUT } from '../../../backend/src/auth/rate-limits.js';
import { MINUTE_MS } from '../../../backend/src/config/time.js';
import { SETTINGS_MESSAGES } from '../account/messages.js';
import { ADVISOR_MESSAGES } from '../advisor/messages.js';
import { DELETION_GRACE_DAYS } from '../auth/api.js';
import { PRIVACY_MESSAGES } from './messages.js';

const serverHelper = readFileSync(new URL('../../../../deploy/server/omnicourse-root', import.meta.url), 'utf8');
const copiesKeptByTheServer = [...serverHelper.matchAll(/tail -n \+(\d+) \| xargs -r rm -f/g)].map(([, firstDeleted]) => Number(firstDeleted) - 1);
const minutesAFailedSignInIsKept = (ACCOUNT_LOCKOUT.windowMs + ACCOUNT_LOCKOUT.lockMs) / MINUTE_MS;

const numbersIn = (sentence: string): number[] => [...new Set(sentence.match(/\d+/g))].map(Number);
const BACKUPS_GO_LATER = { vi: 'Bản sao lưu bị xóa muộn hơn', en: 'Backup copies are deleted later' };

describe.each(['vi', 'en'] as const)('privacy notice in %s', (lang) => {
  const notice = PRIVACY_MESSAGES[lang];

  it('states how many copies the server keeps: before each update, and of the nights', () => {
    expect(copiesKeptByTheServer).toHaveLength(2);
    expect(notice.backups.map(numbersIn)).toEqual(copiesKeptByTheServer.map((kept) => [kept]));
  });

  it('states how long a failed sign-in is kept', () => {
    expect(numbersIn(notice.notExported)).toEqual([minutesAFailedSignInIsKept]);
  });

  it('names everything that the consent card of the advisor says is sent', () => {
    const sentences = notice.ai.join(' ').toLowerCase();
    expect(ADVISOR_MESSAGES[lang].sent.filter((item) => !sentences.includes(item.toLowerCase()))).toEqual([]);
  });

  it.each([
    ['the privacy notice', notice.deleteGrace],
    ['the delete dialog', SETTINGS_MESSAGES[lang].deleteConsequences[0]!],
  ])('gives the same days before deletion in %s', (_place, sentence) => {
    expect(numbersIn(sentence)).toEqual([DELETION_GRACE_DAYS]);
  });

  it('has the delete dialog say that backups go later, as the notice does', () => {
    expect(SETTINGS_MESSAGES[lang].deleteConsequences[0]).toContain(BACKUPS_GO_LATER[lang]);
  });
});

it('says as much in Vietnamese as in English', () => {
  const { vi, en } = PRIVACY_MESSAGES;
  expect([vi.stored, vi.backups, vi.ai].map((list) => list.length)).toEqual([en.stored, en.backups, en.ai].map((list) => list.length));
});
