import type { HandbookDocument } from '../handbook/handbook-document.js';
import type { RegulationDocument } from '../regulations/regulation-document.js';
import { expandSynonyms } from './synonyms.js';
import { type Term, termsOf, tokens } from './text.js';

const K1 = 1.2;
const B = 0.75;
const COVERAGE_HITS = 3;

export interface IndexedClause {
  id: string;
  label: string;
  documentId: string;
  documentShortName: string;
  article: { number: number; title: string } | null;
  title: string;
  pages: number[];
  text: string;
}

export function placeOf(c: IndexedClause): string {
  return c.article ? `Điều ${c.article.number}. ${c.article.title}` : c.title;
}

export function regulationClauses(document: RegulationDocument): IndexedClause[] {
  return document.clauses.map((c) => ({
    id: c.id,
    label: c.label,
    documentId: document.id,
    documentShortName: document.shortName,
    article: c.article,
    title: c.article.title,
    pages: c.pages,
    text: c.text,
  }));
}

export function handbookClauses(document: HandbookDocument): IndexedClause[] {
  return document.passages.map((p) => ({
    id: p.id,
    label: p.label,
    documentId: document.id,
    documentShortName: document.shortName,
    article: p.article,
    title: p.article?.title ?? p.heading ?? '',
    pages: p.pages,
    text: p.text,
  }));
}

export interface ClauseHit {
  clause: IndexedClause;
  score: number;
}

export interface SearchResult {
  hits: ClauseHit[];
  coverage: number;
}

interface Doc {
  clause: IndexedClause;
  tf: Map<string, number>;
  length: number;
}

export function queryTerms(question: string): Term[] {
  return termsOf(expandSynonyms(tokens(question)), 'query');
}

export class ClauseIndex {
  private readonly docs: Doc[];
  private readonly byId: Map<string, IndexedClause>;
  private readonly df = new Map<string, number>();
  private readonly averageLength: number;
  private readonly maxIdf: number;

  constructor(clauses: IndexedClause[]) {
    this.byId = new Map(clauses.map((c) => [c.id, c]));
    this.docs = clauses.map((clause) => {
      const terms = termsOf(tokens(indexText(clause, this.byId)), 'index').map((t) => t.term);
      const tf = new Map<string, number>();
      for (const t of terms) tf.set(t, (tf.get(t) ?? 0) + 1);
      return { clause, tf, length: terms.length };
    });
    for (const doc of this.docs) for (const t of doc.tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
    this.averageLength = this.docs.reduce((sum, d) => sum + d.length, 0) / Math.max(1, this.docs.length);
    this.maxIdf = this.idfOf(1);
  }

  get size(): number {
    return this.docs.length;
  }

  get(id: string): IndexedClause | undefined {
    return this.byId.get(id);
  }

  hasArticle(documentId: string, article: number): boolean {
    return this.docs.some((d) => d.clause.documentId === documentId && d.clause.article?.number === article);
  }

  search(question: string, limit = 5): SearchResult {
    const all = new Map<string, Term>();
    for (const t of queryTerms(question)) if (!t.pair || this.df.has(t.term)) all.set(t.term, t);
    const terms = [...all.keys()];
    if (terms.length === 0) return { hits: [], coverage: 0 };
    const scored: ClauseHit[] = [];
    for (const doc of this.docs) {
      let score = 0;
      for (const t of terms) {
        const f = doc.tf.get(t);
        if (!f) continue;
        score += this.idf(t) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * doc.length) / this.averageLength)));
      }
      if (score > 0) scored.push({ clause: doc.clause, score });
    }
    scored.sort((a, b) => b.score - a.score);
    const hits = scored.slice(0, limit);
    const top = new Set(hits.slice(0, COVERAGE_HITS).map((h) => h.clause.id));
    const topDocs = this.docs.filter((d) => top.has(d.clause.id));
    const weight = (t: string) => (this.df.has(t) ? this.idf(t) : this.maxIdf);
    const total = terms.reduce((sum, t) => sum + weight(t), 0);
    const found = terms.filter((t) => topDocs.some((d) => d.tf.has(t))).reduce((sum, t) => sum + weight(t), 0);
    return { hits, coverage: total ? found / total : 0 };
  }

  private idf(term: string): number {
    return this.idfOf(this.df.get(term) ?? 0);
  }

  private idfOf(df: number): number {
    return Math.log(1 + (this.docs.length - df + 0.5) / (df + 0.5));
  }
}

function indexText(clause: IndexedClause, byId: Map<string, IndexedClause>): string {
  const parts = [clause.label, clause.title, clause.title, clause.text];
  const parent = byId.get(clause.id.split('/').slice(0, -1).join('/'));
  if (parent) parts.push(parent.text);
  return parts.join('\n');
}
