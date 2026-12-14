import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type RegulationDocument, type RegulationSource, idFromLabel, parseLabel } from './regulation-document.js';
import { readJson, REGULATIONS_DIR, regulationIds } from './regulation-files.js';

describe.each(regulationIds())('regulation %s', (id) => {
  const source = readJson<RegulationSource>(join(REGULATIONS_DIR, 'sources', `${id}.source.json`));
  const document = readJson<RegulationDocument>(join(REGULATIONS_DIR, `${id}.json`));

  it('has unique ids, each the one its label names', () => {
    const ids = document.clauses.map((clause) => clause.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const clause of document.clauses) {
      const label = parseLabel(clause.label);
      expect(label, clause.label).not.toBeNull();
      expect(idFromLabel(id, label!)).toBe(clause.id);
      expect(label!.article).toBe(clause.article.number);
      expect(label!.khoan).toBe(clause.khoan);
      expect(label!.diem).toBe(clause.diem);
      expect(clause.level).toBe(clause.diem !== null ? 'diem' : clause.khoan !== null ? 'khoan' : 'article');
    }
  });

  it('has every Điều from 1 to the last, in order, each with a title and a chapter', () => {
    const articles = [...new Set(document.clauses.map((clause) => clause.article.number))];
    expect(articles).toEqual(articles.map((_, index) => index + 1));
    for (const clause of document.clauses) {
      expect(clause.article.title, clause.id).not.toBe('');
      expect(clause.chapter.title, clause.id).not.toBe('');
    }
  });

  it('gives each clause clean text and real pages', () => {
    for (const clause of document.clauses) {
      expect(clause.text, clause.id).toBe(clause.text.trim());
      expect(clause.text, clause.id).not.toMatch(/ {2}|\n\n/u);
      expect(clause.text, clause.id).not.toMatch(/[-]/u);
      expect(clause.pages.length, clause.id).toBeGreaterThan(0);
      expect(clause.pages, clause.id).toEqual([...clause.pages].sort((a, b) => a - b));
      for (const page of clause.pages) expect(page).toBeGreaterThanOrEqual(1);
      for (const page of clause.pages) expect(page).toBeLessThanOrEqual(source.pdf.pages);
    }
  });
});

describe('qd-1175-2021', () => {
  const document = JSON.parse(readFileSync(join(REGULATIONS_DIR, 'qd-1175-2021.json'), 'utf8')) as RegulationDocument;
  const clause = (id: string) => document.clauses.find((each) => each.id === `qd-1175-2021/${id}`);

  it('cites the credit caps where the glossary says they are', () => {
    expect(clause('d7/k2/b')).toMatchObject({ label: 'Điều 7, khoản 2, điểm b', pages: [6], chapter: { number: 'II' } });
    expect(clause('d7/k2/b')!.text).toContain('Đối với chương trình đại trà: tối đa là 25 tín chỉ.');
    expect(clause('d6/k4/b')!.text).toContain('03 học kỳ chính');
  });

  it('keeps the grade conversion table as one Markdown table across its page break', () => {
    expect(clause('d11/k1')!.pages).toEqual([9, 10]);
    expect(clause('d11/k1')!.text).toContain('| <3,0 | 0,0 | F |');
    expect(clause('d11/k1')!.text.match(/Thang điểm 10 \|/gu)).toHaveLength(1);
  });

  it('keeps both of the source’s repeated numbers apart', () => {
    expect(clause('d8/k3-2')).toMatchObject({ label: 'Điều 8, khoản 3 (thứ hai)', khoan: 3 });
    expect(clause('d10/k3/a-2')).toMatchObject({ label: 'Điều 10, khoản 3, điểm a (thứ hai)', diem: 'a' });
  });
});

describe('parseLabel', () => {
  it('parses every level and repeated numbers', () => {
    expect(parseLabel('Điều 7')).toEqual({ article: 7, khoan: null, khoanOccurrence: 1, diem: null, diemOccurrence: 1 });
    expect(parseLabel('Điều 10, khoản 3, điểm a (thứ hai)')).toEqual({ article: 10, khoan: 3, khoanOccurrence: 1, diem: 'a', diemOccurrence: 2 });
    expect(idFromLabel('x', parseLabel('Điều 8, khoản 3 (thứ hai), điểm đ')!)).toBe('x/d8/k3-2/dd');
  });
  it('numbers the third and fourth occurrence of a khoản or điểm, and reads khoản numbers of two digits', () => {
    expect(idFromLabel('x', parseLabel('Điều 8, khoản 3 (thứ ba)')!)).toBe('x/d8/k3-3');
    expect(idFromLabel('x', parseLabel('Điều 8, khoản 3, điểm a (thứ tư)')!)).toBe('x/d8/k3/a-4');
    expect(parseLabel('Điều 8, khoản 12')?.khoan).toBe(12);
  });
  it('gives a whole article an id with no khoản or điểm part', () => {
    expect(idFromLabel('x', parseLabel('Điều 7')!)).toBe('x/d7');
  });
  it('rejects anything else', () => {
    for (const label of ['Xem Điều 7', 'Điều 7 khoản 2', 'điều 7', 'Điều 7, điểm a', 'Điều 7, khoản 2, điểm B', 'Article 7']) {
      expect(parseLabel(label), label).toBeNull();
    }
  });
});
