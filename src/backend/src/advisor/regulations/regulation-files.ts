import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const advisorSourceDir = (folder: string): string => join(__dirname, '..', '..', '..', 'src', 'advisor', folder);

export const REGULATIONS_DIR = advisorSourceDir('regulations');
const SOURCES_DIR = join(REGULATIONS_DIR, 'sources');

export const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

export const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

export function regulationIds(sourcesDir = SOURCES_DIR): string[] {
  return readdirSync(sourcesDir)
    .filter((name) => name.endsWith('.source.json'))
    .map((name) => name.slice(0, -'.source.json'.length))
    .sort();
}
