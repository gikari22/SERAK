"use server";

import {
  cookies as nextCookies,
  headers as nextHeaders,
} from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/shared/lib/auth";
import { logAudit } from "@/shared/lib/audit";
import {
  DEMO_ROLE_COOKIE,
  DEMO_SIMULATED_ACTION_MESSAGE,
  getDemoCookieOptions,
  isDemoMode,
  parseDemoRole,
} from "@/shared/lib/demo";
import { AppError } from "@/shared/lib/errors";
import { requireActiveEmployee, revokeEmployeeSessions } from "@/shared/lib/rbac";
import { findAuthAccountByIdentifier } from "@/features/auth/queries";
import { changePasswordSchema, loginSchema } from "@/features/auth/schemas";
import {
  changeEmployeePassword,
  loginWithNikOrEmail,
} from "@/features/auth/service";
import type { AuthFormState } from "@/features/auth/types";

function extractRequestMeta(requestHeaders: Headers) {
  const forwarded = requestHeaders.get("x-forwarded-for");
  const ipAddress = forwarded ? (forwarded.split(",")[0]?.trim() ?? null) : null;
  const userAgent = requestHeaders.get("user-agent");
  return { ipAddress, userAgent };
}

export async function demoLoginAction(formData: FormData): Promise<void> {
  if (!isDemoMode()) {
    redirect("/login");
  }

  const role = parseDemoRole(String(formData.get("role") ?? ""));
  if (!role) {
    redirect("/login");
  }

  const cookieStore = await nextCookies();
  cookieStore.set(DEMO_ROLE_COOKIE, role, getDemoCookieOptions());
  redirect("/dashboard");
}

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const identifier = String(formData.get("identifier") ?? "");
  const password = String(formData.get("password") ?? "");

  if (isDemoMode()) {
    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "identifier");
        if (!fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      return {
        error: "Mohon lengkapi NIK/email dan password Anda",
        fieldErrors,
      };
    }

    return {
      error:
        "[Mode Demo] Login password dinonaktifkan agar tidak menggunakan database. Silakan pilih akun pada panel Mode Demo — Masuk 1-Klik di atas.",
    };
  }

  const requestHeaders = await nextHeaders();
  const meta = extractRequestMeta(requestHeaders);

  let redirectTo: "/dashboard" | "/change-password" | null = null;
  let failure: AuthFormState | null = null;

  try {
    const result = await loginWithNikOrEmail(
      {
        identifier,
        password,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      {
        findAccountByIdentifier: findAuthAccountByIdentifier,
        createSession: async (authUserEmail, rawPassword) => {
          await getAuth().api.signInEmail({
            body: { email: authUserEmail, password: rawPassword },
            headers: requestHeaders,
          });
        },
        revokeSessions: (authUserId) => revokeEmployeeSessions(authUserId),
        writeAudit: (entry) => logAudit(entry),
      },
    );

    if (result.ok) {
      redirectTo = result.redirectTo;
    } else {
      failure = {
        error: result.error,
        fieldErrors: result.fieldErrors,
      };
    }
  } catch (error) {
    console.error("Login error:", error);
    failure = {
      error: "Terjadi kesalahan sistem saat login. Silakan coba lagi.",
    };
  }

  if (redirectTo) {
    redirect(redirectTo);
  }

  return failure ?? { error: "Gagal login" };
}

export async function changePasswordAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (isDemoMode()) {
    try {
      await requireActiveEmployee({ allowMustChangePassword: true });
      const parsed = changePasswordSchema.safeParse({
        currentPassword: String(formData.get("currentPassword") ?? ""),
        newPassword: String(formData.get("newPassword") ?? ""),
        confirmPassword: String(formData.get("confirmPassword") ?? ""),
      });

      if (!parsed.success) {
        const fieldErrors: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? "newPassword");
          if (!fieldErrors[key]) {
            fieldErrors[key] = issue.message;
          }
        }
        return {
          error: "Mohon periksa kembali isian password Anda",
          fieldErrors,
        };
      }

      return {
        ok: true,
        message: DEMO_SIMULATED_ACTION_MESSAGE,
      };
    } catch (error) {
      if (error instanceof AppError) {
        return { error: error.message };
      }
      return { error: "Gagal mengganti password. Silakan coba lagi." };
    }
  }

  const requestHeaders = await nextHeaders();
  const meta = extractRequestMeta(requestHeaders);
  let shouldRedirect = false;
  let failure: AuthFormState | null = null;

  try {
    const actor = await requireActiveEmployee({
      allowMustChangePassword: true,
      headers: requestHeaders,
    });
    const sessionData = await getAuth().api.getSession({
      headers: requestHeaders,
    });

    const result = await changeEmployeePassword({
      actor,
      currentPassword: String(formData.get("currentPassword") ?? ""),
      newPassword: String(formData.get("newPassword") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
      currentSessionId: sessionData?.session?.id ?? null,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    if (result.ok) {
      shouldRedirect = true;
    } else {
      failure = { error: result.error, fieldErrors: result.fieldErrors };
    }
  } catch (error) {
    if (error instanceof AppError) {
      failure = { error: error.message };
    } else {
      console.error("Change password error:", error);
      failure = { error: "Gagal mengganti password. Silakan coba lagi." };
    }
  }

  if (shouldRedirect) {
    redirect("/dashboard");
  }

  return failure ?? { error: "Gagal mengganti password" };
}

export async function logoutAction(): Promise<void> {
  if (isDemoMode()) {
    const cookieStore = await nextCookies();
    cookieStore.delete(DEMO_ROLE_COOKIE);
    redirect("/login");
  }

  const requestHeaders = await nextHeaders();
  const meta = extractRequestMeta(requestHeaders);

  try {
    const sessionData = await getAuth().api.getSession({
      headers: requestHeaders,
    });
    if (sessionData?.user?.id) {
      const actor = await requireActiveEmployee({
        allowMustChangePassword: true,
        headers: requestHeaders,
      }).catch(() => null);

      await getAuth().api.signOut({ headers: requestHeaders });
      await logAudit({
        actorEmployeeId: actor?.id ?? null,
        actorRole: actor?.role ?? null,
        action: "AUTH_LOGOUT",
        entityType: "employees",
        entityId: actor?.id ?? null,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }
  } catch (error) {
    console.error("Logout error:", error);
  }

  redirect("/login");
}
