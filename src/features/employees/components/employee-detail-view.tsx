"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Key,
  PencilSimple,
  Prohibit,
  UserCheck,
} from "@phosphor-icons/react/ssr";
import {
  CONTRACT_TYPE_LABELS,
  type EmploymentContractType,
} from "@/shared/constants/defaults";
import type { UserRole } from "@/shared/constants/roles";
import { formatDateWib, formatRupiah, ROLE_LABELS } from "@/shared/lib/format";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ResponsiveDataList,
  StatusBadge,
} from "@/shared/ui";
import { EmployeeFormModal } from "@/features/employees/components/employee-form-modal";
import { OffboardingModal } from "@/features/employees/components/offboarding-modal";
import { RehireModal } from "@/features/employees/components/rehire-modal";
import { ResetPasswordModal } from "@/features/employees/components/reset-password-modal";
import type {
  ApproverOption,
  DepartmentOption,
  EmployeeDetailBundle,
} from "@/features/employees/types";

const CONTRACT_BADGE_STYLE: Record<EmploymentContractType, string> = {
  harian_lepas: "border-amber-400 bg-amber-50 text-amber-900",
  pkwt: "border-sky-400 bg-sky-50 text-sky-900",
  pkwtt: "border-emerald-400 bg-emerald-50 text-emerald-900",
};

