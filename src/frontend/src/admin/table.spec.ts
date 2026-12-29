import { afterEach, describe, expect, it } from 'vitest';
import { isRowClick, keepSelectionInCell, searchable, useSortedTable } from './table.js';

interface Row {
  code: string;
  credits: number | null;
}
const ROWS: Row[] = [{ code: 'ZZ10', credits: 4 }, { code: 'ZZ2', credits: null }, { code: 'ZZ1', credits: 10 }];
const table = () => useSortedTable({ rows: () => ROWS, sortValues: { code: (row: Row) => row.code, credits: (row: Row) => row.credits }, searchText: (row) => row.code });

describe('useSortedTable: search and sort of an administration table', () => {
  it('sorts numbers as numbers, codes by their number, and leaves what is missing last both ways', () => {
    const { sortBy, shown } = table();
    const codes = () => shown.value.map((row) => row.code);
    sortBy('code');
    expect(codes()).toEqual(['ZZ1', 'ZZ2', 'ZZ10']);
    sortBy('credits');
    expect(codes()).toEqual(['ZZ10', 'ZZ1', 'ZZ2']);
    sortBy('credits');
    expect(codes()).toEqual(['ZZ1', 'ZZ10', 'ZZ2']);
  });

  it('leaves the rows it was given in their own order', () => {
    const { sortBy, shown } = table();
    sortBy('code');
    expect(shown.value).toHaveLength(3);
    expect(ROWS.map((row) => row.code)).toEqual(['ZZ10', 'ZZ2', 'ZZ1']);
  });

  it('compares text without accents or case', () => {
    expect(searchable('  Đại Số ')).toBe('dai so');
  });
});

describe('a pointer in an administration table', () => {
  afterEach(() => document.body.replaceChildren());

  it('holds the selection to the cell it began in until the pointer is released', () => {
    document.body.innerHTML = '<table><tbody><tr><td data-own-selection><span>a</span></td><td>b</td></tr></tbody></table>';
    const element = document.querySelector('table')!;
    element.addEventListener('pointerdown', (event) => keepSelectionInCell(event as PointerEvent));
    const [own, plain] = element.querySelectorAll('td');
    plain!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(element.className).toBe('');
    own!.firstElementChild!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect([element.className, own!.className]).toEqual(['selecting-one-cell', 'selected-cell']);
    window.dispatchEvent(new Event('pointerup'));
    expect([element.className, own!.className]).toEqual(['', '']);
  });

  it('opens a row from its text, not from a control inside it', () => {
    document.body.innerHTML = '<p>a</p><button><i>b</i></button>';
    const click = (target: Element) => {
      let result = false;
      target.addEventListener('click', (event) => (result = isRowClick(event as MouseEvent)), { once: true });
      target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return result;
    };
    expect(click(document.querySelector('p')!)).toBe(true);
    expect(click(document.querySelector('i')!)).toBe(false);
  });
});
