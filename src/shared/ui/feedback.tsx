import type { ReactNode } from "react";
import { Tray, WarningCircle } from "@phosphor-icons/react/ssr";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
      <div className="mb-3 text-slate-400" aria-hidden="true">
        {icon ?? <Tray size={36} weight="regular" />}
      </div>
      <h2 className="font-heading text-base font-semibold text-slate-900">
        {title}
      </h2>
      <p className="mt-1.5 max-w-md text-sm text-slate-600">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  action?: ReactNode;
}

export function ErrorState({
  title = "Terjadi kendala",
  message,
  action,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-red-300 bg-red-50 px-6 py-8 text-center"
    >
      <div className="mb-2 text-red-700" aria-hidden="true">
        <WarningCircle size={36} weight="regular" />
      </div>
      <h2 className="font-heading text-base font-semibold text-red-900">
        {title}
      </h2>
      <p className="mt-1 max-w-md text-sm text-red-800">{message}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
