export interface HandbookSource {
  id: string;
  title: string;
  shortName: string;
  issuer: string;
  obtained: string;
  pdf: { sha256: string; pages: number };
  textLayer: { command: string; tool: string; sha256: string };
  printedPageOffset: number;
  sections: HandbookSection[];
  overrides: HandbookOverride[];
  excluded: { pdfPages: [number, number]; reason: string }[];
  notes: string[];
}

export interface HandbookSection {
  id: string;
  title: string;
  kind: 'regulation' | 'prose';
  pdfPages: [number, number];
  startsAt?: string;
  endsBefore?: string;
  headings?: string;
  context?: string;
  contextContinues?: string;
}

export type HandbookOverride =
  | { kind: 'replacePage'; pdfPage: number; reason: string; lines: string[] }
  | { kind: 'dropLines'; pdfPage: number; reason: string; lines: string[] };

export interface HandbookPassage {
  id: string;
  label: string;
  section: { id: string; title: string };
  heading: string | null;
  article: { number: number; title: string } | null;
  khoan: number | null;
  pages: number[];
  text: string;
}

export interface HandbookDocument extends HandbookSource {
  passages: HandbookPassage[];
  redactions: Record<string, number>;
}
