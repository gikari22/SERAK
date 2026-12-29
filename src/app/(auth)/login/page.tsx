import { redirect } from "next/navigation";
import { isDemoMode } from "@/shared/lib/demo";
import { AuthError, ForbiddenError } from "@/shared/lib/errors";
import { requireActiveEmployee } from "@/shared/lib/rbac";
import { DemoLoginPanel } from "@/features/auth/components/demo-login-panel";
import { LoginForm } from "@/features/auth/components/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const demoActive = isDemoMode();
  let destination: string | null = null;

  try {
    await requireActiveEmployee();
    destination = "/dashboard";
  } catch (error) {
    if (error instanceof ForbiddenError && error.code === "PASSWORD_CHANGE_REQUIRED") {
      destination = "/change-password";
    } else if (!(error instanceof AuthError)) {
      destination = null;
    }
  }

  if (destination) {
    redirect(destination);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
          Masuk ke Portal
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Gunakan NIK karyawan atau email kantor Anda.
        </p>
      </div>
      {demoActive ? <DemoLoginPanel /> : null}
      <LoginForm />
      <p className="border-t border-slate-200 pt-4 text-center text-xs text-slate-500">
        Lupa password? Hubungi tim HR / Admin untuk reset akun.
      </p>
    </div>
  );
}
