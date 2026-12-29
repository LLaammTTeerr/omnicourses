import { describe, expect, it } from 'vitest';
import { accepts, writeFileSize } from './file-choice.js';

const file = (name: string, type = '') => ({ name, type });

describe('accepts', () => {
  it.each([
    ['.csv,text/csv', file('Courses.CSV'), true],
    ['.csv,text/csv', file('courses', 'text/csv'), true],
    ['.csv, text/csv', file('courses.pdf', 'application/pdf'), false],
    ['image/*', file('a.png', 'image/png'), true],
    ['image/*', file('a.txt', 'text/plain'), false],
    [undefined, file('anything'), true],
  ])('%s: %o is %s', (accept, chosen, expected) => {
    expect(accepts(accept, chosen)).toBe(expected);
  });
});

it('writes a file size in the number style of the reader', () => {
  expect(writeFileSize(1536, 'vi')).toBe('1,5 KB');
  expect(writeFileSize(1536, 'en')).toBe('1.5 KB');
  expect(writeFileSize(2_621_440, 'en')).toBe('2.5 MB');
  expect(writeFileSize(20, 'en')).toBe('0 KB');
});
