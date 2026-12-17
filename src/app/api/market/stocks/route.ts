import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/session";

export interface StockPoint {
  timestamp: number;
  dateLabel: string;
  close: number;
}

export interface StockQuoteResult {
  symbol: string;
  displaySymbol: string;
  name: string;
  currency: string;
  exchangeName: string;
  price: number;
  previousClose: number;
  changePercent: number;
  dayHigh: number | null;
  dayLow: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  volume: number | null;
  range: string;
  points: StockPoint[];
}

export interface RadarStockItem {
  symbol: string;
  displaySymbol: string;
  name: string;
  category: "Índice" | "Blue Chips" | "Dividendos" | "FIIs";
  thesis: string;
  currency: string;
  price: number;
  changePercent: number;
  sparkline: number[];
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        shortName?: string;
        longName?: string;
        currency?: string;
        exchangeName?: string;
        fullExchangeName?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketChangePercent?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
        fiftyTwoWeekHigh?: number;
        fiftyTwoWeekLow?: number;
        regularMarketVolume?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
        }>;
      };
    }>;
    error?: { description?: string } | null;
  };
}

const RADAR_CATALOG: Array<{
  symbol: string;
  fallbackName: string;
  category: RadarStockItem["category"];
  thesis: string;
}> = [
  {
    symbol: "^BVSP",
    fallbackName: "Ibovespa B3",
    category: "Índice",
    thesis: "Principal índice de desempenho das ações negociadas na B3.",
  },
  {
    symbol: "PETR4.SA",
    fallbackName: "Petrobras PN",
    category: "Blue Chips",
    thesis: "Forte geração de caixa e histórico relevante de dividendos.",
  },
  {
    symbol: "VALE3.SA",
    fallbackName: "Vale ON",
    category: "Blue Chips",
    thesis: "Líder global em minério de ferro com receita dolarizada.",
  },
  {
    symbol: "WEGE3.SA",
    fallbackName: "WEG ON",
    category: "Blue Chips",
    thesis: "Crescimento consistente em equipamentos elétricos e automação.",
  },
  {
    symbol: "ITUB4.SA",
    fallbackName: "Itaú Unibanco PN",
    category: "Dividendos",
    thesis: "Maior banco privado da América Latina, alta rentabilidade (ROE).",
  },
  {
    symbol: "BBAS3.SA",
    fallbackName: "Banco do Brasil ON",
    category: "Dividendos",
    thesis: "Múltiplos descontados no setor bancário e distribuição trimestral.",
  },
  {
    symbol: "TAEE11.SA",
    fallbackName: "Taesa Unit",
    category: "Dividendos",
    thesis: "Transmissão de energia com receitas previsíveis corrigidas pela inflação.",
  },
  {
    symbol: "EGIE3.SA",
    fallbackName: "Engie Brasil ON",
    category: "Dividendos",
    thesis: "Geração e transmissão de energia limpa com bom histórico de proventos.",
  },
  {
    symbol: "MXRF11.SA",
    fallbackName: "Maxi Renda FII",
    category: "FIIs",
    thesis: "Fundo de papel com alta liquidez na B3 e rendimentos mensais.",
  },
  {
    symbol: "HGLG11.SA",
    fallbackName: "CSHG Logística FII",
    category: "FIIs",
    thesis: "Fundo de galpões logísticos com inquilinos de primeira linha.",
  },
  {
    symbol: "XPML11.SA",
    fallbackName: "XP Malls FII",
    category: "FIIs",
    thesis: "Exposição a shoppings centers de alto padrão no Brasil.",
  },
];

const RANGE_MAP: Record<string, { range: string; interval: string }> = {
  "5d": { range: "5d", interval: "1h" },
  "1mo": { range: "1mo", interval: "1d" },
  "3mo": { range: "3mo", interval: "1d" },
  "6mo": { range: "6mo", interval: "1d" },
  "1y": { range: "1y", interval: "1wk" },
  "5y": { range: "5y", interval: "1mo" },
};

const OVERVIEW_TTL_MS = 5 * 60 * 1000; // 5 minutos
let overviewCache: { data: RadarStockItem[]; fetchedAt: number } | null = null;

function normalizeYahooSymbol(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (!clean) return "PETR4.SA";
  if (clean === "IBOV" || clean === "IBOVESPA") return "^BVSP";
  if (clean.startsWith("^") || clean.includes(".")) return clean;
  // Padrão B3: 4 letras + 1 ou 2 dígitos (ex: PETR4, MXRF11, TAEE11)
  if (/^[A-Z]{4}\d{1,2}$/.test(clean)) {
    return `${clean}.SA`;
  }
  return clean;
}

function formatDisplaySymbol(symbol: string): string {
  if (symbol === "^BVSP") return "IBOV";
  return symbol.replace(/\.SA$/i, "");
}

