"use client";

import { useState } from "react";
import {
  CheckCircle,
  Package,
  WarningOctagon,
  Wrench,
} from "@phosphor-icons/react/ssr";
import { formatRupiah } from "@/shared/lib/format";
import { Card, CardBody, CardHeader, EmptyState } from "@/shared/ui";
import type { AssetStatusComposition } from "@/features/analytics/types";

type AssetSegmentKey = "tersedia" | "dipinjam" | "terlambat" | "rusak";

const ASSET_SEGMENTS: ReadonlyArray<{
  key: AssetSegmentKey;
  label: string;
  stroke: string;
  badgeClass: string;
  swatchClass: string;
}> = [
  {
    key: "tersedia",
    label: "Tersedia",
    stroke: "#15803D",
    badgeClass: "border-emerald-400 bg-emerald-50 text-emerald-900",
    swatchClass: "bg-[#15803D] border-[#166534]",
  },
  {
    key: "dipinjam",
    label: "Dipinjam",
    stroke: "#0369A1",
    badgeClass: "border-sky-400 bg-sky-50 text-sky-900",
    swatchClass: "bg-[#0369A1] border-[#075985]",
  },
  {
    key: "terlambat",
    label: "Terlambat",
    stroke: "#B91C1C",
    badgeClass: "border-red-400 bg-red-50 text-red-900",
    swatchClass: "bg-[#B91C1C] border-[#991B1B]",
  },
  {
    key: "rusak",
    label: "Aset Rusak",
    stroke: "#9F1239",
    badgeClass: "border-rose-400 bg-rose-50 text-rose-900",
    swatchClass: "bg-[#9F1239] border-[#881337]",
  },
];

function SegmentIcon({ segmentKey }: { segmentKey: AssetSegmentKey }) {
  const props = {
    size: 15,
    weight: "regular" as const,
    "aria-hidden": true,
    className: "shrink-0",
  };
  switch (segmentKey) {
    case "tersedia":
      return <CheckCircle {...props} />;
    case "dipinjam":
      return <Package {...props} />;
    case "terlambat":
      return <WarningOctagon {...props} />;
    case "rusak":
      return <Wrench {...props} />;
  }
}

