import { computed, ref, shallowRef, type ComputedRef, type Ref } from 'vue';

const OWN_SELECTION = '[data-own-selection]';
const SELECTING_TABLE = 'selecting-one-cell';
const SELECTING_CELL = 'selected-cell';

export function keepSelectionInCell(event: PointerEvent): void {
  const cell = event.target instanceof Element ? event.target.closest(OWN_SELECTION) : null;
  const table = cell?.closest('table');
  if (!cell || !table) return;
  table.classList.add(SELECTING_TABLE);
  cell.classList.add(SELECTING_CELL);
  const ended = new AbortController();
  const release = (): void => {
    table.classList.remove(SELECTING_TABLE);
    cell.classList.remove(SELECTING_CELL);
    ended.abort();
  };
  for (const end of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(end, release, { signal: ended.signal });
}

const CONTROLS = 'a, button, input, label, select, textarea';

export function isRowClick(event: MouseEvent): boolean {
  const onControl = event.target instanceof Element && event.target.closest(CONTROLS) !== null;
  return !onControl && !getSelection()?.toString();
}

const COMBINING_MARKS = /\p{M}/gu;
export const searchable = (text: string): string => text.normalize('NFD').replace(COMBINING_MARKS, '').replaceAll('đ', 'd').replaceAll('Đ', 'D').toLowerCase().trim();

export type SortValue = string | number | null;
export interface SortState<K extends string> {
  key: K;
  descending: boolean;
}

export interface SortedTable<T, K extends string> {
  query: Ref<string>;
  sort: Ref<SortState<K> | null>;
  sortBy: (key: K) => void;
  ariaSort: (key: K) => 'ascending' | 'descending' | 'none';
  shown: ComputedRef<T[]>;
}

interface TableRules<T, K extends string> {
  rows: () => readonly T[];
  sortValues: Record<K, (row: T) => SortValue>;
  searchText?: (row: T) => string;
}

function compare(a: SortValue, b: SortValue): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'vi', { numeric: true });
}

export function useSortedTable<T, K extends string>({ rows, sortValues, searchText = () => '' }: TableRules<T, K>): SortedTable<T, K> {
  const query = ref('');
  const sort = shallowRef<SortState<K> | null>(null);

  function sortBy(key: K): void {
    const current = sort.value;
    if (current?.key !== key) sort.value = { key, descending: false };
    else sort.value = current.descending ? null : { key, descending: true };
  }

  const ariaSort = (key: K) => (sort.value?.key !== key ? 'none' : sort.value.descending ? 'descending' : 'ascending');

  function inOrder(list: T[]): T[] {
    if (!sort.value) return list;
    const { key, descending } = sort.value;
    const valueOf = sortValues[key];
    return list.sort((left, right) => {
      const [a, b] = [valueOf(left), valueOf(right)];
      if (a === null || b === null) return Number(a === null) - Number(b === null);
      return descending ? compare(b, a) : compare(a, b);
    });
  }

  const shown = computed(() => {
    const wanted = searchable(query.value);
    return inOrder(rows().filter((row) => searchable(searchText(row)).includes(wanted)));
  });

  return { query, sort, sortBy, ariaSort, shown };
}
