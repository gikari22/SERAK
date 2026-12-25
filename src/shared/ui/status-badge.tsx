import type { ReactNode } from "react";
import {
  ArrowCircleUpRight,
  CheckCircle,
  Clock,
  FileText,
  HourglassMedium,
  MinusCircle,
  Package,
  Prohibit,
  ShieldWarning,
  Snowflake,
  Timer,
  UserMinus,
  Warning,
  WarningOctagon,
  Wrench,
  XCircle,
} from "@phosphor-icons/react/ssr";

export type StatusBadgeDomain =
  | "employment"
  | "approval"
  | "escalation"
  | "asset"
  | "loan"
  | "ticketPriority"
  | "ticketSla";

export interface StatusBadgeMeta {
  label: string;
  className: string;
  iconName: string;
}

const BADGE_MAP: Record<StatusBadgeDomain, Record<string, StatusBadgeMeta>> = {
  employment: {
    active: {
      label: "Aktif",
      className: "border-emerald-300 bg-emerald-100 text-emerald-800",
      iconName: "CheckCircle",
    },
    frozen: {
      label: "Dibekukan",
      className: "border-blue-300 bg-blue-100 text-blue-800",
      iconName: "Snowflake",
    },
    resigned: {
      label: "Resign",
      className: "border-slate-300 bg-slate-100 text-slate-700",
      iconName: "UserMinus",
    },
    terminated: {
      label: "Diberhentikan",
      className: "border-red-300 bg-red-100 text-red-800",
      iconName: "Prohibit",
    },
  },
  approval: {
    draft: {
      label: "Draf",
      className: "border-slate-300 bg-slate-100 text-slate-700",
      iconName: "FileText",
    },
    waiting_lead: {
      label: "Menunggu Atasan",
      className: "border-amber-500 bg-amber-100 text-amber-800",
      iconName: "Clock",
    },
    pending_hr: {
      label: "Menunggu HR",
      className: "border-sky-400 bg-sky-100 text-sky-800",
      iconName: "HourglassMedium",
    },
    approved: {
      label: "Disetujui",
      className: "border-emerald-400 bg-emerald-100 text-emerald-800",
      iconName: "CheckCircle",
    },
    rejected: {
      label: "Ditolak",
      className: "border-red-400 bg-red-100 text-red-800",
      iconName: "XCircle",
    },
    cancelled: {
      label: "Dibatalkan",
      className: "border-slate-300 bg-slate-100 text-slate-600",
      iconName: "MinusCircle",
    },
  },
  escalation: {
    warning: {
      label: "Hampir Lewat Batas",
      className: "border-amber-600 bg-amber-200 text-amber-900",
      iconName: "Warning",
    },
    escalated: {
      label: "Eskalasi ke HR",
      className: "border-orange-400 bg-orange-100 text-orange-900",
      iconName: "ArrowCircleUpRight",
    },
  },
  asset: {
    tersedia: {
      label: "Tersedia",
      className: "border-emerald-400 bg-emerald-100 text-emerald-800",
      iconName: "CheckCircle",
    },
    dipinjam: {
      label: "Dipinjam",
      className: "border-sky-400 bg-sky-100 text-sky-800",
      iconName: "Package",
    },
    rusak: {
      label: "Aset Rusak",
      className: "border-rose-400 bg-rose-100 text-rose-900",
      iconName: "Wrench",
    },
  },
  loan: {
    draft: {
      label: "Draf",
      className: "border-slate-300 bg-slate-100 text-slate-700",
      iconName: "FileText",
    },
    dipinjam: {
      label: "Dipinjam",
      className: "border-sky-400 bg-sky-100 text-sky-800",
      iconName: "Package",
    },
    terlambat: {
      label: "Terlambat",
      className: "border-red-500 bg-red-100 text-red-800",
      iconName: "WarningOctagon",
    },
    dikembalikan: {
      label: "Dikembalikan",
      className: "border-teal-400 bg-teal-100 text-teal-800",
      iconName: "CheckCircle",
    },
    dibatalkan: {
      label: "Dibatalkan",
      className: "border-slate-300 bg-slate-100 text-slate-600",
      iconName: "MinusCircle",
    },
  },
  ticketPriority: {
    low: {
      label: "Rendah",
      className: "border-slate-300 bg-slate-100 text-slate-700",
      iconName: "MinusCircle",
    },
    medium: {
      label: "Normal",
      className: "border-sky-300 bg-sky-100 text-sky-800",
      iconName: "Clock",
    },
    high: {
      label: "Tinggi",
      className: "border-orange-400 bg-orange-100 text-orange-900",
      iconName: "Warning",
    },
    urgent: {
      label: "Darurat",
      className: "border-red-500 bg-red-100 text-red-900",
      iconName: "WarningOctagon",
    },
  },
  ticketSla: {
    on_track: {
      label: "Dalam SLA",
      className: "border-emerald-300 bg-emerald-100 text-emerald-800",
      iconName: "Timer",
    },
    warning: {
      label: "Segera Jatuh Tempo",
      className: "border-amber-500 bg-amber-100 text-amber-900",
      iconName: "Warning",
    },
    overdue: {
      label: "Lewat SLA",
      className: "border-red-800 bg-red-700 text-white",
      iconName: "ShieldWarning",
    },
  },
};

export function getStatusBadgeMeta(
  domain: StatusBadgeDomain,
  status: string,
): StatusBadgeMeta {
  return (
    BADGE_MAP[domain][status] ?? {
      label: status,
      className: "border-slate-300 bg-slate-100 text-slate-700",
      iconName: "FileText",
    }
  );
}

function renderStatusIcon(iconName: string): ReactNode {
  const iconProps = {
    size: 14,
    weight: "regular" as const,
    "aria-hidden": true,
    className: "shrink-0",
  };

  switch (iconName) {
    case "CheckCircle":
      return <CheckCircle {...iconProps} />;
    case "Snowflake":
      return <Snowflake {...iconProps} />;
    case "UserMinus":
      return <UserMinus {...iconProps} />;
    case "Prohibit":
      return <Prohibit {...iconProps} />;
    case "Clock":
      return <Clock {...iconProps} />;
    case "HourglassMedium":
      return <HourglassMedium {...iconProps} />;
    case "XCircle":
      return <XCircle {...iconProps} />;
    case "MinusCircle":
      return <MinusCircle {...iconProps} />;
    case "Warning":
      return <Warning {...iconProps} />;
    case "ArrowCircleUpRight":
      return <ArrowCircleUpRight {...iconProps} />;
    case "Package":
      return <Package {...iconProps} />;
    case "Wrench":
      return <Wrench {...iconProps} />;
    case "WarningOctagon":
      return <WarningOctagon {...iconProps} />;
    case "Timer":
      return <Timer {...iconProps} />;
    case "ShieldWarning":
      return <ShieldWarning {...iconProps} />;
    default:
      return <FileText {...iconProps} />;
  }
}

export interface StatusBadgeProps {
  domain: StatusBadgeDomain;
  status: string;
  labelOverride?: string;
  className?: string;
}

export function StatusBadge({
  domain,
  status,
  labelOverride,
  className = "",
}: StatusBadgeProps) {
  const meta = getStatusBadgeMeta(domain, status);
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-semibold leading-none",
        meta.className,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {renderStatusIcon(meta.iconName)}
      <span>{labelOverride ?? meta.label}</span>
    </span>
  );
}