export function EmployeeDetailView({
  actorId,
  actorRole,
  detail,
  departments,
  approvers,
}: {
  actorId: string;
  actorRole: UserRole;
  detail: EmployeeDetailBundle;
  departments: DepartmentOption[];
  approvers: ApproverOption[];
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [offboardOpen, setOffboardOpen] = useState(false);
  const [rehireOpen, setRehireOpen] = useState(false);

  const { employee, histories, workload, trackRecord } = detail;
  const canManageTarget = actorRole === "admin" || employee.role !== "admin";
  const isSelf = actorId === employee.id;
  const replacementCandidates = approvers.filter((a) => a.id !== employee.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/hr/employees"
            className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-teal-700 hover:underline"
          >
            <ArrowLeft size={16} weight="regular" aria-hidden="true" />
            <span>Kembali ke Daftar Karyawan</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
              {employee.fullName}
            </h1>
            <StatusBadge domain="employment" status={employee.status} />
            <span
              className={[
                "inline-flex items-center whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold leading-none",
                CONTRACT_BADGE_STYLE[employee.contractType],
              ].join(" ")}
            >
              {CONTRACT_TYPE_LABELS[employee.contractType]}
            </span>
          </div>
          <p className="mt-1 font-mono text-sm text-slate-600">
            {employee.nik} · {ROLE_LABELS[employee.role]} ·{" "}
            {employee.departmentName} ({employee.departmentCode})
          </p>
        </div>

        {canManageTarget ? (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setEditOpen(true)}
            >
              <PencilSimple size={16} weight="regular" aria-hidden="true" />
              <span>Edit</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setResetOpen(true)}
            >
              <Key size={16} weight="regular" aria-hidden="true" />
              <span>Reset Password</span>
            </Button>
            {employee.status === "active" && !isSelf ? (
              <Button
                size="sm"
                variant="danger"
                onClick={() => setOffboardOpen(true)}
              >
                <Prohibit size={16} weight="regular" aria-hidden="true" />
                <span>Bekukan / Offboard</span>
              </Button>
            ) : employee.status !== "active" ? (
              <Button size="sm" onClick={() => setRehireOpen(true)}>
                <UserCheck size={16} weight="regular" aria-hidden="true" />
                <span>
                  {employee.status === "frozen"
                    ? "Aktifkan Kembali"
                    : "Rehire (Periode Baru)"}
                </span>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Ringkasan Track Record */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardBody>
            <p className="text-xs font-semibold uppercase text-slate-500">
              Total Pinjam Aset
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
              {trackRecord.totalAssetLoans}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-semibold uppercase text-slate-500">
              Terlambat / Denda
            </p>
            <p className="mt-1 font-mono text-xl font-bold text-red-700">
              {trackRecord.lateAssetLoansCount}x
            </p>
            <p className="font-mono text-xs text-slate-600">
              {formatRupiah(trackRecord.totalFineAmount)}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-semibold uppercase text-slate-500">
              Total Pengajuan HR
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
              {trackRecord.totalHrRequests}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <p className="text-xs font-semibold uppercase text-slate-500">
              Tiket Dilaporkan
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
              {trackRecord.totalTicketsReported}
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Profil & Catatan HR */}
      <Card>
        <CardHeader>
          <h2 className="font-heading text-lg font-semibold text-slate-900">
            Informasi Profil & Arsip HR (Privat)
          </h2>
        </CardHeader>
        <CardBody>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-slate-500">Email Kantor</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {employee.email ?? "Login via NIK (tanpa email)"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">No. Telepon</dt>
              <dd className="mt-0.5 font-mono text-slate-900">
                {employee.phone ?? "-"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Atasan Langsung</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {employee.managerName ?? "Belum ditetapkan"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Jenis Kontrak</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {CONTRACT_TYPE_LABELS[employee.contractType]}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Tanggal Masuk Saat Ini</dt>
              <dd className="mt-0.5 font-mono text-slate-900">
                {formatDateWib(employee.currentJoinDate)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Rekomendasi Rehire</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {employee.rehireEligible ?? "-"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Status Ganti Password</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {employee.mustChangePassword
                  ? "Wajib ganti password saat login"
                  : "Sudah diperbarui"}
              </dd>
            </div>
            {employee.exitReason ? (
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-slate-500">Alasan Keluar / Freeze</dt>
                <dd className="mt-0.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-800">
                  {employee.exitReason}
                </dd>
              </div>
            ) : null}
            {employee.hrNotes ? (
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-slate-500">Catatan Internal HR</dt>
                <dd className="mt-0.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-800">
                  {employee.hrNotes}
                </dd>
              </div>
            ) : null}
          </dl>
        </CardBody>
      </Card>

      {/* Riwayat Periode Kerja */}
      <Card>
        <CardHeader>
          <h2 className="font-heading text-lg font-semibold text-slate-900">
            Riwayat Periode Kerja
          </h2>
        </CardHeader>
        <CardBody>
          <ResponsiveDataList
            items={histories}
            keyExtractor={(h) => h.id}
            emptyState={
              <EmptyState
                title="Belum ada catatan periode kerja"
                description="Periode kerja tercatat otomatis saat karyawan dibuat atau di-rehire."
              />
            }
            columns={[
              {
                key: "period",
                header: "Periode",
                render: (h) => (
                  <span className="font-mono font-semibold">#{h.periodNo}</span>
                ),
              },
              {
                key: "dept",
                header: "Departemen & Jabatan",
                render: (h) => (
                  <div>
                    <p className="font-medium text-slate-900">
                      {h.departmentName} ({h.departmentCode})
                    </p>
                    <p className="text-xs text-slate-500">{h.jobTitle ?? "-"}</p>
                  </div>
                ),
              },
              {
                key: "dates",
                header: "Masa Kerja",
                render: (h) => (
                  <span className="font-mono text-xs text-slate-700">
                    {formatDateWib(h.joinDate)} –{" "}
                    {h.endDate ? formatDateWib(h.endDate) : "Sekarang"}
                  </span>
                ),
              },
              {
                key: "exit",
                header: "Status Akhir",
                render: (h) =>
                  h.exitType ? (
                    <StatusBadge domain="employment" status={h.exitType} />
                  ) : (
                    <StatusBadge domain="employment" status="active" />
                  ),
              },
            ]}
            renderMobileCard={(h) => (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold">
                    Periode #{h.periodNo}
                  </span>
                  {h.exitType ? (
                    <StatusBadge domain="employment" status={h.exitType} />
                  ) : (
                    <StatusBadge domain="employment" status="active" />
                  )}
                </div>
                <p className="mt-1 font-medium text-slate-900">
                  {h.departmentName} · {h.jobTitle ?? "-"}
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-600">
                  {formatDateWib(h.joinDate)} –{" "}
                  {h.endDate ? formatDateWib(h.endDate) : "Sekarang"}
                </p>
              </div>
            )}
          />
        </CardBody>
      </Card>

      <EmployeeFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        actorRole={actorRole}
        departments={departments}
        approvers={approvers}
        editing={employee}
      />
      <ResetPasswordModal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        employeeId={employee.id}
        employeeName={employee.fullName}
        employeeNik={employee.nik}
      />
      <OffboardingModal
        open={offboardOpen}
        onClose={() => setOffboardOpen(false)}
        employeeId={employee.id}
        employeeName={employee.fullName}
        workload={workload}
        replacementCandidates={replacementCandidates}
      />
      <RehireModal
        open={rehireOpen}
        onClose={() => setRehireOpen(false)}
        employeeId={employee.id}
        employeeName={employee.fullName}
        currentStatus={employee.status}
        currentDepartmentId={employee.departmentId}
        rehireEligible={employee.rehireEligible}
        departments={departments}
      />
    </div>
  );
}
