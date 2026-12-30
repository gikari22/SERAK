"use client";

import { useMemo, useState } from "react";
import { CalendarBlank } from "@phosphor-icons/react/ssr";
import { formatDateWib } from "@/shared/lib/format";
import { Card, CardBody, CardHeader, EmptyState } from "@/shared/ui";
import type { HrRequestTrendPoint } from "@/features/analytics/types";

type TrendViewMode = "stacked" | "grouped";

const SERIES_META = [
  {
    key: "cuti" as const,
    code: "CUTI",
    label: "Cuti",
    fill: "#0E3B2C",
    swatchClass: "bg-[#0E3B2C] border-[#09291E]",
  },
  {
    key: "spl" as const,
    code: "SPL",
    label: "Lembur",
    fill: "#B45309",
    swatchClass: "bg-[#B45309] border-[#92400E]",
  },
  {
    key: "izin" as const,
    code: "IZIN",
    label: "Izin",
    fill: "#0369A1",
    swatchClass: "bg-[#0369A1] border-[#075985]",
  },
  {
    key: "abs" as const,
    code: "ABS",
    label: "Koreksi Absen",
    fill: "#46544F",
    swatchClass: "bg-[#46544F] border-[#35413D]",
  },
] as const;

export function HrRequestTrendChart({
  data,
}: {
  data: readonly HrRequestTrendPoint[];
}) {
  const [mode, setMode] = useState<TrendViewMode>("stacked");
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    Math.max(0, data.length - 1),
  );

  const safeActiveIdx =
    data.length === 0 ? 0 : Math.min(activeIndex, data.length - 1);
  const activePoint = data[safeActiveIdx] ?? null;

  const totalSixPeriods = useMemo(
    () => data.reduce((acc, item) => acc + item.total, 0),
    [data],
  );

  const yMax = useMemo(() => {
    if (data.length === 0) return 4;
    if (mode === "stacked") {
      const peak = Math.max(...data.map((d) => d.total), 1);
      return Math.max(4, Math.ceil(peak / 2) * 2);
    }
    const peakSingle = Math.max(
      ...data.flatMap((d) => [d.cuti, d.spl, d.izin, d.abs]),
      1,
    );
    return Math.max(4, Math.ceil(peakSingle / 2) * 2);
  }, [data, mode]);

  const yTicks = useMemo(() => {
    const step = yMax / 4;
    return [0, step, step * 2, step * 3, yMax];
  }, [yMax]);

  const svgWidth = 540;
  const svgHeight = 224;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 36;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;
  const slotWidth = data.length > 0 ? plotWidth / data.length : plotWidth;

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CalendarBlank
              size={18}
              weight="regular"
              className="shrink-0 text-teal-700"
              aria-hidden="true"
            />
            <p className="label-micro text-slate-600">
              Grafik 1 · 6 Periode Cut-Off Terakhir
            </p>
          </div>
          <h3 className="mt-1 font-heading text-lg font-semibold text-slate-900">
            Tren Pengajuan HR
          </h3>
        </div>

        <div
          role="group"
          aria-label="Mode tampilan grafik tren HR"
          className="inline-flex rounded-md border border-slate-300 bg-slate-100 p-0.5"
        >
          <button
            type="button"
            onClick={() => setMode("stacked")}
            aria-pressed={mode === "stacked"}
            className={[
              "min-h-11 rounded px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700",
              mode === "stacked"
                ? "bg-teal-700 text-white"
                : "text-slate-700 hover:bg-white",
            ].join(" ")}
          >
            Bertumpuk
          </button>
          <button
            type="button"
            onClick={() => setMode("grouped")}
            aria-pressed={mode === "grouped"}
            className={[
              "min-h-11 rounded px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700",
              mode === "grouped"
                ? "bg-teal-700 text-white"
                : "text-slate-700 hover:bg-white",
            ].join(" ")}
          >
            Per Jenis
          </button>
        </div>
      </CardHeader>

      <CardBody className="space-y-4">
        {/* Legend dengan kode teks eksplisit */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs">
            {SERIES_META.map((series) => (
              <span
                key={series.key}
                className="inline-flex items-center gap-1.5 font-medium text-slate-800"
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-3 w-3 shrink-0 rounded-[2px] border ${series.swatchClass}`}
                />
                <span className="font-mono font-semibold">{series.code}</span>
                <span className="text-slate-600">({series.label})</span>
              </span>
            ))}
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">
            Total 6 Periode: {totalSixPeriods}
          </span>
        </div>

        {data.length === 0 || totalSixPeriods === 0 ? (
          <EmptyState
            icon={<CalendarBlank size={36} weight="regular" />}
            title="Belum ada riwayat pengajuan HR"
            description="Data pengajuan CUTI, IZIN, SPL, dan ABS dalam 6 periode cut-off terakhir akan tampil di sini."
          />
        ) : (
          <>
            <div className="w-full overflow-hidden rounded-md border border-slate-200 bg-slate-50/70 p-2 sm:p-3">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                role="img"
                aria-label="Grafik batang tren pengajuan HR selama 6 periode cut-off terakhir"
                className="block h-auto w-full select-none"
              >
                {/* Gridlines horizontal */}
                {yTicks.map((tick) => {
                  const ratio = yMax > 0 ? tick / yMax : 0;
                  const y = padTop + plotHeight - ratio * plotHeight;
                  return (
                    <g key={tick}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={svgWidth - padRight}
                        y2={y}
                        stroke={tick === 0 ? "#7F918B" : "#CFD8D4"}
                        strokeWidth={tick === 0 ? 1.2 : 1}
                        strokeDasharray={tick === 0 ? undefined : "3 3"}
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="#46544F"
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                      >
                        {Number.isInteger(tick) ? tick : tick.toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                {/* Kolom per periode */}
                {data.map((point, idx) => {
                  const slotX = padLeft + idx * slotWidth;
                  const centerX = slotX + slotWidth / 2;
                  const isSelected = idx === safeActiveIdx;
                  const baselineY = padTop + plotHeight;

                  let cumulativeHeight = 0;
                  const stackedBarWidth = Math.min(38, slotWidth * 0.56);
                  const groupedClusterWidth = Math.min(54, slotWidth * 0.78);
                  const singleBarWidth = (groupedClusterWidth - 6) / 4;

                  return (
                    <g
                      key={`${point.year}-${point.month}`}
                      tabIndex={0}
                      role="button"
                      aria-label={`Periode ${point.label}: CUTI ${point.cuti}, SPL ${point.spl}, IZIN ${point.izin}, ABS ${point.abs}, Total ${point.total}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onFocus={() => setActiveIndex(idx)}
                      onClick={() => setActiveIndex(idx)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setActiveIndex(idx);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      {/* Highlight kolom terpilih */}
                      <rect
                        x={slotX + 3}
                        y={padTop - 6}
                        width={Math.max(0, slotWidth - 6)}
                        height={plotHeight + 34}
                        rx={4}
                        fill={isSelected ? "#EAF3EE" : "transparent"}
                        stroke={isSelected ? "#0E3B2C" : "transparent"}
                        strokeWidth={isSelected ? 1 : 0}
                      />

                      {mode === "stacked"
                        ? SERIES_META.map((series) => {
                            const val = point[series.key];
                            if (val <= 0) return null;
                            const h =
                              yMax > 0 ? (val / yMax) * plotHeight : 0;
                            const y = baselineY - cumulativeHeight - h;
                            cumulativeHeight += h;
                            return (
                              <rect
                                key={series.key}
                                x={centerX - stackedBarWidth / 2}
                                y={y}
                                width={stackedBarWidth}
                                height={Math.max(1.5, h)}
                                rx={1.5}
                                fill={series.fill}
                                stroke="#FFFFFF"
                                strokeWidth={1}
                              />
                            );
                          })
                        : SERIES_META.map((series, sIdx) => {
                            const val = point[series.key];
                            const h =
                              yMax > 0 ? (val / yMax) * plotHeight : 0;
                            const barX =
                              centerX -
                              groupedClusterWidth / 2 +
                              sIdx * (singleBarWidth + 2);
                            const y = baselineY - h;
                            return (
                              <rect
                                key={series.key}
                                x={barX}
                                y={val > 0 ? y : baselineY - 1}
                                width={singleBarWidth}
                                height={val > 0 ? Math.max(2, h) : 1}
                                rx={1}
                                fill={val > 0 ? series.fill : "#CFD8D4"}
                              />
                            );
                          })}

                      {/* Label angka total di puncak batang pada mode stacked */}
                      {mode === "stacked" && point.total > 0 ? (
                        <text
                          x={centerX}
                          y={Math.max(
                            padTop + 10,
                            baselineY - cumulativeHeight - 5,
                          )}
                          textAnchor="middle"
                          fill="#1C2522"
                          fontSize="10.5"
                          fontWeight="700"
                          fontFamily="var(--font-mono)"
                        >
                          {point.total}
                        </text>
                      ) : null}

                      {/* Label sumbu X */}
                      <text
                        x={centerX}
                        y={baselineY + 18}
                        textAnchor="middle"
                        fill={isSelected ? "#0E3B2C" : "#35413D"}
                        fontSize="11"
                        fontWeight={isSelected ? "700" : "600"}
                        fontFamily="var(--font-mono)"
                      >
                        {point.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Panel detail periode aktif (ramah sentuh 360px & keyboard) */}
            {activePoint ? (
              <div
                aria-live="polite"
                className="rounded-md border border-l-[3px] border-slate-200 border-l-teal-700 bg-slate-50 px-3.5 py-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      Detail Periode: {activePoint.label}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-slate-600">
                      {formatDateWib(activePoint.startDate)} –{" "}
                      {formatDateWib(activePoint.endDate)}
                    </p>
                  </div>
                  <span className="rounded border border-teal-700 bg-teal-50 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-teal-800">
                    Total: {activePoint.total}
                  </span>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-200 pt-2 sm:grid-cols-4">
                  {SERIES_META.map((series) => (
                    <div
                      key={series.key}
                      className="flex items-center justify-between rounded border border-slate-200 bg-white px-2.5 py-1.5"
                    >
                      <dt className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <span
                          aria-hidden="true"
                          className={`inline-block h-2.5 w-2.5 rounded-[2px] border ${series.swatchClass}`}
                        />
                        <span className="font-mono">{series.code}</span>
                      </dt>
                      <dd className="font-mono text-xs font-bold tabular-nums text-slate-900">
                        {activePoint[series.key]}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
          </>
        )}
      </CardBody>
    </Card>
  );
}
