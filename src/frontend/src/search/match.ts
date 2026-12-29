import { fold } from '../curriculum/present.js';

export interface Searchable {
  code?: string;
  names: readonly (string | null | undefined)[];
}

const CODE_PREFIX = 0;
const WORD_STARTS = 1;
const ANYWHERE = 2;

const wordsOf = (query: string): string[] => fold(query).split(/\s+/).filter(Boolean);
const separatedWords = (text: string): string => ` ${text.replace(/[^\p{L}\p{N}]+/gu, ' ')}`;

function rankOf(words: readonly string[], { code, names }: Searchable): number | null {
  if (code && fold(code).startsWith(words.join(''))) return CODE_PREFIX;
  const text = fold([code, ...names].filter(Boolean).join(' '));
  const starts = separatedWords(text);
  if (words.every((word) => starts.includes(` ${word}`))) return WORD_STARTS;
  return words.every((word) => text.includes(word)) ? ANYWHERE : null;
}

export function bestFirst<T>(query: string, items: readonly T[], searchable: (item: T) => Searchable): T[] {
  const words = wordsOf(query);
  if (words.length === 0) return [];
  return items
    .flatMap((item) => {
      const rank = rankOf(words, searchable(item));
      return rank === null ? [] : [{ item, rank }];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
}
