import { h, type VNode } from 'vue';

export type PassageBlock = { kind: 'text'; text: string } | { kind: 'table'; head: string[]; rows: string[][] } | { kind: 'formula'; tex: string };

const TABLE_OR_FORMULA = /^(\|.*\|)\n\|(?: *-+ *\|)+((?:\n\|.*\|)*)$|^\$\$(.+)\$\$$/gm;
const TEX_TOKEN = /\\[a-z]+|\d+|\S/g;
const SUM = '\\sum';
const SPOKEN_FORMULA = '(công thức)';

const cellsOf = (line: string): string[] => line.slice(1, -1).split('|').map((cell) => cell.trim());

export function passageBlocks(passage: string): PassageBlock[] {
  const blocks: PassageBlock[] = [];
  let read = 0;

  function addTextUpTo(end: number): void {
    const text = passage.slice(read, end).replace(/^\n|\n$/g, '');
    if (text) blocks.push({ kind: 'text', text });
  }

  for (const match of passage.matchAll(TABLE_OR_FORMULA)) {
    const [source, head = '', rows = '', tex] = match;
    addTextUpTo(match.index);
    blocks.push(tex ? { kind: 'formula', tex } : { kind: 'table', head: cellsOf(head), rows: rows.split('\n').filter(Boolean).map(cellsOf) });
    read = match.index + source.length;
  }
  addTextUpTo(passage.length);
  return blocks;
}

export function formulaMarkup(tex: string): VNode {
  const tokens = tex.match(TEX_TOKEN) ?? [];
  const skip = (token: string): boolean => tokens[0] === token && Boolean(tokens.shift());

  function row(): VNode[] {
    const parts: VNode[] = [];
    while (tokens.length && !skip('}')) parts.push(withLimits());
    return parts;
  }

  function withLimits(): VNode {
    const stacked = tokens[0] === SUM;
    const base = part();
    const below = skip('_') ? part() : null;
    const above = skip('^') ? part() : null;
    if (below && above) return h(stacked ? 'munderover' : 'msubsup', [base, below, above]);
    if (below) return h(stacked ? 'munder' : 'msub', [base, below]);
    return above ? h(stacked ? 'mover' : 'msup', [base, above]) : base;
  }

  function part(): VNode {
    const token = tokens.shift() ?? '';
    if (token === '{') return h('mrow', row());
    if (token === '\\frac') return h('mfrac', { linethickness: '0.08em' }, [part(), part()]);
    if (token === SUM) return h('mo', { movablelimits: 'false' }, '∑');
    return h(/^[A-Za-z]$/.test(token) ? 'mi' : /^\d/.test(token) ? 'mn' : 'mo', token);
  }

  return h('math', { displaystyle: 'true' }, row());
}

export function spokenPassage(passage: string): string {
  return passageBlocks(passage)
    .flatMap((block) => {
      if (block.kind === 'text') return block.text;
      return block.kind === 'formula' ? SPOKEN_FORMULA : [block.head, ...block.rows].map((cells) => cells.filter(Boolean).join(', '));
    })
    .join('\n');
}