async function fetchYahooChart(
  symbol: string,
  range: string,
  interval: string
): Promise<StockQuoteResult | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?range=${range}&interval=${interval}`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CaixaForte/1.0)",
    },
    next: { revalidate: 120 },
  });

  if (!res.ok) return null;

  const json = (await res.json()) as YahooChartResponse;
  const result = json.chart?.result?.[0];
  if (!result || !result.meta) return null;

  const meta = result.meta;
  const timestamps = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];

  const points: StockPoint[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const closeVal = closes[i];
    if (typeof closeVal === "number" && Number.isFinite(closeVal)) {
      const date = new Date(timestamps[i] * 1000);
      const dateLabel =
        range === "5d"
          ? new Intl.DateTimeFormat("pt-BR", {
              day: "2-digit",
              month: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            }).format(date)
          : new Intl.DateTimeFormat("pt-BR", {
              day: "2-digit",
              month: "2-digit",
              year: range === "5y" ? "2-digit" : undefined,
            }).format(date);

      points.push({
        timestamp: timestamps[i],
        dateLabel,
        close: Number(closeVal.toFixed(2)),
      });
    }
  }

  const price =
    typeof meta.regularMarketPrice === "number"
      ? meta.regularMarketPrice
      : points.at(-1)?.close ?? 0;

  const previousClose =
    typeof meta.chartPreviousClose === "number"
      ? meta.chartPreviousClose
      : typeof meta.previousClose === "number"
        ? meta.previousClose
        : points[0]?.close ?? price;

  let changePercent = 0;
  if (range === "5d" || range === "1mo" || range === "3mo" || range === "6mo" || range === "1y" || range === "5y") {
    const base = points[0]?.close ?? previousClose;
    if (base > 0) {
      changePercent = ((price - base) / base) * 100;
    }
  }

  return {
    symbol: meta.symbol || symbol,
    displaySymbol: formatDisplaySymbol(meta.symbol || symbol),
    name: meta.shortName || meta.longName || formatDisplaySymbol(symbol),
    currency: meta.currency || "BRL",
    exchangeName: meta.fullExchangeName || meta.exchangeName || "B3",
    price: Number(price.toFixed(2)),
    previousClose: Number(previousClose.toFixed(2)),
    changePercent: Number(changePercent.toFixed(2)),
    dayHigh:
      typeof meta.regularMarketDayHigh === "number"
        ? Number(meta.regularMarketDayHigh.toFixed(2))
        : null,
    dayLow:
      typeof meta.regularMarketDayLow === "number"
        ? Number(meta.regularMarketDayLow.toFixed(2))
        : null,
    fiftyTwoWeekHigh:
      typeof meta.fiftyTwoWeekHigh === "number"
        ? Number(meta.fiftyTwoWeekHigh.toFixed(2))
        : null,
    fiftyTwoWeekLow:
      typeof meta.fiftyTwoWeekLow === "number"
        ? Number(meta.fiftyTwoWeekLow.toFixed(2))
        : null,
    volume:
      typeof meta.regularMarketVolume === "number"
        ? meta.regularMarketVolume
        : null,
    range,
    points,
  };
}

export async function GET(req: NextRequest) {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode");

  if (mode === "overview") {
    const now = Date.now();
    if (overviewCache && now - overviewCache.fetchedAt < OVERVIEW_TTL_MS) {
      return NextResponse.json({ items: overviewCache.data });
    }

    const settled = await Promise.all(
      RADAR_CATALOG.map(async (item) => {
        const quote = await fetchYahooChart(item.symbol, "1mo", "1d").catch(
          () => null
        );
        if (!quote) return null;

        const dayChange =
          quote.previousClose > 0
            ? ((quote.price - quote.previousClose) / quote.previousClose) * 100
            : quote.changePercent;

        return {
          symbol: quote.symbol,
          displaySymbol: quote.displaySymbol,
          name: quote.name || item.fallbackName,
          category: item.category,
          thesis: item.thesis,
          currency: quote.currency,
          price: quote.price,
          changePercent: Number(dayChange.toFixed(2)),
          sparkline: quote.points.slice(-15).map((p) => p.close),
        } satisfies RadarStockItem;
      })
    );

    const items = settled.filter((x): x is RadarStockItem => x !== null);
    if (items.length > 0) {
      overviewCache = { data: items, fetchedAt: now };
    }
    return NextResponse.json({ items });
  }

  const rawSymbol = searchParams.get("symbol") || "PETR4";
  const rangeKey = searchParams.get("range") || "1mo";
  const rangeCfg = RANGE_MAP[rangeKey] ?? RANGE_MAP["1mo"];
  const normalizedSymbol = normalizeYahooSymbol(rawSymbol);

  const quote = await fetchYahooChart(
    normalizedSymbol,
    rangeCfg.range,
    rangeCfg.interval
  );

  if (!quote) {
    return NextResponse.json(
      {
        error: `Não foi possível encontrar o ativo "${rawSymbol.toUpperCase()}" no Yahoo Finance.`,
      },
      { status: 404 }
    );
  }

  return NextResponse.json({ quote });
}
