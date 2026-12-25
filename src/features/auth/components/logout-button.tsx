"use client";

import { useFormStatus } from "react-dom";
import { SignOut } from "@phosphor-icons/react/ssr";
import { logoutAction } from "@/features/auth/actions";

interface LogoutButtonProps {
  compact?: boolean;
}

function LogoutSubmit({ compact = false }: LogoutButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label="Keluar dari SERAK"
      className={[
        "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 disabled:opacity-60",
        compact ? "min-w-11 px-2.5" : "w-full px-3",
      ].join(" ")}
    >
      <SignOut size={18} weight="regular" aria-hidden="true" />
      {compact ? <span className="sr-only">Keluar</span> : <span>{pending ? "Keluar..." : "Keluar"}</span>}
    </button>
  );
}

export function LogoutButton({ compact = false }: LogoutButtonProps) {
  return (
    <form action={logoutAction} className={compact ? "" : "w-full"}>
      <LogoutSubmit compact={compact} />
    </form>
  );
}
