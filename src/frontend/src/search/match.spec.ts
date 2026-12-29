import { describe, expect, it } from 'vitest';
import { bestFirst } from './match.js';

interface Item {
  code?: string;
  name: string;
}

const find = (query: string, items: Item[]) =>
  bestFirst(query, items, ({ code, name }) => ({ ...(code ? { code } : {}), names: [name] })).map((item) => item.code ?? item.name);

describe('bestFirst', () => {
  it.each(['giai tich', 'GIẢI TÍCH', 'giải tích'.normalize('NFD'), '  tich   giai '])('finds "Giải tích" for %j', (query) => {
    expect(find(query, [{ name: 'Giải tích' }, { name: 'Đại số' }])).toEqual(['Giải tích']);
  });

  it('reads đ as d in both directions', () => {
    expect(find('dai so', [{ name: 'Đại số' }])).toEqual(['Đại số']);
    expect(find('đai', [{ name: 'Dai' }])).toEqual(['Dai']);
  });

  it('puts a code that starts with the query first, then words that start with it, then the rest', () => {
    const items = [
      { code: 'ZZ1', name: 'Physics' },
      { code: 'ZZ2', name: 'Applied CS methods' },
      { code: 'CS101', name: 'Programming' },
    ];
    expect(find('cs', items)).toEqual(['CS101', 'ZZ2', 'ZZ1']);
  });

  it('keeps the given order between equal matches', () => {
    expect(find('zz', [{ code: 'ZZ9', name: 'b' }, { code: 'ZZ1', name: 'a' }])).toEqual(['ZZ9', 'ZZ1']);
  });

  it('finds a code typed with a space, or in lower case', () => {
    expect(find('cs 101', [{ code: 'CS101', name: 'Programming' }])).toEqual(['CS101']);
  });

  it('needs every word, and finds nothing for a blank query', () => {
    expect(find('giai so', [{ name: 'Giải tích' }])).toEqual([]);
    expect(find('  ', [{ name: 'Giải tích' }])).toEqual([]);
  });
});
