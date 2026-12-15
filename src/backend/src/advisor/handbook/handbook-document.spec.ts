import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { HandbookDocument } from './handbook-document.js';
import { HANDBOOK_DIR, handbookIds, readHandbookSource } from './handbook-files.js';
import { redactionRule } from './handbook-redaction.js';

const MAX_PASSAGE = 1500;
const STUDENT_AFFAIRS_PAGE = 'https://hcmus.edu.vn/phong-cong-tac-sinh-vien/';

describe.each(handbookIds())('handbook %s', (id) => {
  const source = readHandbookSource(id);
  const committedJson = readFileSync(join(HANDBOOK_DIR, `${id}.json`), 'utf8');
  const document = JSON.parse(committedJson) as HandbookDocument;
  const firstPrinted = 1;
  const lastPrinted = source.pdf.pages - source.printedPageOffset;

  it('carries the source file it was extracted with', () => {
    const { passages: _p, redactions: _r, ...rest } = document;
    expect(rest).toEqual(source);
  });

  it('has unique ids under its sections, each with a label, pages and text', () => {
    const ids = document.passages.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const sections = new Map(source.sections.map((s) => [s.id, s]));
    for (const p of document.passages) {
      const section = sections.get(p.section.id);
      expect(section, p.id).toBeDefined();
      expect(p.id.startsWith(`${id}/${p.section.id}/`), p.id).toBe(true);
      expect(p.id).toMatch(/^[a-z0-9-]+(?:\/[a-z0-9-]+){2,4}$/);
      expect(p.label.startsWith(section!.title), p.id).toBe(true);
      expect(p.text.trim().length, p.id).toBeGreaterThan(0);
      expect(p.text.length, p.id).toBeLessThanOrEqual(MAX_PASSAGE * 2);
      expect(p.pages.length, p.id).toBeGreaterThan(0);
      for (const page of p.pages) expect(page, p.id).toBeGreaterThanOrEqual(firstPrinted);
      for (const page of p.pages) expect(page, p.id).toBeLessThanOrEqual(lastPrinted);
      if (section!.kind === 'regulation' && p.article) expect(p.label, p.id).toContain(`Điều ${p.article.number}`);
    }
  });

  it('cites only pages inside its section and outside the excluded ranges', () => {
    const printed = (pdf: number) => pdf - source.printedPageOffset;
    for (const p of document.passages) {
      const section = source.sections.find((s) => s.id === p.section.id)!;
      for (const page of p.pages) {
        expect(page, p.id).toBeGreaterThanOrEqual(printed(section.pdfPages[0]));
        expect(page, p.id).toBeLessThanOrEqual(printed(section.pdfPages[1]));
      }
    }
    for (const e of source.excluded) {
      for (const s of source.sections) {
        const overlaps = s.pdfPages[0] <= e.pdfPages[1] && e.pdfPages[0] <= s.pdfPages[1];
        const sharesEdge = s.pdfPages[1] === e.pdfPages[0] && s.endsBefore !== undefined;
        expect(overlaps && !sharesEdge, `${s.id} overlaps excluded ${e.pdfPages.join('–')}`).toBe(false);
      }
    }
  });

  it('publishes no e-mail address, phone number, academic title or personal name', () => {
    const leaks: string[] = [];
    for (const p of document.passages) {
      for (const line of [p.label, ...p.text.split('\n')]) {
        const rule = redactionRule(line);
        if (rule) leaks.push(`${p.id}: ${rule}`);
      }
    }
    expect(leaks).toEqual([]);
  });

  it('keeps public web addresses on the school domain or its official pages only', () => {
    const urls = document.passages.flatMap((p) => p.text.match(/\b(?:https?:\/\/|www\.)\S+/gu) ?? []);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(url).toMatch(/hcmus|facebook\.com|fb\.me|zalo\.me|youtube\.com/);
  });

  it('gives every student affairs link the address that opens', () => {
    const urls = document.passages.flatMap((p) => p.text.match(/https:\/\/hcmus\.edu\.vn\/phong-cong-tac\S+/gu) ?? []);
    for (const url of urls) expect(url).toBe(STUDENT_AFFAIRS_PAGE);
  });
});
