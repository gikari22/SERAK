"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle, MagnifyingGlass, Plus } from "@phosphor-icons/react/ssr";
import {
  CONTRACT_TYPE_LABELS,
  type EmploymentContractType,
} from "@/shared/constants/defaults";
import type { EmploymentStatus, UserRole } from "@/shared/constants/roles";
import { ROLE_LABELS } from "@/shared/lib/format";
import {
  Button,
  EmptyState,
  Input,
  ResponsiveDataList,
  Select,
  StatusBadge,
} from "@/shared/ui";
import { EmployeeFormModal } from "@/features/employees/components/employee-form-modal";
import type {
  ApproverOption,
  DepartmentOption,
  EmployeeListItem,
} from "@/features/employees/types";

const STATUS_ACCENT: Record<string, string> = {
  active: "border-l-emerald-700",
  frozen: "border-l-blue-700",
  resigned: "border-l-slate-400",
  terminated: "border-l-red-700",
};

const CONTRACT_BADGE_STYLE: Record<EmploymentContractType, string> = {
  harian_lepas: "border-amber-200 bg-amber-50 text-amber-800",
  pkwt: "border-sky-200 bg-sky-50 text-sky-800",
  pkwtt: "border-indigo-200 bg-indigo-50 text-indigo-800",
};

function ContractBadge({ contractType }: { contractType: EmploymentContractType }) {
  return (
    <span
      className={[
        "inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-none",
        CONTRACT_BADGE_STYLE[contractType],
      ].join(" ")}
    >
      {CONTRACT_TYPE_LABELS[contractType]}
    </span>
  );
}