export function AssetStatusChart({
  composition,
  periodLabel,
}: {
  composition: AssetStatusComposition;
  periodLabel: string;
}) {
  const [focusedSegment, setFocusedSegment] =
    useState<AssetSegmentKey | null>(null);

  const total = composition.totalAssets;
  const inUseCount = composition.dipinjam + composition.terlambat;
  const utilizationPct =
    total > 0 ? Math.round((inUseCount / total) * 100) : 0;

  const radius = 58;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  let cumulativeFraction = 0;
  const arcs = ASSET_SEGMENTS.map((seg) => {
    const count = composition[seg.key];
    const fraction = total > 0 ? count / total : 0;
    const dashLength = Math.max(0, fraction * circumference);
    const dashOffset = -cumulativeFraction * circumference;
    cumulativeFraction += fraction;
    const percent = total > 0 ? Math.round(fraction * 100) : 0;

    return {
      ...seg,
      count,
      percent,
      dashLength,
      dashOffset,
    };
  });

  const activeArc =
    focusedSegment !== null
      ? (arcs.find((a) => a.key === focusedSegment) ?? null)
      : null;

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Package
              size={18}
              weight="regular"
              className="shrink-0 text-teal-700"
              aria-hidden="true"
            />
            <p className="label-micro text-slate-600">
              Grafik 3 · Status Inventaris & Denda
            </p>
          </div>
          <h3 className="mt-1 font-heading text-lg font-semibold text-slate-900">
            Status & Utilisasi Aset
          </h3>
        </div>
        <span className="rounded border border-slate-300 bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-slate-800">
          Utilisasi {utilizationPct}%
        </span>
      </CardHeader>

      <CardBody className="space-y-4">
        {total === 0 ? (
          <EmptyState
            icon={<Package size={36} weight="regular" />}
            title="Belum ada katalog aset terdaftar"
            description="Komposisi status aset dan denda keterlambatan akan tampil otomatis setelah aset terdaftar."
          />
        ) : (
          <>
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[164px_minmax(0,1fr)]">
              {/* SVG Donut Chart */}
              <div className="mx-auto flex w-40 flex-col items-center">
                <svg
                  viewBox="0 0 160 160"
                  role="img"
                  aria-label={`Komposisi ${total} aset: ${composition.tersedia} tersedia, ${composition.dipinjam} dipinjam, ${composition.terlambat} terlambat, ${composition.rusak} rusak`}
                  className="block h-40 w-40"
                >
                  <circle
                    cx={80}
                    cy={80}
                    r={radius}
                    fill="none"
                    stroke="#E8EDEB"
                    strokeWidth={strokeWidth}
                  />
                  <g transform="rotate(-90 80 80)">
                    {arcs.map((arc) => {
                      if (arc.count <= 0) return null;
                      const isHighlighted =
                        focusedSegment === null || focusedSegment === arc.key;
                      return (
                        <circle
                          key={arc.key}
                          cx={80}
                          cy={80}
                          r={radius}
                          fill="none"
                          stroke={arc.stroke}
                          strokeWidth={
                            focusedSegment === arc.key
                              ? strokeWidth + 3
                              : strokeWidth
                          }
                          strokeDasharray={`${arc.dashLength} ${circumference}`}
                          strokeDashoffset={arc.dashOffset}
                          opacity={isHighlighted ? 1 : 0.35}
                          className="cursor-pointer transition-opacity"
                          onMouseEnter={() => setFocusedSegment(arc.key)}
                          onMouseLeave={() => setFocusedSegment(null)}
                          onClick={() =>
                            setFocusedSegment((prev) =>
                              prev === arc.key ? null : arc.key,
                            )
                          }
                        />
                      );
                    })}
                  </g>

                  {/* Center KPI readout */}
                  <text
                    x={80}
                    y={74}
                    textAnchor="middle"
                    fill="#1C2522"
                    fontSize="22"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {activeArc ? activeArc.count : total}
                  </text>
                  <text
                    x={80}
                    y={93}
                    textAnchor="middle"
                    fill="#46544F"
                    fontSize="10.5"
                    fontWeight="600"
                    fontFamily="var(--font-sans)"
                  >
                    {activeArc ? activeArc.label : "Total Unit"}
                  </text>
                </svg>
              </div>

              {/* Interactive status list dengan ikon + teks eksplisit */}
              <ul className="space-y-2">
                {arcs.map((arc) => {
                  const isFocused = focusedSegment === arc.key;
                  return (
                    <li key={arc.key}>
                      <button
                        type="button"
                        onMouseEnter={() => setFocusedSegment(arc.key)}
                        onMouseLeave={() => setFocusedSegment(null)}
                        onFocus={() => setFocusedSegment(arc.key)}
                        onBlur={() => setFocusedSegment(null)}
                        onClick={() =>
                          setFocusedSegment((prev) =>
                            prev === arc.key ? null : arc.key,
                          )
                        }
                        className={[
                          "flex min-h-11 w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700",
                          isFocused
                            ? arc.badgeClass
                            : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50",
                        ].join(" ")}
                      >
                        <span className="inline-flex min-w-0 items-center gap-2 text-xs font-semibold">
                          <span
                            aria-hidden="true"
                            className={`inline-block h-3 w-3 shrink-0 rounded-[2px] border ${arc.swatchClass}`}
                          />
                          <SegmentIcon segmentKey={arc.key} />
                          <span className="truncate">{arc.label}</span>
                        </span>
                        <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-slate-900">
                          {arc.count} unit ({arc.percent}%)
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Ringkasan Nominal Denda Berjalan & Final */}
            <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-3.5 sm:grid-cols-2">
              <div
                className={[
                  "rounded-md border border-l-[3px] px-3.5 py-2.5",
                  composition.runningFineIdr > 0
                    ? "border-red-200 border-l-red-700 bg-red-50/70"
                    : "border-slate-200 border-l-teal-700 bg-slate-50",
                ].join(" ")}
              >
                <p className="label-micro text-slate-700">
                  Denda Berjalan (Aktif)
                </p>
                <p
                  className={[
                    "mt-1 font-mono text-lg font-bold tabular-nums",
                    composition.runningFineIdr > 0
                      ? "text-red-800"
                      : "text-slate-900",
                  ].join(" ")}
                >
                  {formatRupiah(composition.runningFineIdr)}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  <span className="font-mono font-semibold tabular-nums">
                    {composition.overdueLoansCount}
                  </span>{" "}
                  pinjaman melewati jatuh tempo
                </p>
              </div>

              <div className="rounded-md border border-l-[3px] border-slate-200 border-l-slate-600 bg-slate-50 px-3.5 py-2.5">
                <p className="label-micro text-slate-700">
                  Denda Final ({periodLabel})
                </p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
                  {formatRupiah(composition.finalFineIdr)}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  <span className="font-mono font-semibold tabular-nums">
                    {composition.returnedInPeriodCount}
                  </span>{" "}
                  pengembalian terkunci periode ini
                </p>
              </div>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}
