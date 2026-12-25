import { describe, expect, it } from "vitest";
import {
  parseCsvRecords,
  sanitizeCsvCell,
  serializeCsv,
} from "@/shared/lib/csv";

describe("shared/lib/csv", () => {
  it("parses RFC-4180 CSV with quotes, embedded commas, CRLF, and preserves line numbers", () => {
    const input = [
      "nik,full_name,notes",
      'KRY001,"Budi, Santoso","Operator ""Shift 1"""',
      "",
      "KRY002,Siti Aminah,Gudang B",
    ].join("\r\n");

    const parsed = parseCsvRecords(input);
    expect(parsed.headers).toEqual(["nik", "full_name", "notes"]);
    expect(parsed.rows).toEqual([
      {
        lineNumber: 2,
        values: {
          nik: "KRY001",
          full_name: "Budi, Santoso",
          notes: 'Operator "Shift 1"',
        },
      },
      {
        lineNumber: 4,
        values: {
          nik: "KRY002",
          full_name: "Siti Aminah",
          notes: "Gudang B",
        },
      },
    ]);
  });

  it("neutralizes spreadsheet formula injection in sanitizeCsvCell and serializeCsv", () => {
    expect(sanitizeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(sanitizeCsvCell("@SUM(1,2)")).toBe("'@SUM(1,2)");
    expect(sanitizeCsvCell("+CMD|' /C calc'!A0")).toBe("'+CMD|' /C calc'!A0");
    expect(sanitizeCsvCell("-1+1")).toBe("'-1+1");
    expect(sanitizeCsvCell("\t=1+1")).toBe("'\t=1+1");
    expect(sanitizeCsvCell("\r=1+1")).toBe("'\r=1+1");
    expect(sanitizeCsvCell("=1+1")).toBe("'=1+1");

    // Safe regular values & pure numbers remain untouched
    expect(sanitizeCsvCell(-100)).toBe("-100");
    expect(sanitizeCsvCell("Warehouse & Logistics")).toBe(
      "Warehouse & Logistics",
    );

    const csv = serializeCsv(
      ["nik", "note"],
      [
        { nik: "KRY001", note: '=HYPERLINK("http://evil")' },
        { nik: "KRY002", note: "Aman, normal" },
      ],
    );
    expect(csv).toBe(
      [
        "nik,note",
        `KRY001,"'=HYPERLINK(""http://evil"")"`,
        'KRY002,"Aman, normal"',
      ].join("\r\n"),
    );
  });
});
