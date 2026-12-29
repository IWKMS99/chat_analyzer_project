function csvCell(value: unknown) {
  let text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  // Treat cells from a chat as text even in spreadsheet programs that evaluate formulas.
  // eslint-disable-next-line no-control-regex -- CSV readers may skip leading control bytes.
  if (typeof value !== "number" && /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function csvRecord(row: unknown[]) {
  return row.map(csvCell).join(",");
}

export function makeCsv(rows: unknown[][]) {
  return "\uFEFF" + rows.map(csvRecord).join("\r\n");
}
