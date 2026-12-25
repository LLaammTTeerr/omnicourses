export type Row = Readonly<Record<string, unknown>>;

export function insertSql(table: string, rows: readonly [Row, ...Row[]], tail = ''): [sql: string, parameters: unknown[]] {
  const columns = Object.keys(rows[0]);
  const names = columns.map((column) => `"${column}"`).join(', ');
  const placeholders = rows.map((_, row) => `(${columns.map((__, column) => `$${row * columns.length + column + 1}`).join(', ')})`).join(', ');
  return [`INSERT INTO "${table}" (${names}) VALUES ${placeholders} ${tail}`.trimEnd(), rows.flatMap((row) => columns.map((column) => row[column]))];
}
