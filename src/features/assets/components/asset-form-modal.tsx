"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Button,
  ErrorSummary,
  FormField,
  Input,
  Modal,
  Select,
  Textarea,
  type ErrorSummaryItem,
} from "@/shared/ui";
import type {
  AssetCatalogItem,
  AssetCategoryRecord,
  AssetStatus,
} from "@/features/assets/types";

export interface AssetFormModalProps {
  open: boolean;
  onClose: () => void;
  categories: readonly AssetCategoryRecord[];
  editing: AssetCatalogItem | null;
  onSaveAsset: (payload: {
    id?: string;
    code: string;
    name: string;
    categoryId: string;
    status: AssetStatus;
    conditionNote: string;
  }) => void;
}

export function AssetFormModal({
  open,
  onClose,
  categories,
  editing,
  onSaveAsset,
}: AssetFormModalProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [status, setStatus] = useState<AssetStatus>("tersedia");
  const [conditionNote, setConditionNote] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (editing) {
      setCode(editing.code);
      setName(editing.name);
      setCategoryId(editing.categoryId);
      setStatus(editing.status);
      setConditionNote(editing.conditionNote ?? "");
    } else {
      setCode("");
      setName("");
      setCategoryId(categories[0]?.id ?? "");
      setStatus("tersedia");
      setConditionNote("");
    }
    setFieldErrors({});
    setSummaryErrors([]);
  }, [open, editing, categories]);

  const isCurrentlyBorrowed = editing?.status === "dipinjam";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: ErrorSummaryItem[] = [];

    if (code.trim().length < 3) {
      const msg = "Kode aset ERP wajib diisi minimal 3 karakter.";
      nextFieldErrors.code = msg;
      nextSummary.push({ fieldId: "asset-code", message: msg });
    }

    if (name.trim().length < 3) {
      const msg = "Nama aset wajib diisi minimal 3 karakter.";
      nextFieldErrors.name = msg;
      nextSummary.push({ fieldId: "asset-name", message: msg });
    }

    if (!categoryId) {
      const msg = "Pilih kategori aset terlebih dahulu.";
      nextFieldErrors.categoryId = msg;
      nextSummary.push({ fieldId: "asset-category", message: msg });
    }

    if (status === "rusak" && conditionNote.trim().length < 5) {
      const msg =
        "Isi catatan kondisi kerusakan minimal 5 karakter untuk aset rusak.";
      nextFieldErrors.conditionNote = msg;
      nextSummary.push({ fieldId: "asset-condition", message: msg });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);
    if (nextSummary.length > 0) {
      return;
    }

    // TODO: connect to Server Action
    onSaveAsset({
      id: editing?.id,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      categoryId,
      status: isCurrentlyBorrowed ? "dipinjam" : status,
      conditionNote: conditionNote.trim(),
    });
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit Aset (${editing.code})` : "Tambah Aset Baru"}
      description="Gunakan kode unik yang selaras dengan master aset ERP."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <ErrorSummary errors={summaryErrors} />

        <FormField
          id="asset-code"
          label="Kode Aset ERP"
          hint="Contoh: AST-IT-004 atau AST-WH-012"
          required
          error={fieldErrors.code}
        >
          <Input
            id="asset-code"
            value={code}
            hasError={Boolean(fieldErrors.code)}
            onChange={(e) => setCode(e.target.value)}
            placeholder="AST-IT-004"
            className="font-mono uppercase"
            required
          />
        </FormField>

        <FormField
          id="asset-name"
          label="Nama Aset"
          required
          error={fieldErrors.name}
        >
          <Input
            id="asset-name"
            value={name}
            hasError={Boolean(fieldErrors.name)}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Barcode Scanner Honeywell 1472g"
            required
          />
        </FormField>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="asset-category"
            label="Kategori Aset"
            required
            error={fieldErrors.categoryId}
          >
            <Select
              id="asset-category"
              value={categoryId}
              hasError={Boolean(fieldErrors.categoryId)}
              onChange={(e) => setCategoryId(e.target.value)}
              required
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="asset-status"
            label="Status Aset"
            hint={
              isCurrentlyBorrowed
                ? "Aset sedang dipinjam; tidak dapat ditandai rusak."
                : undefined
            }
          >
            <Select
              id="asset-status"
              value={status}
              disabled={isCurrentlyBorrowed}
              onChange={(e) => setStatus(e.target.value as AssetStatus)}
            >
              <option value="tersedia">Tersedia</option>
              {isCurrentlyBorrowed ? (
                <option value="dipinjam">Dipinjam</option>
              ) : null}
              <option value="rusak">Aset Rusak</option>
            </Select>
          </FormField>
        </div>

        <FormField
          id="asset-condition"
          label="Catatan Kondisi"
          hint="Kelengkapan aksesoris atau detail kerusakan bila ada."
          required={status === "rusak"}
          error={fieldErrors.conditionNote}
        >
          <Textarea
            id="asset-condition"
            value={conditionNote}
            hasError={Boolean(fieldErrors.conditionNote)}
            onChange={(e) => setConditionNote(e.target.value)}
            placeholder="Contoh: Kondisi baik, lengkap dengan charger dan tas."
            rows={3}
          />
        </FormField>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit">
            {editing ? "Simpan Perubahan" : "Simpan Aset Baru"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
