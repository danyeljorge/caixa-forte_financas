"use client";

import * as React from "react";
import { formatCurrency } from "@/lib/utils";

export interface LineSeriesPoint {
  label: string;
  value: number;
  secondaryValue?: number;
}

export function LineAreaChart({
  points,
  primaryLabel = "Valor",
  secondaryLabel,
  color = "#0E7C5B",
  secondaryColor = "#AC3400",
  height = 210,
}: {
  points: LineSeriesPoint[];
  primaryLabel?: string;
  secondaryLabel?: string;
  color?: string;
  secondaryColor?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const gradId = React.useId();

  if (points.length < 2) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-[#D1C4C1]/60 text-xs text-[#7F7572] dark:border-[#4E4543]/60">
        Dados insuficientes para exibir o gráfico.
      </div>
    );
  }

  const width = 680;
  const padX = 16;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const allVals = points.flatMap((p) =>
    p.secondaryValue !== undefined ? [p.value, p.secondaryValue] : [p.value]
  );
  const minVal = Math.min(0, ...allVals);
  const maxVal = Math.max(...allVals, minVal + 1);
  const spread = maxVal - minVal || 1;

  const toCoord = (idx: number, val: number) => ({
    x: padX + (idx / (points.length - 1)) * innerW,
    y: padY + (1 - (val - minVal) / spread) * innerH,
  });

  const primaryCoords = points.map((p, i) => ({
    ...toCoord(i, p.value),
    point: p,
  }));
  const primaryPath = primaryCoords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${primaryPath} L${primaryCoords[primaryCoords.length - 1].x.toFixed(1)},${(
    height - padY
  ).toFixed(1)} L${primaryCoords[0].x.toFixed(1)},${(height - padY).toFixed(1)} Z`;

  const hasSecondary = points.some((p) => p.secondaryValue !== undefined);
  const secondaryPath = hasSecondary
    ? points
        .map((p, i) => {
          const c = toCoord(i, p.secondaryValue ?? 0);
          return `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`;
        })
        .join(" ")
    : null;

  const zeroY = padY + (1 - (0 - minVal) / spread) * innerH;
  const active = hoverIdx !== null ? primaryCoords[hoverIdx] : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E4543] dark:text-[#9A8E8B]">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
            {primaryLabel}
          </span>
          {secondaryLabel && hasSecondary && (
            <span className="flex items-center gap-1.5 font-medium">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: secondaryColor }}
              />
              {secondaryLabel}
            </span>
          )}
        </div>
        {active && (
          <div className="font-mono text-xs font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
            {active.point.label}: {formatCurrency(active.point.value)}
            {active.point.secondaryValue !== undefined && secondaryLabel
              ? ` • ${secondaryLabel}: ${formatCurrency(active.point.secondaryValue)}`
              : ""}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible select-none"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const ratio = Math.max(0, Math.min(1, (relX - padX) / innerW));
          setHoverIdx(Math.round(ratio * (points.length - 1)));
        }}
        onPointerLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {minVal < 0 && (
          <line
            x1={padX}
            y1={zeroY}
            x2={width - padX}
            y2={zeroY}
            stroke="#BA1A1A"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
          />
        )}

        <path d={areaPath} fill={`url(#${gradId})`} />
        <path d={primaryPath} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" />

        {secondaryPath && (
          <path
            d={secondaryPath}
            fill="none"
            stroke={secondaryColor}
            strokeWidth="2"
            strokeDasharray="5 4"
            strokeLinecap="round"
          />
        )}

        {active && (
          <>
            <line
              x1={active.x}
              y1={padY}
              x2={active.x}
              y2={height - padY}
              stroke="#7F7572"
              strokeDasharray="3 3"
              strokeOpacity="0.5"
            />
            <circle cx={active.x} cy={active.y} r="4.5" fill={color} stroke="#fff" strokeWidth="2" />
          </>
        )}
      </svg>

      <div className="flex justify-between text-[10px] text-[#7F7572] dark:text-[#9A8E8B]">
        <span>{points[0]?.label}</span>
        <span>{points[Math.floor(points.length / 2)]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  );
}

export interface BarMonthPoint {
  label: string;
  income: number;
  expenses: number;
  deposits?: number;
}

export function GroupedBarChart({
  data,
  height = 200,
}: {
  data: BarMonthPoint[];
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);

  if (data.length === 0) return null;

  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.income, d.expenses, d.deposits ?? 0])
  );

  const active = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E4543] dark:text-[#9A8E8B]">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0E7C5B]" /> Receitas
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#AC3400]" /> Despesas + Dívidas
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#141010] dark:bg-[#E3E2DF]" /> Aportes
          </span>
        </div>
        {active && (
          <div className="font-mono text-[11px] font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
            {active.label}: Rec {formatCurrency(active.income)} • Desp{" "}
            {formatCurrency(active.expenses)}
            {active.deposits ? ` • Ap ${formatCurrency(active.deposits)}` : ""}
          </div>
        )}
      </div>

      <div
        className="flex items-end gap-1.5 overflow-x-auto pb-1"
        style={{ height }}
      >
        {data.map((d, idx) => {
          const incH = Math.max(2, Math.round((d.income / maxVal) * (height - 28)));
          const expH = Math.max(2, Math.round((d.expenses / maxVal) * (height - 28)));
          const depH = Math.max(
            d.deposits ? 2 : 0,
            Math.round(((d.deposits ?? 0) / maxVal) * (height - 28))
          );

          return (
            <div
              key={d.label}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="flex min-w-[28px] flex-1 flex-col items-center gap-1.5"
            >
              <div className="flex w-full items-end justify-center gap-0.5">
                <div
                  className="w-2 rounded-t bg-[#0E7C5B] transition-all"
                  style={{ height: incH }}
                />
                <div
                  className="w-2 rounded-t bg-[#AC3400] transition-all"
                  style={{ height: expH }}
                />
                {depH > 0 && (
                  <div
                    className="w-2 rounded-t bg-[#141010] dark:bg-[#E3E2DF] transition-all"
                    style={{ height: depH }}
                  />
                )}
              </div>
              <span className="text-[10px] text-[#7F7572] dark:text-[#9A8E8B]">
                {d.label.slice(2)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
