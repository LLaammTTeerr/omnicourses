import { LANGUAGES, type Lang } from '../locale.js';

const BYTES_IN_KILOBYTE = 1024;
const BYTES_IN_MEGABYTE = BYTES_IN_KILOBYTE * BYTES_IN_KILOBYTE;

export function accepts(accept: string | undefined, file: Pick<File, 'name' | 'type'>): boolean {
  const kinds = (accept ?? '').split(',').map((kind) => kind.trim().toLowerCase()).filter(Boolean);
  if (kinds.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return kinds.some((kind) => (kind.startsWith('.') ? name.endsWith(kind) : kind.endsWith('/*') ? type.startsWith(kind.slice(0, -1)) : type === kind));
}

export function writeFileSize(bytes: number, lang: Lang): string {
  const inMegabytes = bytes >= BYTES_IN_MEGABYTE;
  const amount = bytes / (inMegabytes ? BYTES_IN_MEGABYTE : BYTES_IN_KILOBYTE);
  return `${new Intl.NumberFormat(LANGUAGES[lang].tag, { maximumFractionDigits: 1 }).format(amount)} ${inMegabytes ? 'MB' : 'KB'}`;
}
