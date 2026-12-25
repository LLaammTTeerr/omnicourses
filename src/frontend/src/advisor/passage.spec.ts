import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import regulation from '../../../backend/src/advisor/regulations/qd-1175-2021.json';
import { formulaMarkup, passageBlocks, spokenPassage } from './passage.js';
import QuotedPassage from './QuotedPassage.vue';

const clause = (id: string): string => regulation.clauses.find((c) => c.id === `qd-1175-2021/${id}`)!.text;
const GRADE_SCALE = clause('d11/k1');
const CLASSIFICATION = clause('d15/k2/b');
const AVERAGE_FORMULA = clause('d15/k2/a');
const PRINTED_SOURCE = /\| *-+ *\||^\||\$\$|\\[a-z]+/m;

const shown = (text: string) => mount(QuotedPassage, { props: { text } });
const rowsOf = (w: ReturnType<typeof shown>) => w.findAll('tr').map((row) => row.findAll('th, td').map((cell) => cell.text()));

describe('a quoted passage', () => {
  it('stays one block of text, word for word, when it holds no table and no formula', () => {
    const text = 'Sinh viên được đăng ký tối đa 22 tín chỉ.\nHọc kỳ hè | tối đa 12 tín chỉ, phí 5$.';
    expect(passageBlocks(text)).toEqual([{ kind: 'text', text }]);
  });

  it('shows the grade scale of the regulation as a table with its header', () => {
    const w = shown(GRADE_SCALE);
    expect(w.findAll('p')).toHaveLength(1);
    expect(w.findAll('th[scope="col"]').map((cell) => cell.text())).toEqual(['Thang điểm 10', 'Điểm 4', 'Điểm chữ']);
    expect(rowsOf(w)).toHaveLength(9);
    expect(rowsOf(w)[1]).toEqual(['9,0 đến 10,0', '4,0', 'A+']);
    expect(rowsOf(w).at(-1)).toEqual(['<3,0', '0,0', 'F']);
  });

  it('keeps the text between two tables and an empty cell in its column', () => {
    const blocks = passageBlocks(CLASSIFICATION);
    expect(blocks.map((block) => block.kind)).toEqual(['text', 'table', 'text', 'table']);
    expect(blocks[1]).toMatchObject({ head: ['Điểm trung bình', 'Xếp loại/hạng'] });
    expect(rowsOf(shown(CLASSIFICATION))[1]).toEqual(['a. Loại đạt', '']);
    expect(blocks[2]).toEqual({ kind: 'text', text: '- Áp dụng cho khóa 2020 trở về trước:' });
  });

  it('shows the formula of the average as a fraction of two sums', () => {
    const math = shown(AVERAGE_FORMULA).get('math');
    expect(math.element.namespaceURI).toBe('http://www.w3.org/1998/Math/MathML');
    const [weighted, credits] = [...math.get('mfrac').element.children];
    expect(weighted!.textContent).toBe('∑i=1Nai.ni');
    expect(credits!.textContent).toBe('∑i=1Nni');
  });

  it.each([
    ['\\sum_{i=1}^{N} a_i.n_i', '<munderover><mo movablelimits="false">∑</mo><mrow><mi>i</mi><mo>=</mo><mn>1</mn></mrow><mrow><mi>N</mi></mrow></munderover><msub><mi>a</mi><mi>i</mi></msub><mo>.</mo><msub><mi>n</mi><mi>i</mi></msub>'],
    ['\\frac{a}{2}', '<mfrac linethickness="0.08em"><mrow><mi>a</mi></mrow><mrow><mn>2</mn></mrow></mfrac>'],
    ['x^2', '<msup><mi>x</mi><mn>2</mn></msup>'],
    ['x_i^2', '<msubsup><mi>x</mi><mi>i</mi><mn>2</mn></msubsup>'],
    ['\\sum_i n', '<munder><mo movablelimits="false">∑</mo><mi>i</mi></munder><mi>n</mi>'],
    ['\\sum^N n', '<mover><mo movablelimits="false">∑</mo><mi>N</mi></mover><mi>n</mi>'],
    ['\\alpha + {12', '<mo>\\alpha</mo><mo>+</mo><mrow><mn>12</mn></mrow>'],
  ])('writes %s in MathML and loses no sign it does not know', (tex, markup) => {
    expect(mount(() => formulaMarkup(tex)).element.innerHTML).toBe(markup);
  });

  it('prints no table or formula source for any clause of the regulation', () => {
    expect(regulation.clauses.filter((c) => PRINTED_SOURCE.test(c.text)).length).toBeGreaterThan(0);
    expect(regulation.clauses.filter((c) => PRINTED_SOURCE.test(shown(c.text).text())).map((c) => c.id)).toEqual([]);
    expect(regulation.clauses.filter((c) => PRINTED_SOURCE.test(spokenPassage(c.text))).map((c) => c.id)).toEqual([]);
  });

  it('is spoken row by row, without the signs of the source, and says where the formula is', () => {
    expect(spokenPassage(GRADE_SCALE)).toContain('Thang điểm 10, Điểm 4, Điểm chữ\n9,0 đến 10,0, 4,0, A+');
    expect(spokenPassage(AVERAGE_FORMULA)).toContain('theo công thức sau:\n(công thức)\nTrong đó:');
  });
});
