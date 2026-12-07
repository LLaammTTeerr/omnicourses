import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadHandbooks } from '../handbook/handbook-files.js';
import type { RegulationDocument } from '../regulations/regulation-document.js';
import { REGULATIONS_DIR, regulationIds } from '../regulations/regulation-files.js';
import { ClauseIndex, handbookClauses, type IndexedClause, regulationClauses } from './clause-index.js';

export function loadRegulations(dir = REGULATIONS_DIR): RegulationDocument[] {
  return regulationIds(join(dir, 'sources')).map((id) => JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')) as RegulationDocument);
}

export function loadCorpus(): IndexedClause[] {
  return [...loadRegulations().flatMap(regulationClauses), ...loadHandbooks().flatMap(handbookClauses)];
}

let shared: ClauseIndex | undefined;

export function corpusIndex(): ClauseIndex {
  shared ??= new ClauseIndex(loadCorpus());
  return shared;
}
