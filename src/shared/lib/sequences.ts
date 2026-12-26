import { sql } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db";
import { documentSequences } from "@/db/schema";

export const DOC_TYPES = [
  "PINJ",
  "REQ",
  "CUTI",
  "IZIN",
  "SPL",
  "ABS",
  "TKT",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export interface NextDocNumberOptions {
  year?: number;
  executor?: DbOrTx;
}

export function formatDocNumber(
  docType: DocType,
  year: number,
  sequenceNumber: number,
): string {
  const padded = String(sequenceNumber).padStart(4, "0");
  return `${docType}/${year}/${padded}`;
}

export async function nextDocNumber(
  docType: DocType,
  options: NextDocNumberOptions = {},
): Promise<string> {
  const year = options.year ?? new Date().getUTCFullYear();
  const executor = options.executor ?? getDb();

  const [row] = await executor
    .insert(documentSequences)
    .values({
      docType,
      year,
      lastNumber: 1,
    })
    .onConflictDoUpdate({
      target: [documentSequences.docType, documentSequences.year],
      set: {
        lastNumber: sql`${documentSequences.lastNumber} + 1`,
      },
    })
    .returning({ lastNumber: documentSequences.lastNumber });

  if (!row) {
    throw new Error(`Gagal membuat nomor dokumen untuk ${docType}/${year}`);
  }

  return formatDocNumber(docType, year, row.lastNumber);
}