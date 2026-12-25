import { describe, expect, it } from "vitest";
import { getStatusBadgeMeta } from "@/shared/ui/status-badge";

describe("shared/ui/status-badge", () => {
  it("returns non-empty Indonesian label, contrast classes, and icon component for every domain status", () => {
    const cases: Array<[Parameters<typeof getStatusBadgeMeta>[0], string, string]> = [
      ["employment", "active", "Aktif"],
      ["employment", "frozen", "Dibekukan"],
      ["employment", "resigned", "Resign"],
      ["employment", "terminated", "Diberhentikan"],
      ["approval", "draft", "Draf"],
      ["approval", "waiting_lead", "Menunggu Atasan"],
      ["approval", "pending_hr", "Menunggu HR"],
      ["approval", "approved", "Disetujui"],
      ["approval", "rejected", "Ditolak"],
      ["approval", "cancelled", "Dibatalkan"],
      ["escalation", "warning", "Hampir Lewat Batas"],
      ["escalation", "escalated", "Eskalasi ke HR"],
      ["asset", "tersedia", "Tersedia"],
      ["asset", "dipinjam", "Dipinjam"],
      ["asset", "rusak", "Aset Rusak"],
      ["loan", "terlambat", "Terlambat"],
      ["loan", "dikembalikan", "Dikembalikan"],
      ["loan", "dibatalkan", "Dibatalkan"],
      ["ticketPriority", "low", "Rendah"],
      ["ticketPriority", "medium", "Normal"],
      ["ticketPriority", "high", "Tinggi"],
      ["ticketPriority", "urgent", "Darurat"],
      ["ticketSla", "on_track", "Dalam SLA"],
      ["ticketSla", "warning", "Segera Jatuh Tempo"],
      ["ticketSla", "overdue", "Lewat SLA"],
    ];

    for (const [domain, status, expectedLabel] of cases) {
      const meta = getStatusBadgeMeta(domain, status);
      expect(meta.label).toBe(expectedLabel);
      expect(meta.className).toContain("border");
      expect(meta.className).toContain("bg-");
      expect(meta.className).toContain("text-");
      expect(meta.iconName.length).toBeGreaterThan(0);
    }
  });
});
