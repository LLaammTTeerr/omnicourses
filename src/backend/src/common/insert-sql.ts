export type Row = Readonly<Record<string, unknown>>;

export function insertSql(table: string, rows: readonly [Row, ...Row[]], tail = ''): [sql: string, parameters: unknown[]] {
  const columns = Object.keys(rows[0]);
  if (rows.some((row) => Object.keys(row).some((column) => !columns.includes(column)))) throw new Error(`INSERT INTO ${table}: a row names a column that the first row does not`);
  const names = columns.map((column) => `"${column}"`).join(', ');
  const placeholders = rows.map((_, row) => `(${columns.map((__, column) => `$${row * columns.length + column + 1}`).join(', ')})`).join(', ');
  return [`INSERT INTO "${table}" (${names}) VALUES ${placeholders} ${tail}`.trimEnd(), rows.flatMap((row) => columns.map((column) => row[column]))];
}
