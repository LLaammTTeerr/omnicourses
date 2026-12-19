import { describe, expect, it } from 'vitest';
import { contentWords, fold, foldKeepingLength, termsOf, tokens, words } from './text.js';

describe('tokens', () => {
  it('drops a word with a letter that folds to no Latin letter, wherever the letter sits', () => {
    expect(words('жa aж 日本 credits')).toEqual(['credits']);
  });

  it('keeps every digit of a decimal number', () => {
    expect(words('5,25 7.125')).toEqual(['5,25', '7.125']);
  });
});

describe('contentWords', () => {
  it('drops the English function words of every kind, and keeps the word that carries the question', () => {
    expect(contentWords('what is the maximum for my class')).toEqual(['maximum', 'class']);
    expect(contentWords('please explain if so and also the cap')).toEqual(['cap']);
    expect(contentWords('tell me about the thing from the office')).toEqual(['office']);
  });
});

describe('foldKeepingLength', () => {
  it('keeps a character whose folded form has another length, so offsets still line up', () => {
    expect(foldKeepingLength('x́Y')).toBe('x́y');
  });
});

describe('homoglyph folding', () => {
  it.each([
    ['аеорсухіјѕԁһӏɡ', 'aeopcyxijsdhlg'],
    ['АВЕКМНОРСТХІЈЅ', 'abekmhopctxijs'],
    ['αορνικτυχΑΒΕΙΚΜ', 'aopviktuxabeikm'],
    ['ΝΟΡΤΧΥΖ', 'noptxyz'],
    ['ɑɐɒɛɔıɩɪʋʏѵԛԝ', 'aaaeoiiivyvqw'],
    ['ᴀʙᴄᴅᴇꜰɢʜᴊᴋʟᴍɴᴏᴘ', 'abcdefghjklmnop'],
    ['ʀꜱᴛᴜᴠᴡᴢ', 'rstuvwz'],
    ['օսհոցզՕՍ', 'ouhngqos'],
  ])('reads %s as the Latin letters %s', (lookalikes, latin) => {
    expect(fold(lookalikes)).toBe(latin);
  });
});

describe('termsOf', () => {
  it('indexes an accented word both folded and as written, and queries it as written', () => {
    expect(termsOf(tokens('học'), 'index')).toEqual([
      { term: 'hoc', pair: false, weak: false },
      { term: '~học', pair: false, weak: false },
    ]);
    expect(termsOf(tokens('học'), 'query')).toEqual([{ term: '~học', pair: false, weak: false }]);
  });

  it('indexes and queries a word written without marks only folded', () => {
    expect(termsOf(tokens('hoc'), 'index')).toEqual([{ term: 'hoc', pair: false, weak: false }]);
    expect(termsOf(tokens('hoc'), 'query')).toEqual([{ term: 'hoc', pair: false, weak: false }]);
  });
});
