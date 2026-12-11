import type { EntityManager } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { assertAccountExists, assertActiveRecipient, catalogHas, cohortIn, courseCodeOr400, groupIn, noCatalogCode, noCatalogCourse, parseCourseCode, programIn } from './admin-lookups.js';
import { repoOf } from './testing/fake-admin-write.js';

const em = (value: unknown) => value as EntityManager;

describe('course code parsing', () => {
  it.each([
    ['zz101', 'ZZ101'],
    ['  ZZ101  ', 'ZZ101'],
    ['AB', 'AB'],
    ['A'.repeat(20), 'A'.repeat(20)],
  ])('reads %j as %s', (input, code) => {
    expect(parseCourseCode(input)).toEqual({ code, error: null });
    expect(courseCodeOr400(input)).toBe(code);
  });

  it.each(['', 'A', 'A'.repeat(21), 'ZZ 101', 'ZZ-101', 'ZZ_101'])('refuses %j and names the input', (input) => {
    expect(parseCourseCode(input)).toEqual({ code: null, error: expect.stringContaining(`"${input}"`) });
    expect(() => courseCodeOr400(input)).toThrow(expect.objectContaining({ status: 400 }));
  });

  it('names the field and path of a refused code', () => {
    const failure = (() => {
      try {
        courseCodeOr400('x', 'code', 'rows.0.code');
      } catch (error) {
        return error as { getResponse(): unknown };
      }
      return undefined;
    })();
    const body = JSON.stringify(failure!.getResponse());
    expect(body).toContain('rows.0.code');
    expect(body).toContain('code: ');
  });

  it('words the missing-code messages', () => {
    expect(noCatalogCode('ZZ101')).toBe('No catalog course has the code ZZ101');
    expect(noCatalogCourse('ZZ101')).toBe('No catalog course has the code ZZ101; a catalog maintainer adds it first');
  });
});

describe('catalogHas', () => {
  it('is true when the catalog has a row for the code, false when it has none', async () => {
    expect(await catalogHas(em({ query: vi.fn().mockResolvedValue([{ '?column?': 1 }]) }), 'ZZ101')).toBe(true);
    expect(await catalogHas(em({ query: vi.fn().mockResolvedValue([]) }), 'ZZ101')).toBe(false);
  });
});

describe('programIn, cohortIn and groupIn', () => {
  it('returns the program, the cohort of that program and the group of that cohort when they exist', async () => {
    const found = { id: 'x' };
    const manager = repoOf({ findOneBy: vi.fn().mockResolvedValue(found) });
    await expect(programIn(em(manager), 'p')).resolves.toBe(found);
    await expect(cohortIn(em(manager), 'p', 'c')).resolves.toBe(found);
    await expect(groupIn(em(manager), 'p', 'c', 'g')).resolves.toBe(found);
  });

  it('answers 404 for a program, a cohort or a group that is missing', async () => {
    const manager = em(repoOf({ findOneBy: vi.fn().mockResolvedValue(null) }));
    await expect(programIn(manager, 'p')).rejects.toMatchObject({ status: 404 });
    await expect(cohortIn(manager, 'p', 'c')).rejects.toMatchObject({ status: 404 });
    await expect(groupIn(manager, 'p', 'c', 'g')).rejects.toMatchObject({ status: 404 });
  });

  it('looks for a group only after the cohort is found, and only inside that cohort', async () => {
    const findOneBy = vi.fn().mockResolvedValueOnce({ id: 'c' }).mockResolvedValueOnce({ id: 'g' });
    await groupIn(em(repoOf({ findOneBy })), 'p', 'c', 'g');
    expect(findOneBy).toHaveBeenNthCalledWith(1, { id: 'c', programId: 'p' });
    expect(findOneBy).toHaveBeenNthCalledWith(2, { id: 'g', curriculumId: 'c' });
  });

  it('answers 404 for a group when the cohort is missing, without looking for the group', async () => {
    const findOneBy = vi.fn().mockResolvedValue(null);
    await expect(groupIn(em(repoOf({ findOneBy })), 'p', 'c', 'g')).rejects.toMatchObject({ status: 404 });
    expect(findOneBy).toHaveBeenCalledTimes(1);
  });
});

describe('account checks', () => {
  it('accepts an account that exists and answers 404 for one that does not', async () => {
    await expect(assertAccountExists(em({ query: vi.fn().mockResolvedValue([{}]) }), 'u')).resolves.toBeUndefined();
    await expect(assertAccountExists(em({ query: vi.fn().mockResolvedValue([]) }), 'u')).rejects.toMatchObject({ status: 404 });
  });

  it('accepts an active recipient, answers 404 for a missing one and 409 for one waiting for deletion', async () => {
    const stateOf = (rows: unknown[]) => em({ query: vi.fn().mockResolvedValue(rows) });
    await expect(assertActiveRecipient(stateOf([{ deletionRequestedAt: null }]), 'u')).resolves.toBeUndefined();
    await expect(assertActiveRecipient(stateOf([]), 'u')).rejects.toMatchObject({ status: 404 });
    await expect(assertActiveRecipient(stateOf([{ deletionRequestedAt: new Date() }]), 'u')).rejects.toMatchObject({ status: 409 });
  });
});
