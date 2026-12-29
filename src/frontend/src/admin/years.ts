export interface YearOption {
  value: string;
  label: string;
}

export function academicYearOptions({ back, ahead, own, label }: { back: number; ahead: number; own?: number | undefined; label: (year: number) => string }): YearOption[] {
  const thisYear = new Date().getFullYear();
  const offered = Array.from({ length: back + 1 + ahead }, (_, i) => thisYear - back + i);
  const years = own === undefined || offered.includes(own) ? offered : [...offered, own].sort((a, b) => a - b);
  return years.map((year) => ({ value: String(year), label: label(year) }));
}
