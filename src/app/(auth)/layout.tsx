import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Brand panel: top band on mobile, 42% left column on desktop */}
      <aside className="bg-blueprint relative flex flex-col bg-teal-700 text-white lg:w-[42%] lg:min-h-screen lg:justify-between lg:px-12 lg:py-12">
        <div className="flex items-center gap-3 px-5 py-4 lg:p-0">
          <div
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-white/40 font-heading text-base font-bold lg:h-11 lg:w-11 lg:text-lg"
          >
            S
          </div>
          <div>
            <p className="font-heading text-xl font-bold leading-none tracking-[0.22em] lg:text-3xl">
              SERAK
            </p>
            <p className="mt-1 text-xs text-teal-100 lg:hidden">
              Sistem E-Report All Karyawan
            </p>
          </div>
        </div>

        <div className="hidden lg:block">
          <p className="label-micro text-teal-300">Portal Operasional</p>
          <h2 className="mt-3 max-w-sm font-heading text-3xl font-semibold leading-tight">
            Satu pintu untuk aset, cuti, dan tiket antar divisi.
          </h2>
          <p className="mt-4 max-w-sm text-base text-teal-100">
            Ajukan, setujui, dan lacak pekerjaan harian tanpa kertas, langsung
            dari lapangan.
          </p>
        </div>

        <dl className="hidden grid-cols-2 gap-x-6 gap-y-3 border-t border-white/15 pt-5 text-sm lg:grid">
          <div>
            <dt className="label-micro text-teal-300">Sistem</dt>
            <dd className="mt-0.5 font-semibold">E-Report All Karyawan</dd>
          </div>
          <div>
            <dt className="label-micro text-teal-300">Zona Waktu</dt>
            <dd className="mt-0.5 font-mono tabular-nums">Asia/Jakarta · WIB</dd>
          </div>
          <div>
            <dt className="label-micro text-teal-300">Akses</dt>
            <dd className="mt-0.5 font-semibold">Karyawan Terdaftar</dd>
          </div>
          <div>
            <dt className="label-micro text-teal-300">Dukungan</dt>
            <dd className="mt-0.5 font-semibold">HR / Admin IT</dd>
          </div>
        </dl>
      </aside>

      {/* Form panel */}
      <main className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8 lg:px-12">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
