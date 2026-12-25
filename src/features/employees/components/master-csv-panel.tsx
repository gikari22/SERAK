"use client";

import { useState, useTransition } from "react";
import { DownloadSimple, FileCsv, UploadSimple } from "@phosphor-icons/react/ssr";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorSummary,
  Select,
} from "@/shared/ui";
import {
  commitCsvImportAction,
  previewCsvImportAction,
} from "@/features/employees/actions";
import type { CsvPreviewResult } from "@/features/employees/types";

const DEPARTMENT_TEMPLATE =
  "code,name,erp_department_id\nFIN,Finance & Accounting,ERP-FIN\n";
const EMPLOYEE_TEMPLATE =
  "nik,full_name,email,phone,department_code,role,current_join_date,job_title,erp_employee_id\nKRY010,Contoh Karyawan,,081234567890,WH,employee,2026-12-01,Operator Gudang,ERP-010\n";

export function MasterCsvPanel() {
  const [kind, setKind] = useState<"employees" | "departments">("employees");
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<CsvPreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function downloadTemplate(targetKind: "employees" | "departments") {
    const content =
      targetKind === "departments" ? DEPARTMENT_TEMPLATE : EMPLOYEE_TEMPLATE;
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `template-${targetKind}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPreview(null);
    setError(null);
    setSuccess(null);
    if (!file) {
      setCsvText("");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result ?? ""));
    };
    reader.readAsText(file, "utf-8");
  }

  function handlePreview() {
    if (!csvText.trim()) {
      setError("Pilih file CSV terlebih dahulu.");
      return;
    }
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await previewCsvImportAction(kind, csvText);
      if (res.ok) {
        setPreview(res.preview);
      } else {
        setError(res.error);
      }
    });
  }

  function handleCommit() {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await commitCsvImportAction(kind, csvText);
      if (res.success) {
        setSuccess(res.success);
        setPreview(null);
        setCsvText("");
      } else {
        setError(res.error ?? "Import gagal.");
      }
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileCsv
            size={22}
            weight="regular"
            className="text-teal-700"
            aria-hidden="true"
          />
          <div>
            <h2 className="font-heading text-lg font-semibold text-slate-900">
              Import & Export Master CSV (ERP-Ready)
            </h2>
            <p className="text-sm text-slate-600">
              Setiap export CSV otomatis tercatat di audit log untuk keamanan
              data.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/exports/master?kind=employees"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-400 bg-white px-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <DownloadSimple size={18} weight="regular" aria-hidden="true" />
            <span>Export Karyawan</span>
          </a>
          <a
            href="/api/exports/master?kind=departments"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-400 bg-white px-3.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <DownloadSimple size={18} weight="regular" aria-hidden="true" />
            <span>Export Departemen</span>
          </a>
        </div>
      </CardHeader>
      <CardBody className="space-y-4">
        {error ? <ErrorSummary errors={[{ message: error }]} /> : null}
        {success ? (
          <div
            role="status"
            className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            {success}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
          <div className="space-y-1.5 md:col-span-4">
            <label
              htmlFor="csv-kind"
              className="block text-sm font-semibold text-slate-800"
            >
              Jenis Master Data
            </label>
            <Select
              id="csv-kind"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as "employees" | "departments");
                setPreview(null);
              }}
            >
              <option value="employees">Master Karyawan</option>
              <option value="departments">Master Departemen</option>
            </Select>
          </div>

          <div className="space-y-1.5 md:col-span-5">
            <label
              htmlFor="csv-file"
              className="block text-sm font-semibold text-slate-800"
            >
              Upload File CSV
            </label>
            <input
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="block min-h-12 w-full cursor-pointer rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-teal-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-teal-800 hover:file:bg-teal-100"
            />
          </div>

          <div className="flex flex-wrap gap-2 md:col-span-3 md:justify-end">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => downloadTemplate(kind)}
            >
              Template
            </Button>
            <Button
              size="sm"
              isLoading={isPending}
              loadingText="Memvalidasi..."
              onClick={handlePreview}
            >
              <UploadSimple size={16} weight="regular" aria-hidden="true" />
              <span>Cek Preview</span>
            </Button>
          </div>
        </div>

        {preview ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900">
                Hasil Validasi Preview: {preview.validCount} valid dari{" "}
                {preview.totalRows} baris ({preview.errors.length} error)
              </p>
              <Button
                size="sm"
                disabled={preview.errors.length > 0 || preview.validCount === 0}
                isLoading={isPending}
                loadingText="Mengimpor..."
                onClick={handleCommit}
              >
                Eksekusi Import ({preview.validCount} baris)
              </Button>
            </div>

            {preview.errors.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-red-200 bg-white">
                <table className="w-full text-sm">
                  <thead className="bg-red-50 text-xs font-semibold uppercase text-red-900">
                    <tr>
                      <th className="px-3 py-2 text-left">Baris</th>
                      <th className="px-3 py-2 text-left">Kode / NIK</th>
                      <th className="px-3 py-2 text-left">Keterangan Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-red-100">
                    {preview.errors.map((rowErr, idx) => (
                      <tr key={`${rowErr.lineNumber}-${idx}`}>
                        <td className="px-3 py-2 font-mono">{rowErr.lineNumber}</td>
                        <td className="px-3 py-2 font-mono">{rowErr.identifier}</td>
                        <td className="px-3 py-2 text-red-800">{rowErr.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
