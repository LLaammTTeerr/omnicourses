export const IMPORT_ROW_RULES = [
  'csvHeader',
  'csvClosingQuote',
  'csvOpeningQuote',
  'csvQuoteNotClosed',
  'csvMalformed',
  'fieldCount',
  'duplicateCourse',
  'duplicateLink',
  'unknownGroup',
  'notInCatalog',
] as const;
export type ImportRowRule = (typeof IMPORT_ROW_RULES)[number];
export const IMPORT_COLUMN_RULES = ['isNotEmpty', 'isCourseCode'] as const;
export type ImportColumnRule = (typeof IMPORT_COLUMN_RULES)[number];
