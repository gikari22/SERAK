"use client";

import { useFormStatus } from "react-dom";
import { ArrowRight, Flask } from "@phosphor-icons/react/ssr";
import { DEMO_ROLE_CARDS, type DemoRoleCardItem } from "@/shared/lib/demo";
import { demoLoginAction } from "@/features/auth/actions";

function DemoRoleButton({ item }: { item: DemoRoleCardItem }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="group flex min-h-14 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-teal-200 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-teal-700 hover:bg-teal-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 disabled:cursor-wait disabled:opacity-65"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-heading text-sm font-bold text-slate-900">
            {item.buttonLabel}
          </span>
          <span className="rounded-xs border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
            {item.nik} · {item.departmentCode}
          </span>
        </div>
        <p className="mt-0.5 truncate text-xs text-slate-600">
          {pending ? "Membuka sesi demo..." : item.summary}
        </p>
      </div>
      <ArrowRight
        size={16}
        weight="bold"
        aria-hidden="true"
        className="shrink-0 text-teal-700 transition-transform group-hover:translate-x-0.5"
      />
    </button>
  );
}

export function DemoLoginPanel() {
  return (
    <section
      aria-labelledby="demo-login-heading"
      className="rounded-xl border border-l-[3px] border-teal-300 border-l-teal-700 bg-teal-50/50 p-4"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-teal-700 text-white">
          <Flask size={16} weight="fill" aria-hidden="true" />
        </span>
        <div>
          <h2
            id="demo-login-heading"
            className="font-heading text-sm font-bold text-slate-900"
          >
            Mode Demo — Masuk 1-Klik
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
            Pilih peran untuk mencoba alur SERAK secara instan tanpa password
            dan tanpa koneksi database.
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2">
        {DEMO_ROLE_CARDS.map((card) => (
          <form key={card.role} action={demoLoginAction}>
            <input type="hidden" name="role" value={card.role} />
            <DemoRoleButton item={card} />
          </form>
        ))}
      </div>
    </section>
  );
}
