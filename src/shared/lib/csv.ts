export interface ParsedCsvRow {
  lineNumber: number;
  values: Record<string, string>;
}

export interface ParsedCsvResult {
  headers: string[];
  rows: ParsedCsvRow[];
}

const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"] as const;

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  const text = String(value);
  if (text.length === 0) {
    return "";
  }
  if (FORMULA_PREFIXES.some((prefix) => text.startsWith(prefix))) {
    return `'${text}`;
  }
  return text;
}

function escapeCsvField(raw: string): string {
  if (
    raw.includes(",") ||
    raw.includes('"') ||
    raw.includes("\n") ||
    raw.includes("\r")
  ) {
    return `"${raw.replaceAll('"', '""')}"`;
  }
  return raw;
}

export function serializeCsv(
  headers: readonly string[],
  rows: ReadonlyArray<Record<string, unknown>>,
): string {
  const lines: string[] = [headers.map((h) => escapeCsvField(h)).join(",")];
  for (const row of rows) {
    const line = headers
      .map((header) => escapeCsvField(sanitizeCsvCell(row[header])))
      .join(",");
    lines.push(line);
  }
  return lines.join("\r\n");
}

function splitCsvLines(csvText: string): Array<{ lineNumber: number; fields: string[] }> {
  const normalized = csvText.replace(/^\uFEFF/, "");
  const records: Array<{ lineNumber: number; fields: string[] }> = [];

  let currentFields: string[] = [];
  let currentField = "";
  let inQuotes = false;
  let lineNumber = 1;
  let recordStartLine = 1;

  for (let i = 0; i < normalized.length; i += 1) {
    const char = normalized[i];
    const nextChar = normalized[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        if (char === "\n") {
          lineNumber += 1;
        }
        currentField += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      currentFields.push(currentField);
      currentField = "";
    } else if (char === "\r" && nextChar === "\n") {
      currentFields.push(currentField);
      records.push({ lineNumber: recordStartLine, fields: currentFields });
      currentFields = [];
      currentField = "";
      i += 1;
      lineNumber += 1;
      recordStartLine = lineNumber;
    } else if (char === "\n" || char === "\r") {
      currentFields.push(currentField);
      records.push({ lineNumber: recordStartLine, fields: currentFields });
      currentFields = [];
      currentField = "";
      lineNumber += 1;
      recordStartLine = lineNumber;
    } else {
      currentField += char;
    }
  }

  if (inQuotes) {
    throw new Error(`Format CSV tidak valid: tanda kutip belum ditutup di baris ${recordStartLine}`);
  }

  if (currentField.length > 0 || currentFields.length > 0) {
    currentFields.push(currentField);
    records.push({ lineNumber: recordStartLine, fields: currentFields });
  }

  return records;
}

export function parseCsvRecords(csvText: string): ParsedCsvResult {
  const rawRecords = splitCsvLines(csvText).filter((record) =>
    record.fields.some((field) => field.trim().length > 0),
  );

  if (rawRecords.length === 0) {
    return { headers: [], rows: [] };
  }

  const headerRecord = rawRecords[0];
  const headers = headerRecord.fields.map((h) => h.trim());

  const rows: ParsedCsvRow[] = rawRecords.slice(1).map((record) => {
    const values: Record<string, string> = {};
    headers.forEach((header, index) => {
      values[header] = (record.fields[index] ?? "").trim();
    });
    return { lineNumber: record.lineNumber, values };
  });

  return { headers, rows };
}
