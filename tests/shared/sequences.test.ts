import { describe, expect, it, vi } from "vitest";
import { documentSequences } from "@/db/schema";
import { formatDocNumber, nextDocNumber } from "@/shared/lib/sequences";
import type { DbOrTx } from "@/db";

describe("shared/lib/sequences", () => {
  it("formats document numbers with 4-digit padding and preserves digits > 9999", () => {
    expect(formatDocNumber("PINJ", 2026, 1)).toBe("PINJ/2026/0001");
    expect(formatDocNumber("TKT", 2026, 99)).toBe("TKT/2026/0099");
    expect(formatDocNumber("REQ", 2026, 12345)).toBe("REQ/2026/12345");
  });

  it("uses atomic insert onConflictDoUpdate returning sequentially per year", async () => {
    let counter = 0;
    const returning = vi.fn().mockImplementation(async () => {
      counter += 1;
      return [{ lastNumber: counter }];
    });
    const onConflictDoUpdate = vi.fn().mockReturnValue({ returning });
    const values = vi.fn().mockReturnValue({ onConflictDoUpdate });
    const insert = vi.fn().mockReturnValue({ values });
    const mockExecutor = { insert } as unknown as DbOrTx;

    const first = await nextDocNumber("PINJ", {
      year: 2026,
      executor: mockExecutor,
    });
    const second = await nextDocNumber("PINJ", {
      year: 2026,
      executor: mockExecutor,
    });

    expect(first).toBe("PINJ/2026/0001");
    expect(second).toBe("PINJ/2026/0002");
    expect(insert).toHaveBeenCalledWith(documentSequences);
    expect(onConflictDoUpdate).toHaveBeenCalledTimes(2);
    expect(returning).toHaveBeenCalledTimes(2);
  });
});
