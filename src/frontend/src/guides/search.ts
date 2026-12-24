import type { GuideListItem, GuideListText } from './api.js';

function fold(text: string): string {
  return text
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matches(item: GuideListItem, query: string, displayed?: GuideListText): boolean {
  const q = fold(query);
  if (!q) return true;
  const contains = (text: string) => fold(text).includes(q);
  if (displayed && [displayed.portal.name, ...(displayed.searchText ?? [])].some(contains)) return true;
  return Object.values(item.texts).some((text) => text !== undefined && [text.title, ...text.keywords].some(contains));
}
