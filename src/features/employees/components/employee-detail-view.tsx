"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle,
  ClipboardText,
  CloudCheck,
  EnvelopeSimple,
  Key,
  MapPin,
  Package,
  PencilSimple,
  Prohibit,
  UserCheck,
} from "@phosphor-icons/react/ssr";
import {
  CONTRACT_TYPE_LABELS,
  type EmploymentContractType,
} from "@/shared/constants/defaults";
import type { UserRole } from "@/shared/constants/roles";
import { isDemoMode } from "@/shared/lib/demo";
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
import { RecordChatter } from "@/features/chatter/components/record-chatter";
import { useEnabledModules } from "@/features/feature-flags/context";
import { EmployeeFormModal } from "@/features/employees/components/employee-form-modal";
import { OffboardingModal } from "@/features/employees/components/offboarding-modal";
import { RehireModal } from "@/features/employees/components/rehire-modal";
import { ResetPasswordModal } from "@/features/employees/components/reset-password-modal";
import type {
  ApproverOption,
  DepartmentOption,
  EmployeeDetailBundle,
} from "@/features/employees/types";
import { revokeEmployeeSubscriptionSeatsAction } from "@/features/subscriptions/actions";

const CONTRACT_BADGE_STYLE: Record<EmploymentContractType, string> = {
  harian_lepas: "border-amber-200 bg-amber-50 text-amber-800",
  pkwt: "border-sky-200 bg-sky-50 text-sky-800",
  pkwtt: "border-indigo-200 bg-indigo-50 text-indigo-800",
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
  const router = useRouter();
  const { chatter: chatterEnabled } = useEnabledModules();
  const [editOpen, setEditOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [offboardOpen, setOffboardOpen] = useState(false);
  const [rehireOpen, setRehireOpen] = useState(false);
  const [currentEmployee, setCurrentEmployee] = useState(detail.employee);
  const [activeSaasSeats, setActiveSaasSeats] = useState(
    detail.clearance.activeSubscriptionSeats,
  );
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isRevokingSeats, startRevokingSeats] = useTransition();

  useEffect(() => {
    setCurrentEmployee(detail.employee);
  }, [detail.employee]);

  useEffect(() => {
    setActiveSaasSeats(detail.clearance.activeSubscriptionSeats);
  }, [detail.clearance.activeSubscriptionSeats]);

  function handleRevokeAllSaasSeats() {
    setErrorBanner(null);
    setFeedbackBanner(null);
    startRevokingSeats(async () => {
      const res = await revokeEmployeeSubscriptionSeatsAction(
        detail.employee.id,
        "Dicabut 1-klik dari halaman detail karyawan (Resign Clearance)",
      );
      if (!res.ok) {
        setErrorBanner(res.error);
        return;
      }
      setActiveSaasSeats([]);
      setFeedbackBanner(res.message);
      if (!isDemoMode()) {
        router.refresh();
      }
    });
  }

  function handleDemoUpdateEmployee(formData: FormData, message: string) {
    const deptId = String(formData.get("departmentId") ?? "");
    const dept = departments.find((d) => d.id === deptId);
    const mgrId = String(formData.get("managerId") ?? "").trim() || null;
    const mgr = mgrId ? approvers.find((a) => a.id === mgrId) : null;
    const rawEmail = String(formData.get("email") ?? "").trim();
    const rawPhone = String(formData.get("phone") ?? "").trim();
    const rawErp = String(formData.get("erpEmployeeId") ?? "").trim();
    const rawHrNotes = String(formData.get("hrNotes") ?? "").trim();
    const rawRole = String(formData.get("role") ?? currentEmployee.role) as UserRole;
    const rawContract = String(
      formData.get("contractType") ?? currentEmployee.contractType,
    ) as EmploymentContractType;

    setCurrentEmployee((prev) => ({
      ...prev,
      erpEmployeeId: rawErp || null,
      fullName: String(formData.get("fullName") ?? prev.fullName).trim(),
      email: rawEmail ? rawEmail.toLowerCase() : null,
      phone: rawPhone || null,
      departmentId: deptId || prev.departmentId,
      departmentCode: dept?.code ?? prev.departmentCode,
      departmentName: dept?.name ?? prev.departmentName,
      managerId: mgrId,
      managerName: mgr?.fullName ?? null,
      role: rawRole,
      contractType: rawContract,
      hrNotes: rawHrNotes || null,
    }));
    setFeedbackBanner(message);
  }

  const { histories, workload, trackRecord } = detail;
  const clearance = {
    ...detail.clearance,
    activeSubscriptionSeats: activeSaasSeats,
    totalClearanceItems:
      detail.clearance.permanentAssets.length +
      detail.clearance.activeLoans.length +
      activeSaasSeats.length,
  };
  const employee = currentEmployee;
  const canManageTarget = actorRole === "admin" || employee.role !== "admin";
  const isSelf = actorId === employee.id;
  const replacementCandidates = approvers.filter((a) => a.id !== employee.id);

  return (
    <div className="space-y-6">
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

      {errorBanner ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-l-[3px] border-red-300 border-l-red-700 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <span>{errorBanner}</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setErrorBanner(null)}
          >
            Tutup
          </Button>
        </div>
      ) : null}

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

      {/* Inventaris Permanen & Clearance Aset */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardText
                size={20}
                weight="regular"
                aria-hidden="true"
                className="text-teal-700"
              />
              <h2 className="font-heading text-lg font-semibold text-slate-900">
                Clearance Aset, Inventaris & Lisensi SaaS
              </h2>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-slate-600">
              {clearance.permanentAssets.length} inventaris ·{" "}
              {clearance.activeLoans.length} pinjaman aktif ·{" "}
              {clearance.activeSubscriptionSeats.length} seat SaaS
            </span>
          </div>
        </CardHeader>
        <CardBody>
          {clearance.totalClearanceItems === 0 ? (
            <p className="text-sm text-slate-600">
              Tidak ada inventaris permanen (PIC Karyawan), pinjaman aset pool,
              maupun lisensi SaaS aktif yang sedang dipegang.
            </p>
          ) : (
            <div className="space-y-4">
              {clearance.permanentAssets.length > 0 ? (
                <div className="space-y-2">
                  <p className="label-micro text-slate-600">
                    Inventaris Permanen di Tangan Karyawan
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {clearance.permanentAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className="rounded-lg border border-l-[3px] border-slate-200 border-l-teal-700 bg-slate-50 p-3 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-teal-800">
                            {asset.code}
                          </span>
                          <span className="text-xs font-medium text-slate-600">
                            {asset.categoryName}
                          </span>
                        </div>
                        <p className="mt-1 font-semibold text-slate-900">
                          {asset.name}
                        </p>
                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                          <MapPin
                            size={14}
                            weight="regular"
                            aria-hidden="true"
                          />
                          <span>{asset.location ?? "Lokasi belum dicatat"}</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {clearance.activeLoans.length > 0 ? (
                <div className="space-y-2">
                  <p className="label-micro text-red-700">
                    Pinjaman Aset Pool Aktif / Terlambat
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {clearance.activeLoans.map((loan) => (
                      <div
                        key={loan.id}
                        className="rounded-lg border border-l-[3px] border-red-200 border-l-red-700 bg-red-50/60 p-3 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-red-800">
                            {loan.loanNo}
                          </span>
                          <StatusBadge domain="loan" status={loan.status} />
                        </div>
                        <p className="mt-1 font-semibold text-slate-900">
                          <Package
                            size={14}
                            weight="regular"
                            aria-hidden="true"
                            className="mr-1 inline"
                          />
                          {loan.assetName}{" "}
                          <span className="font-mono text-xs text-slate-600">
                            ({loan.assetCode})
                          </span>
                        </p>
                        <p className="mt-1 font-mono text-xs text-slate-700">
                          Jatuh tempo: {formatDateWib(loan.dateDue)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {clearance.activeSubscriptionSeats.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="label-micro text-teal-800">
                      Lisensi & Akun SaaS Aktif (
                      {clearance.activeSubscriptionSeats.length})
                    </p>
                    {canManageTarget ? (
                      <Button
                        size="sm"
                        variant="danger"
                        isLoading={isRevokingSeats}
                        loadingText="Mencabut..."
                        onClick={handleRevokeAllSaasSeats}
                      >
                        <Prohibit
                          size={15}
                          weight="regular"
                          aria-hidden="true"
                        />
                        <span>Cabut Semua Seat SaaS</span>
                      </Button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {clearance.activeSubscriptionSeats.map((seat) => (
                      <div
                        key={seat.id}
                        className="rounded-lg border border-l-[3px] border-slate-200 border-l-teal-700 bg-slate-50 p-3 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                            <CloudCheck
                              size={15}
                              weight="regular"
                              aria-hidden="true"
                              className="shrink-0 text-teal-700"
                            />
                            {seat.subscriptionName}
                          </span>
                          <span className="text-xs font-medium text-slate-600">
                            {seat.vendor}
                          </span>
                        </div>
                        <p className="mt-1 flex items-center gap-1 font-mono text-xs text-slate-700">
                          <EnvelopeSimple
                            size={13}
                            weight="regular"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {seat.accountEmail ?? "Akun terhubung ke NIK"}
                          </span>
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          Sejak {formatDateWib(seat.assignedAt.slice(0, 10))}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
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

      {/* Activity Log & Record Chatter Karyawan */}
      {chatterEnabled ? (
        <Card>
          <CardBody>
            <RecordChatter
              entityType="employee"
              entityId={employee.id}
              actorRole={actorRole}
            />
          </CardBody>
        </Card>
      ) : null}

      <EmployeeFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        actorRole={actorRole}
        departments={departments}
        approvers={approvers}
        editing={employee}
        onDemoSuccess={handleDemoUpdateEmployee}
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
        clearance={clearance}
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
