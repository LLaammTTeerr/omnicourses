// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SETTINGS_MESSAGES } from '../account/messages.js';
import { DELETION_GRACE_DAYS } from '../auth/api.js';
import { PRIVACY_MESSAGES } from './messages.js';

const serverHelper = readFileSync(new URL('../../../../deploy/server/omnicourse-root', import.meta.url), 'utf8');
const copiesKeptByTheServer = [...serverHelper.matchAll(/tail -n \+(\d+) \| xargs -r rm -f/g)].map(([, firstDeleted]) => Number(firstDeleted) - 1);
const numbersIn = (sentence: string): number[] => [...new Set(sentence.match(/\d+/g))].map(Number);
const BACKUPS_GO_LATER = { vi: 'Bản sao lưu bị xóa muộn hơn', en: 'Backup copies are deleted later' };

describe.each(['vi', 'en'] as const)('what the app says about deletion in %s', (lang) => {
  const { deleteHow, backups } = PRIVACY_MESSAGES[lang];
  const { deleteNote, deleteConsequences } = SETTINGS_MESSAGES[lang];

  it('states how many copies the server keeps: before each update, and of the nights', () => {
    expect(copiesKeptByTheServer).toHaveLength(2);
    expect(backups.map(numbersIn)).toEqual(copiesKeptByTheServer.map((kept) => [kept]));
  });

  it.each([
    ['the privacy notice', deleteHow],
    ['Settings', deleteNote],
    ['the delete dialog', deleteConsequences[0]!],
  ])('gives the same days and the same word on backups in %s', (_place, sentence) => {
    expect(numbersIn(sentence)).toEqual([DELETION_GRACE_DAYS]);
    expect(sentence).toContain(BACKUPS_GO_LATER[lang]);
  });
});
