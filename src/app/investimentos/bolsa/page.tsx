"use client";

import * as React from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CandlestickChart,
  Info,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { StockChart, StockSparkline } from "@/components/stock-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatCurrency } from "@/lib/utils";
import type {
  RadarStockItem,
  StockQuoteResult,
} from "@/app/api/market/stocks/route";

const RANGES = [
  { key: "5d", label: "5D" },
  { key: "1mo", label: "1M" },
  { key: "3mo", label: "3M" },
  { key: "6mo", label: "6M" },
  { key: "1y", label: "1A" },
  { key: "5y", label: "5A" },
] as const;

const CATEGORIES = ["Todos", "Índice", "Blue Chips", "Dividendos", "FIIs"] as const;

function formatPrice(value: number | null, currency: string): string {
  if (value === null) return "—";
  if (currency === "BRL") return formatCurrency(value);
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export default function BolsaPage() {
  const [searchInput, setSearchInput] = React.useState("");
  const [activeSymbol, setActiveSymbol] = React.useState("PETR4");
  const [activeRange, setActiveRange] = React.useState<string>("1mo");
  const [quote, setQuote] = React.useState<StockQuoteResult | null>(null);
  const [quoteLoading, setQuoteLoading] = React.useState(true);
  const [quoteError, setQuoteError] = React.useState<string | null>(null);

  const [radar, setRadar] = React.useState<RadarStockItem[]>([]);
  const [radarLoading, setRadarLoading] = React.useState(true);
  const [categoryFilter, setCategoryFilter] =
    React.useState<(typeof CATEGORIES)[number]>("Todos");

  const loadQuote = React.useCallback(
    async (symbol: string, range: string) => {
      setQuoteLoading(true);
      setQuoteError(null);
      try {
        const res = await fetch(
          `/api/market/stocks?symbol=${encodeURIComponent(
            symbol
          )}&range=${encodeURIComponent(range)}`
        );
        const json = await res.json();
        if (!res.ok) {
          setQuoteError(json.error || "Erro ao buscar cotação.");
          return;
        }
        setQuote(json.quote);
      } catch {
        setQuoteError("Falha de conexão ao consultar Yahoo Finance.");
      } finally {
        setQuoteLoading(false);
      }
    },
    []
  );

  const loadOverview = React.useCallback(async () => {
    setRadarLoading(true);
    try {
      const res = await fetch("/api/market/stocks?mode=overview");
      if (!res.ok) return;
      const json = (await res.json()) as { items?: RadarStockItem[] };
      if (Array.isArray(json.items)) {
        setRadar(json.items);
      }
    } finally {
      setRadarLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadQuote(activeSymbol, activeRange);
  }, [activeSymbol, activeRange, loadQuote]);

  React.useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = searchInput.trim().toUpperCase();
    if (!cleaned) return;
    setActiveSymbol(cleaned);
  }

  function handleSelectTicker(symbol: string) {
    setActiveSymbol(symbol);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const filteredRadar = React.useMemo(() => {
    if (categoryFilter === "Todos") return radar;
    return radar.filter((item) => item.category === categoryFilter);
  }, [radar, categoryFilter]);

  const isPositive = (quote?.changePercent ?? 0) >= 0;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-headline text-2xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-[28px]">
              Bolsa de Valores & Ações
            </h1>
            <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B] sm:text-sm">
              Cotações, gráficos históricos e destaques da B3 via Yahoo Finance
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1">
              <CandlestickChart className="h-3 w-3 text-[#0E7C5B]" /> Yahoo Finance
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void loadQuote(activeSymbol, activeRange);
                void loadOverview();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Atualizar
            </Button>
          </div>
        </div>

        {/* Aviso informativo */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#D1C4C1]/60 bg-[#FAF9F5] px-4 py-3 text-xs text-[#4E4543] dark:border-[#4E4543]/60 dark:bg-[#1B1C1A] dark:text-[#9A8E8B]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#AC3400] dark:text-[#FFB59D]" />
          <span>
            As empresas listadas abaixo representam destaques populares de mercado
            (Blue Chips, Dividendos e FIIs) apenas para fins educacionais e de
            acompanhamento. <strong>Não constitui recomendação oficial de investimento.</strong>
          </span>
        </div>

        {/* Busca de Ticker */}
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7F7572]" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar ativo da B3 (ex: PETR4, VALE3, MXRF11, TAEE11, IBOV)..."
              className="pl-10"
            />
          </div>
          <Button type="submit" disabled={!searchInput.trim() || quoteLoading}>
            Consultar
          </Button>
        </form>

        {/* Gráfico Principal do Ativo Selecionado */}
        <Card>
          <CardHeader className="flex flex-col gap-4 border-b border-[#D1C4C1]/50 pb-4 dark:border-[#4E4543]/50 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {quoteLoading && !quote ? (
                <div className="flex items-center gap-2 text-sm text-[#7F7572]">
                  <Loader2 className="h-4 w-4 animate-spin" /> Carregando ativo...
                </div>
              ) : quote ? (
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-xl font-bold">
                      {quote.displaySymbol}
                    </CardTitle>
                    <Badge variant="outline" className="text-[11px]">
                      {quote.exchangeName}
                    </Badge>
                    <span
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        isPositive
                          ? "bg-[#E3F5EE] text-[#084C37] dark:bg-[#0E7C5B]/20 dark:text-[#6EE7B7]"
                          : "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A]/30 dark:text-[#FFB4AB]"
                      )}
                    >
                      {isPositive ? (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowDownRight className="h-3.5 w-3.5" />
                      )}
                      {isPositive ? "+" : ""}
                      {quote.changePercent.toFixed(2)}% ({activeRange.toUpperCase()})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <span className="font-headline text-2xl font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                      {formatPrice(quote.price, quote.currency)}
                    </span>
                    <span className="text-xs text-[#7F7572] dark:text-[#9A8E8B]">
                      {quote.name}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Seletor de Período */}
            <div className="flex flex-wrap gap-1 rounded-full bg-[#EFEEEA] p-1 dark:bg-[#252624]">
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setActiveRange(r.key)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                    activeRange === r.key
                      ? "bg-[#141010] text-white dark:bg-[#E3E2DF] dark:text-[#121412]"
                      : "text-[#4E4543] hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:text-[#E3E2DF]"
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="!pt-5 space-y-5">
            {quoteError ? (
              <div className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] px-4 py-3 text-xs font-medium text-[#93000A] dark:border-[#FFB4AB]/30 dark:bg-[#93000A]/30 dark:text-[#FFB4AB]">
                {quoteError}
              </div>
            ) : quoteLoading ? (
              <div className="flex h-56 items-center justify-center gap-2 text-xs text-[#7F7572]">
                <Loader2 className="h-4 w-4 animate-spin text-[#0E7C5B]" />
                Atualizando gráfico de {activeSymbol}...
              </div>
            ) : quote ? (
              <>
                <StockChart
                  points={quote.points}
                  currency={quote.currency}
                  positive={isPositive}
                />

                {/* Indicadores do Ativo */}
                <div className="grid grid-cols-2 gap-3 border-t border-[#D1C4C1]/40 pt-4 dark:border-[#4E4543]/40 sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                      Mínima do dia
                    </p>
                    <p className="font-mono text-sm font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                      {formatPrice(quote.dayLow, quote.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                      Máxima do dia
                    </p>
                    <p className="font-mono text-sm font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                      {formatPrice(quote.dayHigh, quote.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                      Mín. 52 semanas
                    </p>
                    <p className="font-mono text-sm font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                      {formatPrice(quote.fiftyTwoWeekLow, quote.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                      Máx. 52 semanas
                    </p>
                    <p className="font-mono text-sm font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                      {formatPrice(quote.fiftyTwoWeekHigh, quote.currency)}
                    </p>
                  </div>
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>

        {/* Radar B3 / Ações em Destaque */}
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#AC3400] dark:text-[#FFB59D]" />
              <h2 className="font-headline text-lg font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                Radar B3 — Destaques & Ações Populares
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <Button
                  key={cat}
                  type="button"
                  size="sm"
                  variant={categoryFilter === cat ? "default" : "outline"}
                  onClick={() => setCategoryFilter(cat)}
                  className="text-xs"
                >
                  {cat}
                </Button>
              ))}
            </div>
          </div>

          {radarLoading ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#7F7572]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0E7C5B]" />
              Carregando cotações da B3...
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRadar.map((item) => {
                const pos = item.changePercent >= 0;
                const isSelected =
                  activeSymbol === item.displaySymbol ||
                  activeSymbol === item.symbol;
                return (
                  <Card
                    key={item.symbol}
                    onClick={() => handleSelectTicker(item.symbol)}
                    className={cn(
                      "cursor-pointer transition-all hover:border-[#0E7C5B]/60 hover:shadow-md",
                      isSelected && "border-[#0E7C5B] ring-1 ring-[#0E7C5B]/30"
                    )}
                  >
                    <CardContent className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-headline text-base font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                              {item.displaySymbol}
                            </span>
                            <Badge variant="outline" className="text-[10px]">
                              {item.category}
                            </Badge>
                          </div>
                          <p className="truncate text-xs text-[#7F7572] dark:text-[#9A8E8B]">
                            {item.name}
                          </p>
                        </div>

                        <StockSparkline values={item.sparkline} positive={pos} />
                      </div>

                      <p className="text-xs leading-relaxed text-[#4E4543] dark:text-[#9A8E8B]">
                        {item.thesis}
                      </p>

                      <div className="flex items-center justify-between border-t border-[#D1C4C1]/40 pt-2.5 dark:border-[#4E4543]/40">
                        <span className="font-mono text-sm font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                          {formatPrice(item.price, item.currency)}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-0.5 text-xs font-semibold",
                            pos
                              ? "text-[#0E7C5B] dark:text-[#6EE7B7]"
                              : "text-[#BA1A1A] dark:text-[#FFB4AB]"
                          )}
                        >
                          {pos ? (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDownRight className="h-3.5 w-3.5" />
                          )}
                          {pos ? "+" : ""}
                          {item.changePercent.toFixed(2)}%
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
