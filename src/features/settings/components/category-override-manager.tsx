"use client";

import { useActionState, useState, useTransition } from "react";
import { ArrowCounterClockwise, PencilSimple, Plus } from "@phosphor-icons/react/ssr";
import { formatRupiah } from "@/shared/lib/format";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorSummary,
  FormField,
  Input,
  Modal,
  ResponsiveDataList,
  Select,
} from "@/shared/ui";
import type { DepartmentOption } from "@/features/employees/types";
import {
  resetAssetCategoryOverrideAction,
  saveAssetCategoryOverrideAction,
} from "@/features/settings/actions";
import type {
  AssetCategoryRecord,
  SettingsActionState,
} from "@/features/settings/types";

const INITIAL_STATE: SettingsActionState = {};

export function CategoryOverrideManager({
  categories,
  departments = [],
}: {
  categories: AssetCategoryRecord[];
  departments?: DepartmentOption[];
}) {
  const [editing, setEditing] = useState<AssetCategoryRecord | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<SettingsActionState>({});
  const [isResetting, startReset] = useTransition();

  const [state, formAction, isPending] = useActionState(
    async (prev: SettingsActionState, formData: FormData) => {
      const result = await saveAssetCategoryOverrideAction(prev, formData);
      if (result.success) {
        setIsModalOpen(false);
        setEditing(null);
        setFeedback({ success: result.success });
      }
      return result;
    },
    INITIAL_STATE,
  );

  function openCreate() {
    setEditing(null);
    setFeedback({});
    setIsModalOpen(true);
  }

  function openEdit(item: AssetCategoryRecord) {
    setEditing(item);
    setFeedback({});
    setIsModalOpen(true);
  }

  function handleReset(item: AssetCategoryRecord) {
    startReset(async () => {
      const result = await resetAssetCategoryOverrideAction(item.id, item.name);
      setFeedback(result);
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold text-slate-900">
            Override Kebijakan per Kategori Aset
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Kosongkan field override agar kategori otomatis mengikuti default
            global.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus size={18} weight="regular" aria-hidden="true" />
          <span>Tambah Kategori</span>
        </Button>
      </CardHeader>
      <CardBody className="space-y-4">
        {feedback.success ? (
          <div
            role="status"
            className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            {feedback.success}
          </div>
        ) : null}
        {feedback.error ? (
          <ErrorSummary errors={[{ message: feedback.error }]} />
        ) : null}

        <ResponsiveDataList
          items={categories}
          keyExtractor={(item) => item.id}
          emptyState={
            <EmptyState
              title="Belum ada kategori aset"
              description="Tambahkan kategori aset (mis. Laptop, Alat Berat, Scanner) untuk mengatur override kebijakan bila diperlukan."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus size={18} weight="regular" aria-hidden="true" />
                  <span>Tambah Kategori Pertama</span>
                </Button>
              }
            />
          }
          columns={[
            {
              key: "name",
              header: "Kategori",
              render: (item) => (
                <span className="font-semibold text-slate-900">{item.name}</span>
              ),
            },
            {
              key: "fine",
              header: "Override Denda / Hari",
              align: "right",
              render: (item) =>
                item.dailyFineOverride !== null ? (
                  <span className="font-mono font-medium text-teal-800">
                    {formatRupiah(item.dailyFineOverride)}
                  </span>
                ) : (
                  <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                    Default Global
                  </span>
                ),
            },
            {
              key: "maxDays",
              header: "Override Maks. Hari",
              align: "right",
              render: (item) =>
                item.maxLoanDaysOverride !== null ? (
                  <span className="font-mono font-medium text-teal-800">
                    {item.maxLoanDaysOverride} hari
                  </span>
                ) : (
                  <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                    Default Global
                  </span>
                ),
            },
            {
              key: "grace",
              header: "Override Tenggang",
              align: "right",
              render: (item) =>
                item.gracePeriodDaysOverride !== null ? (
                  <span className="font-mono font-medium text-teal-800">
                    {item.gracePeriodDaysOverride} hari
                  </span>
                ) : (
                  <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                    Default Global
                  </span>
                ),
            },
            {
              key: "maintenanceDept",
              header: "Divisi Maintenance",
              render: (item) =>
                item.maintenanceDepartmentName ? (
                  <span className="rounded-md border border-teal-300 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-900">
                    {item.maintenanceDepartmentCode ?? ""} —{" "}
                    {item.maintenanceDepartmentName}
                  </span>
                ) : (
                  <span className="text-xs text-slate-500">Belum diatur</span>
                ),
            },
            {
              key: "actions",
              header: "Aksi",
              align: "right",
              render: (item) => (
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openEdit(item)}
                  >
                    <PencilSimple size={16} weight="regular" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isResetting}
                    onClick={() => handleReset(item)}
                    title="Reset ke default global"
                  >
                    <ArrowCounterClockwise
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                    />
                    <span>Reset</span>
                  </Button>
                </div>
              ),
            },
          ]}
          renderMobileCard={(item) => (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-base font-semibold text-slate-900">
                {item.name}
              </p>
              <dl className="mt-2 space-y-1 text-sm text-slate-700">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Denda/hari</dt>
                  <dd className="font-mono font-medium">
                    {item.dailyFineOverride !== null
                      ? formatRupiah(item.dailyFineOverride)
                      : "Default Global"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Maks. pinjam</dt>
                  <dd className="font-mono font-medium">
                    {item.maxLoanDaysOverride !== null
                      ? `${item.maxLoanDaysOverride} hari`
                      : "Default Global"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Masa tenggang</dt>
                  <dd className="font-mono font-medium">
                    {item.gracePeriodDaysOverride !== null
                      ? `${item.gracePeriodDaysOverride} hari`
                      : "Default Global"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Divisi maintenance</dt>
                  <dd className="text-right font-medium text-teal-900">
                    {item.maintenanceDepartmentCode
                      ? `${item.maintenanceDepartmentCode} — ${item.maintenanceDepartmentName}`
                      : "Belum diatur"}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                <Button
                  size="sm"
                  variant="secondary"
                  fullWidth
                  onClick={() => openEdit(item)}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={isResetting}
                  onClick={() => handleReset(item)}
                >
                  Reset
                </Button>
              </div>
            </div>
          )}
        />
      </CardBody>

      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? "Edit Override Kategori" : "Tambah Kategori Aset"}
        description="Kosongkan kolom override bila ingin mengikuti pengaturan global."
      >
        <form action={formAction} noValidate className="space-y-4">
          <ErrorSummary errors={state.error ? [{ message: state.error }] : []} />
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}

          <FormField id="catName" label="Nama Kategori" required>
            <Input
              id="catName"
              name="name"
              defaultValue={editing?.name ?? ""}
              placeholder="Contoh: Alat Berat Gudang"
              required
            />
          </FormField>

          <FormField
            id="catFine"
            label="Override Tarif Denda / Hari (Rp)"
            hint="Kosongkan untuk ikut default global"
          >
            <Input
              id="catFine"
              name="dailyFineOverride"
              type="number"
              inputMode="numeric"
              min={0}
              defaultValue={
                editing?.dailyFineOverride !== null &&
                editing?.dailyFineOverride !== undefined
                  ? Number(editing.dailyFineOverride)
                  : ""
              }
              className="font-mono"
            />
          </FormField>

          <FormField
            id="catMaxDays"
            label="Override Maks. Hari Pinjam"
            hint="Kosongkan untuk ikut default global"
          >
            <Input
              id="catMaxDays"
              name="maxLoanDaysOverride"
              type="number"
              inputMode="numeric"
              min={1}
              max={90}
              defaultValue={editing?.maxLoanDaysOverride ?? ""}
              className="font-mono"
            />
          </FormField>

          <FormField
            id="catGrace"
            label="Override Masa Tenggang (hari)"
            hint="Kosongkan untuk ikut default global"
          >
            <Input
              id="catGrace"
              name="gracePeriodDaysOverride"
              type="number"
              inputMode="numeric"
              min={0}
              max={30}
              defaultValue={editing?.gracePeriodDaysOverride ?? ""}
              className="font-mono"
            />
          </FormField>

          <FormField
            id="catMaintDept"
            label="Divisi Maintenance Default"
            hint="Tujuan tiket perbaikan otomatis untuk aset dalam kategori ini"
          >
            <Select
              id="catMaintDept"
              name="maintenanceDepartmentId"
              defaultValue={editing?.maintenanceDepartmentId ?? ""}
            >
              <option value="">-- Belum diatur --</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.code} — {dept.name}
                </option>
              ))}
            </Select>
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              isLoading={isPending}
              loadingText="Menyimpan..."
            >
              Simpan
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
