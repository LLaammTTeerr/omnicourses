import type { CatalogDecision } from './seed-types.js';

const KEPT_FOR_2026 =
  'The 2026 appendix prints another English name. The catalog keeps the one it already holds: the seed never changes a stored ' +
  'course, so another value here would only make a new database differ from production. A catalog maintainer can change it in F12 (#427).';

export const apcsCatalogDecisions: CatalogDecision[] = [
  {
    code: 'CM102',
    field: 'name_vi',
    printed: [
      { curriculum: 'APCS2024', value: 'Tư duy độc lập', pages: [6, 9, 14] },
      { curriculum: 'APCS2025', value: 'Tư duy phản biện', pages: [6, 10, 15] },
    ],
    catalog_value: 'Tư duy phản biện',
    reason: 'Same code, credits and English name ("Critical Thinking") in both PDFs; 2025 renames it in Vietnamese.',
  },
  {
    code: 'BAA00004',
    field: 'name_en',
    printed: [
      { curriculum: 'APCS2024', value: 'Introduction to Laws', pages: [14] },
      { curriculum: 'APCS2025', value: 'General Law', pages: [15] },
      { curriculum: 'APCS2026', value: 'General law', pages: [16] },
    ],
    catalog_value: 'General Law',
    reason: `Appendix translation changed; Vietnamese name and credits are the same. ${KEPT_FOR_2026}`,
  },
  {
    code: 'BAA00021',
    field: 'name_en',
    printed: [
      { curriculum: 'APCS2024', value: 'Physical Education 1', pages: [14] },
      { curriculum: 'APCS2025', value: 'Gymnastic 1', pages: [15] },
      { curriculum: 'APCS2026', value: 'Gymnastics 1', pages: [16] },
    ],
    catalog_value: 'Gymnastic 1',
    reason: `Appendix translation changed; Vietnamese name and credits are the same. ${KEPT_FOR_2026}`,
  },
  {
    code: 'BAA00022',
    field: 'name_en',
    printed: [
      { curriculum: 'APCS2024', value: 'Physical Education 2', pages: [14] },
      { curriculum: 'APCS2025', value: 'Gymnastic 2', pages: [15] },
      { curriculum: 'APCS2026', value: 'Gymnastics 2', pages: [16] },
    ],
    catalog_value: 'Gymnastic 2',
    reason: `Appendix translation changed; Vietnamese name and credits are the same. ${KEPT_FOR_2026}`,
  },
  {
    code: 'BAA00030',
    field: 'name_en',
    printed: [
      { curriculum: 'APCS2024', value: 'Military Education', pages: [14] },
      { curriculum: 'APCS2025', value: 'National Defence Education', pages: [15] },
    ],
    catalog_value: 'National Defence Education',
    reason: 'Appendix translation changed; Vietnamese name and credits are the same.',
  },
  {
    code: 'BAA00003',
    field: 'name_en',
    printed: [
      { curriculum: 'APCS2024', value: "Ho Chi Minh's Ideology", pages: [14] },
      { curriculum: 'APCS2025', value: "Ho Chi Minh's Ideology", pages: [15] },
      { curriculum: 'APCS2026', value: "HoChiMinh's Ideology", pages: [16] },
    ],
    catalog_value: "Ho Chi Minh's Ideology",
    reason: KEPT_FOR_2026,
  },
  {
    code: 'CS300',
    field: 'name_en',
    printed: [
      { curriculum: 'APCS2024', value: 'Elements of Software Engineering', pages: [14] },
      { curriculum: 'APCS2025', value: 'Elements of Software Engineering', pages: [15] },
      { curriculum: 'APCS2026', value: 'Introduction to Software Engineering', pages: [16] },
    ],
    catalog_value: 'Elements of Software Engineering',
    reason: KEPT_FOR_2026,
  },
  {
    code: 'CS417',
    field: 'name_en',
    printed: [
      { curriculum: 'APCS2024', value: 'Game Theory, Multi-Agent and Social Algorithms', pages: [15] },
      { curriculum: 'APCS2025', value: 'Game Theory, Multi-Agent and Social Algorithms', pages: [15] },
      { curriculum: 'APCS2026', value: 'Game Theory, Multi-Agent Systems and Social Algorithms', pages: [17] },
    ],
    catalog_value: 'Game Theory, Multi-Agent and Social Algorithms',
    reason: KEPT_FOR_2026,
  },
  {
    code: 'CS430',
    field: 'name_en',
    printed: [
      { curriculum: 'APCS2024', value: 'Human - Computer Interaction', pages: [15] },
      { curriculum: 'APCS2025', value: 'Human - Computer Interaction', pages: [16] },
      { curriculum: 'APCS2026', value: 'Human-Computer Interaction', pages: [17] },
    ],
    catalog_value: 'Human - Computer Interaction',
    reason: KEPT_FOR_2026,
  },
  {
    code: 'CS468',
    field: 'name_en',
    printed: [
      { curriculum: 'APCS2024', value: 'Thesis', pages: [15] },
      { curriculum: 'APCS2025', value: 'Thesis', pages: [16] },
      { curriculum: 'APCS2026', value: 'Undergraduate Thesis', pages: [17] },
    ],
    catalog_value: 'Thesis',
    reason: KEPT_FOR_2026,
  },
];
