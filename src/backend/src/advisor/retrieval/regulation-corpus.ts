import type { HandbookDocument } from '../handbook/handbook-document.js';
import type { RegulationDocument } from '../regulations/regulation-document.js';
import { ClauseIndex, handbookClauses, type IndexedClause, regulationClauses } from './clause-index.js';
import { HANDBOOK_DIR, loadDocuments, REGULATIONS_DIR } from './documents.js';

export function loadCorpus(): IndexedClause[] {
  return [...loadDocuments<RegulationDocument>(REGULATIONS_DIR).flatMap(regulationClauses), ...loadDocuments<HandbookDocument>(HANDBOOK_DIR).flatMap(handbookClauses)];
}

let shared: ClauseIndex | undefined;

export function corpusIndex(): ClauseIndex {
  shared ??= new ClauseIndex(loadCorpus());
  return shared;
}
