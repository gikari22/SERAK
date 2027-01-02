import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ValidationError } from "@/shared/lib/errors";

const { getDbSpy } = vi.hoisted(() => ({
  getDbSpy: vi.fn(() => {
    throw new Error("DB connection must not be opened in DEMO_MODE=true");
  }),
}));

vi.mock("@/db", () => ({
  getDb: getDbSpy,
}));

import { listAssetCatalog } from "@/features/assets/queries";
import {
  assignInventoryAssetSchema,
  createAssetSchema,
} from "@/features/assets/schemas";
import { assertAssetBorrowable } from "@/features/assets/service";
import {
  getEmployeeDetailWithHistory,
  getEmployeeOffboardingClearance,
} from "@/features/employees/queries";
import {
  DEMO_ACCOUNTS,
  DEMO_ASSETS,
  getDemoEmployeeOffboardingClearance,
} from "@/shared/lib/demo";

describe("v1.4 Inventaris Permanen, Aset Fasilitas & Clearance Resign", () => {
  const originalDemoMode = process.env.DEMO_MODE;
  const originalPublicDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE;

  beforeEach(() => {
    getDbSpy.mockClear();
    process.env.DEMO_MODE = "true";
    process.env.NEXT_PUBLIC_DEMO_MODE = "true";
  });

  afterEach(() => {
    process.env.DEMO_MODE = originalDemoMode;
    process.env.NEXT_PUBLIC_DEMO_MODE = originalPublicDemoMode;
  });

  describe("Anti-Borrow Guard untuk aset inventaris permanen", () => {
    it("menolak borrowAsset untuk aset dengan allocationMode === 'inventaris'", () => {
      expect(() =>
        assertAssetBorrowable({
          allocationMode: "inventaris",
          status: "tersedia",
        }),
      ).toThrow(ValidationError);

      expect(() =>
        assertAssetBorrowable({
          allocationMode: "inventaris",
          status: "tersedia",
        }),
      ).toThrow(/inventaris permanen tidak dapat diajukan pinjam/i);
    });

    it("mengizinkan aset peminjaman pool yang berstatus tersedia", () => {
      expect(() =>
        assertAssetBorrowable({
          allocationMode: "peminjaman",
          status: "tersedia",
        }),
      ).not.toThrow();
    });

    it("menolak aset peminjaman pool yang sedang dipinjam atau rusak", () => {
      expect(() =>
        assertAssetBorrowable({
          allocationMode: "peminjaman",
          status: "dipinjam",
        }),
      ).toThrow(/sedang dipinjam/i);

      expect(() =>
        assertAssetBorrowable({
          allocationMode: "peminjaman",
          status: "rusak",
        }),
      ).toThrow(/rusak/i);
    });
  });

  describe("Validasi schema PIC & mode inventaris", () => {
    it("menolak pengisian PIC Karyawan dan PIC Divisi secara bersamaan", () => {
      const res = createAssetSchema.safeParse({
        code: "INV-TEST-01",
        name: "Laptop Uji",
        allocationMode: "inventaris",
        assignedEmployeeId: DEMO_ACCOUNTS.employee.id,
        ownerDepartmentId: DEMO_ACCOUNTS.employee.departmentId,
      });
      expect(res.success).toBe(false);
    });

    it("mewajibkan assignedEmployeeId saat picType === 'employee' dan ownerDepartmentId saat picType === 'department'", () => {
      const invalidEmp = assignInventoryAssetSchema.safeParse({
        assetId: DEMO_ASSETS[0].id,
        picType: "employee",
        assignedEmployeeId: null,
      });
      expect(invalidEmp.success).toBe(false);

      const invalidDept = assignInventoryAssetSchema.safeParse({
        assetId: DEMO_ASSETS[0].id,
        picType: "department",
        ownerDepartmentId: null,
      });
      expect(invalidDept.success).toBe(false);

      const validPull = assignInventoryAssetSchema.safeParse({
        assetId: DEMO_ASSETS[0].id,
        picType: "unassigned",
        location: "Gudang Utama",
      });
      expect(validPull.success).toBe(true);
    });
  });

  describe("Perhitungan Clearance Resign (PIC Karyawan vs PIC Divisi)", () => {
    it("memasukkan aset inventaris PIC Karyawan & pinjaman aktif milik KRY001, serta mengecualikan aset PIC Divisi WH", () => {
      const kry001Id = DEMO_ACCOUNTS.employee.id;
      const clearance = getDemoEmployeeOffboardingClearance(kry001Id);

      // KRY001 memiliki 2 inventaris permanen (INV-IT-001 & INV-GA-001)
      const permanentCodes = clearance.permanentAssets.map((a) => a.code);
      expect(permanentCodes).toContain("INV-IT-001");
      expect(permanentCodes).toContain("INV-GA-001");

      // Aset PIC Divisi WH (INV-WH-001) & HRGA (INV-GA-002) TIDAK boleh masuk clearance perorangan
      expect(permanentCodes).not.toContain("INV-WH-001");
      expect(permanentCodes).not.toContain("INV-GA-002");
      expect(permanentCodes).not.toContain("INV-IT-002");

      // KRY001 juga memiliki pinjaman aktif/terlambat (AST-IT-001)
      expect(clearance.activeLoans.length).toBeGreaterThanOrEqual(1);
      expect(clearance.activeLoans.some((l) => l.assetCode === "AST-IT-001")).toBe(
        true,
      );

      expect(clearance.totalClearanceItems).toBe(
        clearance.permanentAssets.length +
          clearance.activeLoans.length +
          clearance.activeSubscriptionSeats.length,
      );
    });

    it("mengecualikan aset PIC Divisi WH dari clearance resign milik Lead WH (SPV001)", () => {
      const spv001Id = DEMO_ACCOUNTS.lead.id;
      const clearance = getDemoEmployeeOffboardingClearance(spv001Id);

      // INV-WH-001 adalah PIC Divisi WH (Lead: SPV001), bukan milik pribadi SPV001
      const permanentCodes = clearance.permanentAssets.map((a) => a.code);
      expect(permanentCodes).not.toContain("INV-WH-001");
    });
  });

  describe("Kompatibilitas DEMO_MODE=true (0 koneksi database Neon)", () => {
    it("listAssetCatalog, getEmployeeOffboardingClearance, dan getEmployeeDetailWithHistory berjalan tanpa memanggil getDb()", async () => {
      const catalog = await listAssetCatalog();
      const inventoryAssets = catalog.filter(
        (item) => item.allocationMode === "inventaris",
      );
      expect(inventoryAssets.length).toBeGreaterThanOrEqual(4);

      const whFacility = inventoryAssets.find((a) => a.code === "INV-WH-001");
      expect(whFacility?.ownerDepartmentCode).toBe("WH");
      expect(whFacility?.departmentLeadName).toBe("Supervisor Gudang");
      expect(whFacility?.assignedEmployeeId).toBeNull();

      const clearance = await getEmployeeOffboardingClearance(
        DEMO_ACCOUNTS.employee.id,
      );
      expect(clearance.permanentAssets.length).toBe(2);

      const detail = await getEmployeeDetailWithHistory(
        DEMO_ACCOUNTS.employee.id,
      );
      expect(detail).not.toBeNull();
      expect(detail?.clearance.permanentAssets.length).toBe(2);

      expect(getDbSpy).not.toHaveBeenCalled();
    });
  });
});
