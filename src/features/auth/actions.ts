"use server";

import { headers as nextHeaders } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/shared/lib/auth";
import { logAudit } from "@/shared/lib/audit";
import { AppError } from "@/shared/lib/errors";
import { requireActiveEmployee, revokeEmployeeSessions } from "@/shared/lib/rbac";
import { findAuthAccountByIdentifier } from "@/features/auth/queries";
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

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const identifier = String(formData.get("identifier") ?? "");
  const password = String(formData.get("password") ?? "");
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
