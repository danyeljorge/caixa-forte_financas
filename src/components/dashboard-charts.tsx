"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, BarChart3, Activity } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import type { MonthlyFlowPoint, DashboardObligationItem } from "@/lib/finance";

function formatCompactCurrency(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}R$${k >= 10 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return `${sign}R$${Math.round(abs)}`;
}

type FlowMetric = "income" | "expenses" | "freeBalance";
type FlowView = "bars" | "curve";

function buildSmoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0].x},${pts[0].y}`;
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
  }
  return d;
}

export function RevenueFlowChart({
  data,
  loading,
}: {
  data: MonthlyFlowPoint[];
  loading?: boolean;
}) {
  const [metric, setMetric] = React.useState<FlowMetric>("income");
  const [view, setView] = React.useState<FlowView>("bars");
  const [activeIndex, setActiveIndex] = React.useState<number | null>(null);

  const selectedIdx =
    activeIndex !== null && activeIndex < data.length
      ? activeIndex
      : Math.max(0, data.length - 1);

  const values = data.map((d) => Math.max(0, d[metric]));
  const maxVal = Math.max(...values, 1);

  const activePoint = data[selectedIdx];
  const prevPoint = selectedIdx > 0 ? data[selectedIdx - 1] : null;
  const activeVal = activePoint ? activePoint[metric] : 0;
  const prevVal = prevPoint ? prevPoint[metric] : 0;
  const deltaPct =
    prevPoint && Math.abs(prevVal) > 0
      ? Math.round(((activeVal - prevVal) / Math.abs(prevVal)) * 100)
      : null;

  return (
    <div className="relative overflow-hidden flex flex-col justify-between rounded-3xl border border-[#D1C4C1]/60 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#131724] dark:shadow-[0_8px_30px_rgba(0,0,0,0.28)] sm:p-6">
      {/* Subtle purple ambient glow */}
      <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#A855F7]/10 blur-3xl" />

      {/* Header */}
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-headline text-base font-bold text-[#1B1C1A] dark:text-[#F4F5F8]">
            Fluxo Mensal
          </h3>
          <p className="text-[11px] text-[#7F7572] dark:text-[#8E95A8]">
            Evolução dos últimos {data.length || 5} meses
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border border-[#D1C4C1]/70 bg-[#FAF9F5] p-0.5 text-[11px] dark:border-white/[0.08] dark:bg-[#0D101B]">
            <button
              type="button"
              onClick={() => setView("bars")}
              className={cn(
                "flex items-center gap-1 rounded-full px-2 py-1 font-semibold transition-all",
                view === "bars"
                  ? "bg-[#141010] text-white dark:bg-[#23283D] dark:text-[#F4F5F8]"
                  : "text-[#4E4543] hover:text-[#1B1C1A] dark:text-[#8E95A8] dark:hover:text-[#F4F5F8]"
              )}
              title="Visualizar em barras"
            >
              <BarChart3 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setView("curve")}
              className={cn(
                "flex items-center gap-1 rounded-full px-2 py-1 font-semibold transition-all",
                view === "curve"
                  ? "bg-[#141010] text-white dark:bg-[#23283D] dark:text-[#F4F5F8]"
                  : "text-[#4E4543] hover:text-[#1B1C1A] dark:text-[#8E95A8] dark:hover:text-[#F4F5F8]"
              )}
              title="Visualizar em curva"
            >
              <Activity className="h-3 w-3" />
            </button>
          </div>

          {view === "bars" && (
            <div className="flex rounded-full border border-[#D1C4C1]/70 bg-[#FAF9F5] p-0.5 text-[11px] dark:border-white/[0.08] dark:bg-[#0D101B]">
              {(
                [
                  { key: "income", label: "Receitas" },
                  { key: "expenses", label: "Saídas" },
                  { key: "freeBalance", label: "Saldo" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setMetric(opt.key)}
                  className={cn(
                    "rounded-full px-2.5 py-1 font-semibold transition-all",
                    metric === opt.key
                      ? "bg-[#141010] text-white dark:bg-[#23283D] dark:text-[#F4F5F8]"
                      : "text-[#4E4543] hover:text-[#1B1C1A] dark:text-[#8E95A8] dark:hover:text-[#F4F5F8]"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <Link
            href="/planejamento"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#141010] text-white transition-transform hover:scale-105 dark:bg-white dark:text-[#090C15]"
            title="Ver previsão financeira completa"
            aria-label="Ver previsão financeira completa"
          >
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Floating Tooltip */}
      {activePoint && !loading && (
        <div className="relative mt-3 flex items-center justify-between rounded-2xl border border-[#D1C4C1]/50 bg-[#FAF9F5] px-3.5 py-2 dark:border-white/[0.08] dark:bg-[#1B2032]/90">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#A855F7]/20 text-[#9333EA] dark:text-[#D8B4FE]">
              <ArrowUpRight className="h-3 w-3" />
            </span>
            <span className="text-xs font-medium text-[#4E4543] dark:text-[#8E95A8]">
              {activePoint.label}:
            </span>
            <span className="font-headline text-sm font-bold text-[#1B1C1A] dark:text-[#F4F5F8]">
              {formatCurrency(activeVal)}
            </span>
          </div>
          {deltaPct !== null && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-bold",
                deltaPct >= 0
                  ? "bg-[#9FE870]/20 text-[#0E7C5B] dark:text-[#9FE870]"
                  : "bg-[#FB7185]/20 text-[#BA1A1A] dark:text-[#FB7185]"
              )}
            >
              {deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`}
            </span>
          )}
        </div>
      )}

      {/* Bars or Curve */}
      {loading && data.length === 0 ? (
        <div className="mt-6 flex h-44 items-end justify-between gap-3">
          {[45, 70, 55, 40, 85].map((h, i) => (
            <div
              key={i}
              className="flex-1 animate-pulse rounded-t-2xl bg-[#EFEEEA] dark:bg-[#1E2336]"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      ) : view === "curve" && data.length >= 2 ? (
        (() => {
          const w = 360;
          const h = 152;
          const padX = 16;
          const padY = 18;
          const innerW = w - padX * 2;
          const innerH = h - padY * 2;
          const maxBoth = Math.max(
            ...data.flatMap((d) => [d.income, d.expenses]),
            1
          );
          const toXY = (idx: number, val: number) => ({
            x: padX + (idx / (data.length - 1)) * innerW,
            y: padY + (1 - Math.max(0, val) / maxBoth) * innerH,
          });
          const incPts = data.map((d, i) => toXY(i, d.income));
          const expPts = data.map((d, i) => toXY(i, d.expenses));
          const incPath = buildSmoothPath(incPts);
          const expPath = buildSmoothPath(expPts);

          return (
            <div className="mt-4 space-y-2">
              <div className="flex items-center gap-4 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5 text-[#0E7C5B] dark:text-[#9FE870]">
                  <span className="h-2 w-2 rounded-full bg-[#9FE870]" /> Receitas
                </span>
                <span className="flex items-center gap-1.5 text-[#B45309] dark:text-[#FB923C]">
                  <span className="h-2 w-2 rounded-full bg-[#FB923C]" /> Saídas
                </span>
              </div>
              <svg viewBox={`0 0 ${w} ${h}`} className="h-36 w-full overflow-visible">
                {[0.25, 0.5, 0.75].map((r) => (
                  <line
                    key={r}
                    x1={padX}
                    x2={w - padX}
                    y1={padY + innerH * r}
                    y2={padY + innerH * r}
                    stroke="currentColor"
                    strokeDasharray="3 4"
                    className="text-[#D1C4C1]/40 dark:text-white/[0.06]"
                  />
                ))}
                <path
                  d={expPath}
                  fill="none"
                  stroke="#FB923C"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
                <path
                  d={incPath}
                  fill="none"
                  stroke="#9FE870"
                  strokeWidth={2.75}
                  strokeLinecap="round"
                />
                {incPts.map((pt, idx) => (
                  <g key={data[idx].month}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={idx === selectedIdx ? 5 : 3}
                      fill="#9FE870"
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => setActiveIndex(idx)}
                    />
                    <circle
                      cx={expPts[idx].x}
                      cy={expPts[idx].y}
                      r={idx === selectedIdx ? 4.5 : 2.5}
                      fill="#FB923C"
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => setActiveIndex(idx)}
                    />
                  </g>
                ))}
              </svg>
              <div className="flex items-center justify-between px-2">
                {data.map((d, idx) => (
                  <button
                    key={d.month}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={cn(
                      "text-[11px] font-semibold",
                      idx === selectedIdx
                        ? "text-[#1B1C1A] dark:text-white"
                        : "text-[#7F7572] dark:text-[#8E95A8]"
                    )}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })()
      ) : (
        <div className="mt-5 flex h-44 items-end justify-between gap-2.5 sm:gap-3.5">
          {data.map((point, idx) => {
            const val = Math.max(0, point[metric]);
            const heightPct = maxVal > 0 ? Math.max(22, Math.round((val / maxVal) * 100)) : 22;
            const isActive = idx === selectedIdx;

            return (
              <button
                key={point.month}
                type="button"
                onClick={() => setActiveIndex(idx)}
                onMouseEnter={() => setActiveIndex(idx)}
                className="group flex h-full flex-1 flex-col items-center justify-end gap-2 focus:outline-none"
              >
                <div className="relative flex h-full w-full items-end justify-center">
                  <div
                    className={cn(
                      "relative flex w-full flex-col items-center justify-between rounded-t-2xl rounded-b-lg px-1 py-2.5 transition-all duration-300",
                      isActive
                        ? "bg-gradient-to-t from-[#7E57C2] via-[#A97CF2] to-[#DEC5FF] shadow-[0_0_24px_rgba(192,132,252,0.35)]"
                        : "bg-gradient-to-t from-[#36314E] to-[#74659D] opacity-80 group-hover:opacity-100 dark:from-[#26243B] dark:to-[#6E5F98]"
                    )}
                    style={{ height: `${heightPct}%` }}
                  >
                    {/* Top indicator ring on active bar */}
                    {isActive ? (
                      <span className="h-3.5 w-3.5 rounded-full border-[3px] border-white bg-[#A855F7]/30 shadow-sm" />
                    ) : (
                      <span className="h-1 w-1 opacity-0" />
                    )}

                    {/* Compact value label */}
                    <span
                      className={cn(
                        "font-mono text-[10px] font-bold tracking-tight sm:text-[11px]",
                        isActive ? "text-[#0B0E17]" : "text-white/90"
                      )}
                    >
                      {formatCompactCurrency(point[metric])}
                    </span>
                  </div>
                </div>

                <span
                  className={cn(
                    "text-[11px] font-semibold transition-colors",
                    isActive
                      ? "text-[#1B1C1A] dark:text-white"
                      : "text-[#7F7572] dark:text-[#8E95A8]"
                  )}
                >
                  {point.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const SPLIT_COLORS = [
  "#FACC15", // Golden Yellow
  "#F472B6", // Pink / Coral
  "#4ADE80", // Mint Green
  "#FB923C", // Orange
  "#A855F7", // Purple
  "#22D3EE", // Cyan
];

interface SplitSlice {
  name: string;
  amount: number;
  percent: number;
  color: string;
}

export function ExpenseSplitChart({
  obligations,
  monthLabel,
}: {
  obligations: DashboardObligationItem[];
  monthLabel: string;
}) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const { slices, total } = React.useMemo(() => {
    const byCat = new Map<string, number>();
    for (const item of obligations) {
      // Compras no cartão aparecem no extrato, mas não são saídas da conta.
      if (item.isCreditCardPurchase) continue;
      const cat = item.subtitle?.trim() || "Outros";
      byCat.set(cat, (byCat.get(cat) ?? 0) + item.amount);
    }

    const sorted = Array.from(byCat.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);

    const totalAmt = sorted.reduce((acc, s) => acc + s.amount, 0);
    if (totalAmt <= 0) {
      return { slices: [] as SplitSlice[], total: 0 };
    }

    const top = sorted.slice(0, 5);
    const restAmt = sorted.slice(5).reduce((acc, s) => acc + s.amount, 0);
    if (restAmt > 0) {
      top.push({ name: "Outros", amount: restAmt });
    }

    const built: SplitSlice[] = top.map((item, idx) => ({
      name: item.name,
      amount: item.amount,
      percent: Math.max(1, Math.round((item.amount / totalAmt) * 100)),
      color: SPLIT_COLORS[idx % SPLIT_COLORS.length],
    }));

    return { slices: built, total: totalAmt };
  }, [obligations]);

  const size = 156;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const gapPx = slices.length > 1 ? 6 : 0;

  let cumulativeFraction = 0;
  const activeSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

  return (
    <div className="relative overflow-hidden flex flex-col justify-between rounded-3xl border border-[#D1C4C1]/60 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#131724] dark:shadow-[0_8px_30px_rgba(0,0,0,0.28)] sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-headline text-base font-bold text-[#1B1C1A] dark:text-[#F4F5F8]">
            Divisão de Gastos
          </h3>
          <p className="text-[11px] text-[#7F7572] dark:text-[#8E95A8]">
            Distribuição por categoria
          </p>
        </div>
        <span className="rounded-full border border-[#D1C4C1]/70 bg-[#FAF9F5] px-3 py-1 text-[11px] font-semibold text-[#4E4543] dark:border-white/[0.08] dark:bg-[#1C2132] dark:text-[#D1D5DB]">
          {monthLabel.split(" ")[0]}
        </span>
      </div>

      {slices.length === 0 ? (
        <div className="mt-6 flex h-40 items-center justify-center rounded-2xl border border-dashed border-[#D1C4C1]/60 text-xs text-[#7F7572] dark:border-white/[0.08] dark:text-[#8E95A8]">
          Sem gastos registrados neste mês.
        </div>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-between">
          {/* Colorful Donut SVG */}
          <div className="relative flex shrink-0 items-center justify-center">
            <svg width={size} height={size} className="-rotate-90">
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth={strokeWidth}
                className="text-[#EFEEEA] dark:text-white/[0.05]"
              />
              {slices.map((slice, idx) => {
                const fraction = slice.amount / total;
                const dashLen = Math.max(4, fraction * circumference - gapPx);
                const dashOffset = -cumulativeFraction * circumference;
                cumulativeFraction += fraction;
                const isHovered = hoveredIdx === idx;

                return (
                  <circle
                    key={slice.name}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={`${dashLen} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer transition-all duration-200"
                    style={{
                      opacity: hoveredIdx !== null && !isHovered ? 0.45 : 1,
                    }}
                  />
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <span className="max-w-[92px] truncate text-[11px] font-medium text-[#7F7572] dark:text-[#8E95A8]">
                {activeSlice ? activeSlice.name : "Total"}
              </span>
              <span className="mt-0.5 font-headline text-sm font-bold text-[#1B1C1A] dark:text-[#F4F5F8] sm:text-base">
                {formatCompactCurrency(activeSlice ? activeSlice.amount : total)}
              </span>
            </div>
          </div>

          {/* 2-Column Legend */}
          <div className="grid w-full grid-cols-2 gap-x-4 gap-y-3">
            {slices.map((slice, idx) => {
              const isHovered = hoveredIdx === idx;
              return (
                <button
                  key={slice.name}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={cn(
                    "flex flex-col items-start text-left transition-opacity focus:outline-none",
                    hoveredIdx !== null && !isHovered && "opacity-45"
                  )}
                >
                  <span className="max-w-full truncate text-[11px] font-medium text-[#7F7572] dark:text-[#8E95A8]">
                    {slice.name}
                  </span>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span
                      className="h-3.5 w-1 rounded-full"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="font-headline text-sm font-bold text-[#1B1C1A] dark:text-[#F4F5F8]">
                      {slice.percent}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
