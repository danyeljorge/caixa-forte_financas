"use client";

import * as React from "react";
import { formatCurrency } from "@/lib/utils";
import type { StockPoint } from "@/app/api/market/stocks/route";

function formatMarketValue(value: number, currency: string): string {
  if (currency === "BRL") {
    return formatCurrency(value);
  }
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function StockChart({
  points,
  currency,
  positive,
}: {
  points: StockPoint[];
  currency: string;
  positive: boolean;
}) {
  const [hoverIndex, setHoverIndex] = React.useState<number | null>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const gradientId = React.useId();

  if (points.length < 2) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-[#D1C4C1]/60 text-xs text-[#7F7572] dark:border-[#4E4543]/60">
        Dados insuficientes para exibir o gráfico neste período.
      </div>
    );
  }

  const width = 720;
  const height = 240;
  const padX = 12;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const prices = points.map((p) => p.close);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const spread = maxPrice - minPrice || 1;

  const coords = points.map((p, idx) => {
    const x = padX + (idx / (points.length - 1)) * innerW;
    const y = padY + (1 - (p.close - minPrice) / spread) * innerH;
    return { x, y, point: p };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(2)},${c.y.toFixed(2)}`)
    .join(" ");

  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(2)},${(
    height - padY
  ).toFixed(2)} L${coords[0].x.toFixed(2)},${(height - padY).toFixed(2)} Z`;

  const strokeColor = positive ? "#0E7C5B" : "#BA1A1A";
  const baseY = coords[0].y;

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padX, Math.min(width - padX, relX));
    const ratio = (clamped - padX) / innerW;
    const idx = Math.round(ratio * (points.length - 1));
    setHoverIndex(Math.max(0, Math.min(points.length - 1, idx)));
  }

  const active = hoverIndex !== null ? coords[hoverIndex] : null;
  const midPoint = points[Math.floor(points.length / 2)];

  return (
    <div className="space-y-2">
      <div className="relative select-none">
        {/* Tooltip flutuante */}
        {active && (
          <div
            className="pointer-events-none absolute top-1 z-10 rounded-xl border border-[#D1C4C1]/70 bg-white/95 px-3 py-1.5 text-xs shadow-sm backdrop-blur-sm dark:border-[#4E4543] dark:bg-[#1B1C1A]/95"
            style={{
              left: `${Math.min(78, Math.max(4, (active.x / width) * 100))}%`,
              transform: "translateX(-25%)",
            }}
          >
            <div className="font-mono font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
              {formatMarketValue(active.point.close, currency)}
            </div>
            <div className="text-[10px] text-[#7F7572] dark:text-[#9A8E8B]">
              {active.point.dateLabel}
            </div>
          </div>
        )}

        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="h-56 w-full touch-none overflow-visible sm:h-64"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverIndex(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Linha de referência da abertura do período */}
          <line
            x1={padX}
            y1={baseY}
            x2={width - padX}
            y2={baseY}
            stroke="currentColor"
            strokeOpacity="0.18"
            strokeDasharray="4 4"
            strokeWidth="1"
          />

          {/* Área preenchida */}
          <path d={areaPath} fill={`url(#${gradientId})`} />

          {/* Linha principal */}
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Crosshair e ponto ativo */}
          {active && (
            <>
              <line
                x1={active.x}
                y1={padY}
                x2={active.x}
                y2={height - padY}
                stroke={strokeColor}
                strokeOpacity="0.45"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={active.x}
                cy={active.y}
                r="4.5"
                fill={strokeColor}
                stroke="#FAF9F5"
                strokeWidth="2"
              />
            </>
          )}
        </svg>
      </div>

      {/* Rodapé de datas e extremos */}
      <div className="flex items-center justify-between text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
        <span>{points[0].dateLabel}</span>
        <span className="hidden sm:inline">{midPoint?.dateLabel}</span>
        <span>{points[points.length - 1].dateLabel}</span>
      </div>
    </div>
  );
}

export function StockSparkline({
  values,
  positive,
}: {
  values: number[];
  positive: boolean;
}) {
  if (values.length < 2) return null;

  const w = 88;
  const h = 28;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || 1;

  const path = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = 3 + (1 - (v - min) / spread) * (h - 6);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-22 shrink-0">
      <path
        d={path}
        fill="none"
        stroke={positive ? "#0E7C5B" : "#BA1A1A"}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
