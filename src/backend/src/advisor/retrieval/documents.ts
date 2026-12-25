import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DOCUMENT_SUFFIX = '.json';

const advisorSourceDir = (folder: string): string => join(__dirname, '..', '..', '..', 'src', 'advisor', folder);

export const REGULATIONS_DIR = advisorSourceDir('regulations');
export const HANDBOOK_DIR = advisorSourceDir('handbook');

export function documentIds(dir: string): string[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(DOCUMENT_SUFFIX))
    .map((name) => name.slice(0, -DOCUMENT_SUFFIX.length))
    .sort();
}

export const readDocument = <T>(dir: string, id: string): T => JSON.parse(readFileSync(join(dir, `${id}${DOCUMENT_SUFFIX}`), 'utf8')) as T;

export const loadDocuments = <T>(dir: string): T[] => documentIds(dir).map((id) => readDocument<T>(dir, id));
