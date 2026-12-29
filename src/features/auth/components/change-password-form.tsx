"use client";

import { useActionState, useState } from "react";
import { Eye, EyeSlash, Key } from "@phosphor-icons/react/ssr";
import { Button, ErrorSummary, FormField, Input } from "@/shared/ui";
import { changePasswordAction } from "@/features/auth/actions";
import type { AuthFormState } from "@/features/auth/types";

const INITIAL_STATE: AuthFormState = {};

export function ChangePasswordForm() {
  const [state, formAction, isPending] = useActionState(
    changePasswordAction,
    INITIAL_STATE,
  );
  const [showPasswords, setShowPasswords] = useState(false);

  const summaryErrors = [
    ...(state.error && !state.fieldErrors ? [{ message: state.error }] : []),
    ...Object.entries(state.fieldErrors ?? {}).map(([field, message]) => ({
      fieldId: field,
      message,
    })),
  ];

  const inputType = showPasswords ? "text" : "password";

  return (
    <form action={formAction} noValidate className="space-y-4">
      <ErrorSummary
        title="Gagal mengganti password"
        errors={summaryErrors}
      />
      {state.message ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          {state.message}
        </div>
      ) : null}

      <FormField
        id="currentPassword"
        label="Password Saat Ini"
        required
        error={state.fieldErrors?.currentPassword}
      >
        <Input
          id="currentPassword"
          name="currentPassword"
          type={inputType}
          autoComplete="current-password"
          required
          hasError={Boolean(state.fieldErrors?.currentPassword)}
          aria-describedby={
            state.fieldErrors?.currentPassword
              ? "currentPassword-error"
              : undefined
          }
        />
      </FormField>

      <FormField
        id="newPassword"
        label="Password Baru"
        hint="Minimal 8 karakter, wajib kombinasi huruf dan angka"
        required
        error={state.fieldErrors?.newPassword}
      >
        <Input
          id="newPassword"
          name="newPassword"
          type={inputType}
          autoComplete="new-password"
          required
          hasError={Boolean(state.fieldErrors?.newPassword)}
          aria-describedby={
            state.fieldErrors?.newPassword
              ? "newPassword-hint newPassword-error"
              : "newPassword-hint"
          }
        />
      </FormField>

      <FormField
        id="confirmPassword"
        label="Ulangi Password Baru"
        required
        error={state.fieldErrors?.confirmPassword}
      >
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type={inputType}
          autoComplete="new-password"
          required
          hasError={Boolean(state.fieldErrors?.confirmPassword)}
          aria-describedby={
            state.fieldErrors?.confirmPassword
              ? "confirmPassword-error"
              : undefined
          }
        />
      </FormField>

      <div className="flex items-center">
        <button
          type="button"
          onClick={() => setShowPasswords((prev) => !prev)}
          aria-pressed={showPasswords}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
        >
          {showPasswords ? (
            <EyeSlash size={18} weight="regular" aria-hidden="true" />
          ) : (
            <Eye size={18} weight="regular" aria-hidden="true" />
          )}
          <span>{showPasswords ? "Sembunyikan password" : "Tampilkan password"}</span>
        </button>
      </div>

      <Button
        type="submit"
        fullWidth
        isLoading={isPending}
        loadingText="Menyimpan password..."
      >
        <Key size={20} weight="regular" aria-hidden="true" />
        <span>Simpan Password Baru</span>
      </Button>
    </form>
  );
}