export function EmployeeDirectory({
  actorRole,
  employees,
  departments,
  approvers,
  initialSearch,
  initialStatus,
  initialDepartmentId,
}: {
  actorRole: UserRole;
  employees: EmployeeListItem[];
  departments: DepartmentOption[];
  approvers: ApproverOption[];
  initialSearch: string;
  initialStatus: EmploymentStatus | "all";
  initialDepartmentId: string;
}) {
  const router = useRouter();
  const [employeeList, setEmployeeList] =
    useState<EmployeeListItem[]>(employees);
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState<string>(initialStatus);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  useEffect(() => {
    setEmployeeList(employees);
  }, [employees]);

  function handleDemoCreateEmployee(formData: FormData, message: string) {
    const deptId = String(formData.get("departmentId") ?? "");
    const dept = departments.find((d) => d.id === deptId);
    const mgrId = String(formData.get("managerId") ?? "").trim() || null;
    const mgr = mgrId ? approvers.find((a) => a.id === mgrId) : null;
    const rawEmail = String(formData.get("email") ?? "").trim();
    const rawPhone = String(formData.get("phone") ?? "").trim();
    const rawRole = String(formData.get("role") ?? "employee") as UserRole;
    const rawContract = String(
      formData.get("contractType") ?? "pkwt",
    ) as EmploymentContractType;

    const newEmployee: EmployeeListItem = {
      id: `demo-emp-${Date.now()}`,
      nik: String(formData.get("nik") ?? "").trim().toUpperCase(),
      fullName: String(formData.get("fullName") ?? "").trim(),
      email: rawEmail ? rawEmail.toLowerCase() : null,
      phone: rawPhone || null,
      departmentId: deptId,
      departmentCode: dept?.code ?? "-",
      departmentName: dept?.name ?? "-",
      managerId: mgrId,
      managerName: mgr?.fullName ?? null,
      role: rawRole,
      status: "active",
      contractType: rawContract,
      mustChangePassword: true,
      rehireEligible: null,
      currentJoinDate:
        String(formData.get("currentJoinDate") ?? "").trim() ||
        new Date().toISOString().slice(0, 10),
      exitDate: null,
    };

    setEmployeeList((prev) => [newEmployee, ...prev]);
    setFeedbackBanner(message);
  }

  function applyFilters(next?: {
    search?: string;
    status?: string;
    departmentId?: string;
  }) {
    const params = new URLSearchParams();
    const s = next?.search ?? search;
    const st = next?.status ?? status;
    const d = next?.departmentId ?? departmentId;
    if (s.trim()) params.set("search", s.trim());
    if (st && st !== "all") params.set("status", st);
    if (d && d !== "all") params.set("departmentId", d);
    const qs = params.toString();
    router.push(qs ? `/hr/employees?${qs}` : "/hr/employees");
  }

  return (
    <div className="space-y-4">
      {feedbackBanner ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-[3px] border-emerald-300 border-l-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle
              size={18}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 text-emerald-700"
            />
            <span>{feedbackBanner}</span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setFeedbackBanner(null)}
          >
            Tutup
          </Button>
        </div>
      ) : null}

      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 md:flex-row md:items-end">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyFilters();
          }}
          className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <div>
            <label htmlFor="emp-search" className="sr-only">
              Cari NIK, nama, atau email
            </label>
            <div className="relative">
              <MagnifyingGlass
                size={18}
                weight="regular"
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <Input
                id="emp-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari NIK, nama, email..."
                className="pl-10"
              />
            </div>
          </div>

          <Select
            aria-label="Filter status karyawan"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              applyFilters({ status: e.target.value });
            }}
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="frozen">Dibekukan</option>
            <option value="resigned">Resign</option>
            <option value="terminated">Diberhentikan</option>
          </Select>

          <Select
            aria-label="Filter departemen"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              applyFilters({ departmentId: e.target.value });
            }}
          >
            <option value="all">Semua Departemen</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name} ({dept.code})
              </option>
            ))}
          </Select>
        </form>

        <Button
          onClick={() => setIsCreateOpen(true)}
          className="shrink-0"
        >
          <Plus size={18} weight="regular" aria-hidden="true" />
          <span>Tambah Karyawan</span>
        </Button>
      </div>

      {/* Directory List */}
      <ResponsiveDataList
        items={employeeList}
        keyExtractor={(item) => item.id}
        emptyState={
          <EmptyState
            title="Tidak ada karyawan yang cocok"
            description="Ubah kata kunci pencarian/filter atau tambahkan karyawan baru."
            action={
              <Button size="sm" onClick={() => setIsCreateOpen(true)}>
                <Plus size={18} weight="regular" aria-hidden="true" />
                <span>Tambah Karyawan</span>
              </Button>
            }
          />
        }
        columns={[
          {
            key: "nik",
            header: "NIK",
            render: (item) => (
              <span className="font-mono font-medium text-slate-900">
                {item.nik}
              </span>
            ),
          },
          {
            key: "name",
            header: "Nama & Kontak",
            render: (item) => (
              <div>
                <p className="font-semibold text-slate-900">{item.fullName}</p>
                <p className="text-xs text-slate-500">
                  {item.email ?? "Login via NIK (tanpa email)"}
                </p>
              </div>
            ),
          },
          {
            key: "dept",
            header: "Departemen / Role",
            render: (item) => (
              <div>
                <p className="text-slate-900">
                  {item.departmentName} ({item.departmentCode})
                </p>
                <p className="text-xs text-slate-500">
                  {ROLE_LABELS[item.role]}
                </p>
              </div>
            ),
          },
          {
            key: "contract",
            header: "Kontrak",
            render: (item) => (
              <ContractBadge contractType={item.contractType} />
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (item) => (
              <StatusBadge domain="employment" status={item.status} />
            ),
          },
          {
            key: "action",
            header: "Aksi",
            align: "right",
            render: (item) => (
              <Link
                href={`/hr/employees/${item.id}`}
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-400 bg-white px-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                Kelola
              </Link>
            ),
          },
        ]}
        renderMobileCard={(item) => (
          <div
            className={`rounded-lg border border-l-[3px] border-slate-200 bg-white p-4 ${STATUS_ACCENT[item.status] ?? "border-l-slate-400"}`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-600">
                {item.nik}
              </span>
              <StatusBadge domain="employment" status={item.status} />
            </div>
            <p className="mt-1.5 text-base font-semibold text-slate-900">
              {item.fullName}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span>
                {item.departmentName} · {ROLE_LABELS[item.role]}
              </span>
              <ContractBadge contractType={item.contractType} />
            </div>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <Link
                href={`/hr/employees/${item.id}`}
                className="flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-400 bg-white text-sm font-semibold text-slate-900 hover:bg-slate-50"
              >
                Lihat Detail & Kelola
              </Link>
            </div>
          </div>
        )}
      />

      <EmployeeFormModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        actorRole={actorRole}
        departments={departments}
        approvers={approvers}
        onDemoSuccess={handleDemoCreateEmployee}
      />
    </div>
  );
}
