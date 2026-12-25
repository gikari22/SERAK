import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-teal-700 font-heading text-lg font-bold text-white">
            S
          </div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
            SERAK
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Sistem E-Report All Karyawan
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
