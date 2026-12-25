"use client";

import { useActionState, useState } from "react";
import { Eye, EyeSlash, SignIn } from "@phosphor-icons/react/ssr";
import { Button, ErrorSummary, FormField, Input } from "@/shared/ui";
import { loginAction } from "@/features/auth/actions";
import type { AuthFormState } from "@/features/auth/types";

const INITIAL_STATE: AuthFormState = {};

export function LoginForm() {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    INITIAL_STATE,
  );
  const [showPassword, setShowPassword] = useState(false);

  const summaryErrors = [
    ...(state.error && !state.fieldErrors
      ? [{ message: state.error }]
      : []),
    ...Object.entries(state.fieldErrors ?? {}).map(([field, message]) => ({
      fieldId: field,
      message,
    })),
  ];

  return (
    <form action={formAction} noValidate className="space-y-4">
      <ErrorSummary title="Gagal masuk" errors={summaryErrors} />

      <FormField
        id="identifier"
        label="NIK atau Email Kantor"
        hint="Contoh: KRY001 atau nama@kantor.co.id"
        required
        error={state.fieldErrors?.identifier}
      >
        <Input
          id="identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          placeholder="Masukkan NIK atau email"
          required
          hasError={Boolean(state.fieldErrors?.identifier)}
          aria-describedby={
            state.fieldErrors?.identifier
              ? "identifier-hint identifier-error"
              : "identifier-hint"
          }
        />
      </FormField>

      <FormField
        id="password"
        label="Password"
        required
        error={state.fieldErrors?.password}
      >
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Masukkan password"
            required
            className="pr-14"
            hasError={Boolean(state.fieldErrors?.password)}
            aria-describedby={
              state.fieldErrors?.password ? "password-error" : undefined
            }
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex min-h-12 min-w-12 cursor-pointer items-center justify-center rounded-r-lg text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            {showPassword ? (
              <EyeSlash size={20} weight="regular" aria-hidden="true" />
            ) : (
              <Eye size={20} weight="regular" aria-hidden="true" />
            )}
          </button>
        </div>
      </FormField>

      <div className="pt-1">
        <Button
          type="submit"
          fullWidth
          isLoading={isPending}
          loadingText="Memeriksa akun..."
        >
          <SignIn size={20} weight="regular" aria-hidden="true" />
          <span>Masuk ke SERAK</span>
        </Button>
      </div>
    </form>
  );
}
