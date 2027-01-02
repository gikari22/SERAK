"use client";

import { useFormStatus } from "react-dom";
import { ArrowRight } from "@phosphor-icons/react/ssr";
import { DEMO_ROLE_CARDS, type DemoRoleCardItem } from "@/shared/lib/demo";
import { demoLoginAction } from "@/features/auth/actions";

function DemoRoleButton({ item }: { item: DemoRoleCardItem }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="group flex min-h-14 w-full cursor-pointer items-center justify-between gap-2 bg-white px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 disabled:cursor-wait disabled:opacity-65"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-heading text-sm font-bold text-slate-900">
            {item.buttonLabel}
          </span>
          <span className="font-mono text-[11px] font-medium tabular-nums text-slate-500">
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
    <section aria-labelledby="demo-login-heading">
      <h2
        id="demo-login-heading"
        className="label-micro border-b border-slate-200/80 pb-2 text-slate-600"
      >
        Mode Demo · Masuk 1-Klik
      </h2>
      <div className="divide-y divide-slate-200/80 overflow-hidden rounded-lg border border-slate-200/80">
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