"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Circle,
  Send,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  FileDown,
  Handshake,
  TrendingUp,
  Receipt,
  Plus,
  Wallet,
  Pencil,
  Trash2,
  ArrowRightLeft,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ExpenseDialog,
  type ExpenseFormItem,
} from "@/components/expense-dialog";
import {
  ConfirmDialog,
  type ConfirmDialogState,
} from "@/components/confirm-dialog";
import {
  cn,
  formatCurrency,
  formatDateBR,
  formatReferenceMonth,
  getCurrentReferenceMonth,
} from "@/lib/utils";
import { getCached, invalidateCache, setCached } from "@/lib/client-cache";
import {
  RevenueFlowChart,
  ExpenseSplitChart,
} from "@/components/dashboard-charts";
import { DashboardWalletPanel } from "@/components/dashboard-wallet-panel";
import { ReportDialog } from "@/components/report-dialog";
import type {
  DashboardObligationItem,
  MonthlyFlowPoint,
} from "@/lib/finance";

interface DashboardData {
  referenceMonth: string;
  totalIncome: number;
  totalObligations: number;
  totalExpenses?: number;
  totalPaid: number;
  freeBalance: number;
  pendingCount: number;
  obligations: DashboardObligationItem[];
  monthlyFlow?: MonthlyFlowPoint[];
  debtsSummary: {
    activeCount: number;
    remainingAmount: number;
    paidPercent: number;
  };
  investmentsSummary: {
    totalBalance: number;
    monthlyDeposit: number;
    assetsCount: number;
  };
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default function DashboardPage() {
  const [month, setMonth] = React.useState(getCurrentReferenceMonth);
  const [data, setData] = React.useState<DashboardData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<"ALL" | "PENDING" | "PAID">("ALL");
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [expenseModalOpen, setExpenseModalOpen] = React.useState(false);
  const [editingExpense, setEditingExpense] =
    React.useState<ExpenseFormItem | null>(null);
  const [confirmState, setConfirmState] =
    React.useState<ConfirmDialogState | null>(null);
  const [goalsWidget, setGoalsWidget] = React.useState<{
    activeCount: number;
    totalPlannedMonthly: number;
    topGoal: { name: string; completionPercent: number; remainingAmount: number } | null;
  } | null>(null);
  const [planningWidget, setPlanningWidget] = React.useState<{
    nextMonthBalance: number;
    nextMonthLabel: string;
    negativeRiskCount: number;
    topOpportunity: string | null;
  } | null>(null);
  const [creditCardsSummary, setCreditCardsSummary] = React.useState({
    count: 0,
    totalLimit: 0,
    totalAvailable: 0,
    totalOpenInvoices: 0,
  });
  const [tgLoading, setTgLoading] = React.useState(false);
  const [reportModalOpen, setReportModalOpen] = React.useState(false);
  const [tgFeedback, setTgFeedback] = React.useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadDashboard = React.useCallback(async (targetMonth: string) => {
    const cacheKey = `dashboard:${targetMonth}`;
    const cached = getCached<DashboardData>(cacheKey);
    if (cached) {
      setData(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setLoadError(null);
    try {
      const res = await fetch(`/api/dashboard?month=${targetMonth}`);
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        if (!cached) {
          setLoadError(err.error || `Erro ao carregar dados (${res.status}).`);
        }
        return;
      }
      const json = (await res.json()) as DashboardData;
      setCached(cacheKey, json);
      setData(json);
    } catch {
      if (!cached) {
        setLoadError("Erro de conexão ao buscar dados do banco.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadDashboard(month);
  }, [month, loadDashboard]);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/goals").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/planning/projection?months=3").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/credit-cards").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([gJson, pJson, cardsJson]) => {
        if (!active) return;
        if (gJson?.summary) {
          const activeGoals = (gJson.goals ?? []).filter(
            (g: { status: string }) => g.status === "IN_PROGRESS"
          );
          const top = activeGoals[0] ?? null;
          setGoalsWidget({
            activeCount: gJson.summary.activeCount,
            totalPlannedMonthly: gJson.summary.totalPlannedMonthly,
            topGoal: top
              ? {
                  name: top.name,
                  completionPercent: top.metrics.completionPercent,
                  remainingAmount: top.metrics.remainingAmount,
                }
              : null,
          });
        }
        if (pJson?.base) {
          const nextMonth = pJson.base.months?.[1] ?? pJson.base.months?.[0];
          setPlanningWidget({
            nextMonthBalance: nextMonth?.finalBalance ?? 0,
            nextMonthLabel: nextMonth?.month ?? "",
            negativeRiskCount: pJson.base.summary?.negativeRiskMonthsCount ?? 0,
            topOpportunity: pJson.base.opportunities?.[0]?.title ?? null,
          });
        }
        if (cardsJson?.summary) {
          setCreditCardsSummary({
            count: cardsJson.cards?.length ?? 0,
            totalLimit: cardsJson.summary.totalLimit ?? 0,
            totalAvailable: cardsJson.summary.totalAvailable ?? 0,
            totalOpenInvoices: cardsJson.summary.totalOpenInvoices ?? 0,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleToggle(item: DashboardObligationItem) {
    if (item.kind === "EXPENSE") return;
    setTogglingId(item.id);
    try {
      const url =
        item.kind === "BILL"
          ? `/api/bill-payments/${item.id}/toggle`
          : `/api/debt-installments/${item.id}/toggle`;
      const res = await fetch(url, { method: "PATCH" });
      if (res.ok) {
        invalidateCache("dashboard:");
        invalidateCache("bills:");
        invalidateCache("debts");
        await loadDashboard(month);
      }
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDeleteExpense(id: string) {
    setTogglingId(id);
    try {
      const res = await fetch(`/api/expenses/${id}`, { method: "DELETE" });
      if (res.ok) {
        invalidateCache("dashboard:");
        invalidateCache("expenses:");
        await loadDashboard(month);
      }
    } finally {
      setTogglingId(null);
    }
  }

  function handleConvertBillToExpense(item: DashboardObligationItem) {
    if (!item.billId) return;
    const billId = item.billId;
    setConfirmState({
      title: "Converter conta em gasto",
      description: `Deseja mover "${item.title}" para Gastos Avulsos? Ela deixará de ser uma conta fixa e continuará descontada do seu saldo.`,
      confirmLabel: "Confirmar",
      variant: "convert",
      onConfirm: async () => {
        setTogglingId(item.id);
        try {
          const res = await fetch(`/api/bills/${billId}/convert-to-expense`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ referenceMonth: month }),
          });
          if (res.ok) {
            invalidateCache("dashboard:");
            invalidateCache("bills:");
            invalidateCache("expenses:");
            await loadDashboard(month);
          }
        } finally {
          setTogglingId(null);
        }
      },
    });
  }

  async function handleSendTelegramReport() {
    setTgLoading(true);
    setTgFeedback(null);
    try {
      const res = await fetch("/api/telegram/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTgFeedback({
          type: "err",
          text: json.error || "Falha ao enviar relatório no Telegram.",
        });
      } else {
        setTgFeedback({
          type: "ok",
          text: `Relatório geral enviado no Telegram (${json.pendingCount ?? 0} pendência(s) no mês).`,
        });
      }
    } catch {
      setTgFeedback({
        type: "err",
        text: "Erro de rede ao enviar relatório no Telegram.",
      });
    } finally {
      setTgLoading(false);
    }
  }

  const totalIncome = data?.totalIncome ?? 0;
  const totalObligations = data?.totalObligations ?? 0;
  const totalPaid = data?.totalPaid ?? 0;
  const totalUnpaid = Math.max(0, totalObligations - totalPaid);
  const freeBalance = data?.freeBalance ?? 0;

  const freePct =
    totalIncome > 0 ? Math.max(0, Math.round((freeBalance / totalIncome) * 100)) : 0;
  const paidBillsPct =
    totalObligations > 0
      ? Math.min(100, Math.round((totalPaid / totalObligations) * 100))
      : 0;

  const barBase = Math.max(totalIncome, totalObligations, 1);
  const paidWidth = Math.min(100, (totalPaid / barBase) * 100);
  const unpaidWidth = Math.min(100 - paidWidth, (totalUnpaid / barBase) * 100);

  const filteredObligations = (data?.obligations ?? []).filter((item) => {
    if (filter === "PENDING") return !item.isPaid;
    if (filter === "PAID") return item.isPaid;
    return true;
  });

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-headline text-2xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#F4F5F8] sm:text-[30px]">
              Meu Dashboard
            </h1>
            <p className="text-xs text-[#4E4543] dark:text-[#8E95A8] sm:text-sm">
              Controle mensal de receitas, contas fixas, metas e acordos
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center rounded-full border border-[#D1C4C1] bg-white dark:border-white/[0.1] dark:bg-[#131724] px-1.5 py-1 shadow-xs">
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
                className="rounded-full p-1.5 text-[#4E4543] hover:bg-[#EFEEEA] hover:text-[#1B1C1A] dark:text-[#8E95A8] dark:hover:bg-white/[0.08] dark:hover:text-white"
                aria-label="Mês anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[138px] text-center text-xs font-semibold text-[#1B1C1A] dark:text-[#F4F5F8] sm:text-[13px]">
                {formatReferenceMonth(month)}
              </span>
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                className="rounded-full p-1.5 text-[#4E4543] hover:bg-[#EFEEEA] hover:text-[#1B1C1A] dark:text-[#8E95A8] dark:hover:bg-white/[0.08] dark:hover:text-white"
                aria-label="Próximo mês"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingExpense(null);
                setExpenseModalOpen(true);
              }}
              className="h-9 px-4 dark:bg-white dark:text-[#090C15] dark:hover:bg-white/90"
            >
              <Plus className="h-3.5 w-3.5" />
              Novo Gasto
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReportModalOpen(true)}
              className="h-9 px-4"
            >
              <FileDown className="h-3.5 w-3.5" />
              Baixar relatório PDF
            </Button>

            <Button
              variant="telegram"
              size="sm"
              onClick={handleSendTelegramReport}
              disabled={tgLoading}
              className="h-9 px-4"
            >
              {tgLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Enviar relatório no Telegram
            </Button>
          </div>
        </div>

        {loadError && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#BA1A1A]/25 bg-[#FFDAD6] px-4 py-3 text-xs font-medium text-[#93000A] sm:text-sm">
            <span>{loadError}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => loadDashboard(month)}
            >
              Tentar novamente
            </Button>
          </div>
        )}

        {tgFeedback && (
          <div
            className={cn(
              "rounded-2xl border px-4 py-3 text-xs font-medium sm:text-sm",
              tgFeedback.type === "ok"
                ? "border-[#0E7C5B]/25 bg-[#E3F5EE] text-[#084C37]"
                : "border-[#BA1A1A]/25 bg-[#FFDAD6] text-[#93000A]"
            )}
          >
            {tgFeedback.text}
          </div>
        )}

        {/* Main Bento Grid: Left 8 cols (Analytics) + Right 4 cols (Wallet & Agenda) */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left 8 Cols */}
          <div className="xl:col-span-8 min-w-0 flex flex-col gap-5">
            {/* Row 1: Hero Mint-Lime Balance Card + Stacked Income & Expense */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Hero Card: Saldo Livre Real */}
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#67E8D0] via-[#86EFAC] to-[#D4FC79] p-5 text-[#0A0D16] shadow-[0_12px_36px_rgba(110,231,183,0.22)] lg:col-span-7 min-w-0 sm:p-6 flex flex-col justify-between gap-5">
                {/* Subtle geometric fold decoration */}
                <div className="pointer-events-none absolute -right-12 -bottom-12 h-48 w-48 rotate-12 rounded-[40px] bg-black/[0.06]" />
                <div className="pointer-events-none absolute right-6 top-6 h-24 w-24 rounded-full bg-white/25 blur-2xl" />

                <div className="relative space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0A0D16]/75">
                      Saldo Livre Real
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0A0D16]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0A0D16]">
                      <TrendingUp className="h-3 w-3" />
                      {freePct}% livre
                    </span>
                  </div>

                  <p
                    className={cn(
                      "font-headline text-3xl font-bold tracking-tight sm:text-[40px] sm:leading-[44px]",
                      freeBalance < 0 && "text-[#93000A]"
                    )}
                  >
                    {loading && !data ? "..." : formatCurrency(freeBalance)}
                  </p>
                  <p className="text-xs font-medium text-[#0A0D16]/75">
                    {paidBillsPct}% das contas pagas • {formatCurrency(totalPaid)} quitado no mês
                  </p>
                </div>

                {/* Progress Bar inside Hero */}
                <div className="relative space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#0A0D16]/15 flex">
                    <div
                      className="h-full bg-[#0A0D16] transition-all duration-300"
                      style={{ width: `${paidWidth}%` }}
                    />
                    <div
                      className="h-full bg-[#AC3400]/75 transition-all duration-300"
                      style={{ width: `${unpaidWidth}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-semibold text-[#0A0D16]/70">
                    <span>Pago: {formatCurrency(totalPaid)}</span>
                    <span>A vencer: {formatCurrency(totalUnpaid)}</span>
                  </div>
                </div>

                {/* Pill Action Buttons */}
                <div className="relative flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExpense(null);
                      setExpenseModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0D16] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-transform hover:scale-[1.02]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Novo Gasto
                  </button>
                  <Link
                    href="/contas"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-4 py-2 text-xs font-semibold text-[#0A0D16] shadow-sm transition-transform hover:scale-[1.02]"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Contas
                  </Link>
                  <Link
                    href="/consultor"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#0A0D16] shadow-sm transition-transform hover:scale-105"
                    title="Consultar IA"
                    aria-label="Consultar IA"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              {/* Stacked Income & Expense Mini Cards */}
              <div className="lg:col-span-5 min-w-0 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
                {/* Receitas */}
                <div className="relative overflow-hidden rounded-3xl border border-[#D1C4C1]/60 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#131724] dark:shadow-[0_8px_30px_rgba(0,0,0,0.28)] flex flex-col justify-between">
                  <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-[#4ADE80]/15 blur-2xl" />
                  <div className="relative flex items-center justify-between">
                    <span className="text-xs font-medium text-[#4E4543] dark:text-[#8E95A8]">
                      Receitas do Mês
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#4ADE80]/15 text-[#0E7C5B] dark:text-[#4ADE80]">
                      <ArrowUpCircle className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="relative mt-2 flex items-end justify-between gap-2">
                    <div>
                      <p className="font-headline text-2xl font-bold text-[#1B1C1A] dark:text-[#F4F5F8]">
                        {loading && !data ? "..." : formatCurrency(totalIncome)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#7F7572] dark:text-[#8E95A8]">
                        Entradas previstas
                      </p>
                    </div>
                    <span className="rounded-full bg-[#9FE870] px-2.5 py-0.5 text-[11px] font-bold text-[#0A0D16]">
                      Entradas
                    </span>
                  </div>
                </div>

                {/* Saídas */}
                <div className="relative overflow-hidden rounded-3xl border border-[#D1C4C1]/60 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#131724] dark:shadow-[0_8px_30px_rgba(0,0,0,0.28)] flex flex-col justify-between">
                  <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-[#FB7185]/15 blur-2xl" />
                  <div className="relative flex items-center justify-between">
                    <span className="text-xs font-medium text-[#4E4543] dark:text-[#8E95A8]">
                      Saídas do Mês
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FB7185]/15 text-[#AC3400] dark:text-[#FB7185]">
                      <ArrowDownCircle className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="relative mt-2 flex items-end justify-between gap-2">
                    <div>
                      <p className="font-headline text-2xl font-bold text-[#1B1C1A] dark:text-[#F4F5F8]">
                        {loading && !data ? "..." : formatCurrency(totalObligations)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#7F7572] dark:text-[#8E95A8]">
                        {data?.obligations.length ?? 0} lançamento(s)
                      </p>
                    </div>
                    <span className="rounded-full bg-[#FB7185]/90 px-2.5 py-0.5 text-[11px] font-bold text-[#0A0D16]">
                      {data?.pendingCount ?? 0} pend.
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 2: Colorful Charts (Fluxo Mensal + Divisão de Gastos) */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <RevenueFlowChart
                data={data?.monthlyFlow ?? []}
                loading={loading && !data}
              />
              <ExpenseSplitChart
                obligations={data?.obligations ?? []}
                monthLabel={formatReferenceMonth(month)}
              />
            </div>
          </div>

          {/* Right 4 Cols: Wallet Stacked Cards + Upcoming + IA */}
          <div className="xl:col-span-4 min-w-0">
            <DashboardWalletPanel
              loading={loading && !data}
              monthLabel={formatReferenceMonth(month)}
              freeBalance={freeBalance}
              totalObligations={totalObligations}
              paidBillsPct={paidBillsPct}
              debtsSummary={
                data?.debtsSummary ?? {
                  activeCount: 0,
                  remainingAmount: 0,
                  paidPercent: 0,
                }
              }
              investmentsSummary={
                data?.investmentsSummary ?? {
                  totalBalance: 0,
                  monthlyDeposit: 0,
                  assetsCount: 0,
                }
              }
              creditCardsSummary={creditCardsSummary}
              goalsWidget={goalsWidget}
              planningWidget={planningWidget}
              obligations={data?.obligations ?? []}
            />
          </div>
        </div>

        {/* Bottom Full-Width Card: Contas e Parcelas */}
        <Card>
          <CardContent className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-headline text-base font-bold text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-lg">
                    Extrato, Contas e Parcelas de {formatReferenceMonth(month)}
                  </h2>
                  <Badge variant="secondary">{data?.obligations.length ?? 0} itens</Badge>
                </div>
                <p className="mt-0.5 text-xs text-[#4E4543] dark:text-[#9A8E8B]">
                  Contas a pagar, gastos avulsos e parcelas descontadas do saldo
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-full border border-[#D1C4C1]/70 bg-[#FAF9F5] dark:border-[#4E4543] dark:bg-[#121412] p-0.5 text-xs">
                  {(
                    [
                      { key: "ALL", label: "Todas" },
                      { key: "PENDING", label: "Pendentes" },
                      { key: "PAID", label: "Pagas" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilter(tab.key)}
                      className={cn(
                        "rounded-full px-3 py-1 font-semibold transition-colors",
                        filter === tab.key
                          ? "bg-[#141010] text-white dark:bg-[#E3E2DF] dark:text-[#121412]"
                          : "text-[#4E4543] hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:text-[#E3E2DF]"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setEditingExpense(null);
                    setExpenseModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Novo Gasto
                </Button>

                <Link href="/contas">
                  <Button size="sm" variant="outline">
                    <Plus className="h-3.5 w-3.5" /> Nova Conta
                  </Button>
                </Link>
              </div>
            </div>

            {loading && !data ? (
              <div className="flex items-center justify-center py-12 text-sm text-[#4E4543] dark:text-[#8E95A8]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando lançamentos...
              </div>
            ) : filteredObligations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D1C4C1] bg-[#FAF9F5] p-8 text-center text-sm text-[#4E4543] dark:border-white/[0.1] dark:bg-[#0D101B] dark:text-[#8E95A8]">
                Nenhum lançamento encontrado neste filtro. Cadastre suas contas na aba{" "}
                <Link href="/contas" className="font-semibold text-[#0E7C5B] dark:text-[#6EE7B7] underline">
                  Contas & Salário
                </Link>
                .
              </div>
            ) : (
              <div className="divide-y divide-[#D1C4C1]/50 dark:divide-white/[0.06]">
                {filteredObligations.map((item) => {
                  const isBusy = togglingId === item.id;
                  return (
                    <div
                      key={`${item.kind}-${item.id}`}
                      className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={cn(
                            "h-10 w-10 rounded-full flex items-center justify-center shrink-0",
                            item.kind === "DEBT_INSTALLMENT"
                              ? "bg-[#FFEDE8] text-[#AC3400] dark:bg-[#FB7185]/20 dark:text-[#FB7185]"
                              : item.kind === "EXPENSE"
                              ? "bg-[#FFF4E5] text-[#B45309] dark:bg-[#FB923C]/20 dark:text-[#FB923C]"
                              : "bg-[#EFEEEA] text-[#4E4543] dark:bg-[#6366F1]/20 dark:text-[#818CF8]"
                          )}
                        >
                          {item.kind === "DEBT_INSTALLMENT" ? (
                            <Handshake className="h-4 w-4" />
                          ) : item.kind === "EXPENSE" ? (
                            <Wallet className="h-4 w-4" />
                          ) : (
                            <Receipt className="h-4 w-4" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={cn(
                                "truncate text-sm font-semibold text-[#1B1C1A] dark:text-[#F4F5F8]",
                                item.isPaid &&
                                  item.kind !== "EXPENSE" &&
                                  "line-through text-[#7F7572] dark:text-[#8E95A8]"
                              )}
                            >
                              {item.title}
                            </p>
                            {item.isCreditCardPurchase ? (
                              <Badge variant="outline">Cartão de crédito</Badge>
                            ) : item.kind === "EXPENSE" ? (
                              <Badge variant="outline">Gasto</Badge>
                            ) : item.isPaid ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#9FE870] px-2.5 py-0.5 text-[11px] font-bold text-[#0A0D16]">
                                <CheckCircle2 className="h-3 w-3" /> Pago
                              </span>
                            ) : (
                              <Badge variant="secondary">A vencer</Badge>
                            )}
                          </div>
                          <p className="text-xs text-[#7F7572] dark:text-[#8E95A8]">
                            {item.isCreditCardPurchase
                              ? "Compra em"
                              : item.kind === "EXPENSE"
                              ? "Gasto em"
                              : "Vence"}{" "}
                            {formatDateBR(item.dueDate)} • {item.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <span
                          className={cn(
                            "font-mono text-sm font-bold tabular-nums",
                            item.kind === "EXPENSE"
                              ? "text-[#AC3400] dark:text-[#FFB59D]"
                              : item.isPaid
                              ? "text-[#7F7572] dark:text-[#9A8E8B]"
                              : "text-[#1B1C1A] dark:text-[#E3E2DF]"
                          )}
                        >
                          {item.kind === "EXPENSE" ? "- " : ""}
                          {formatCurrency(item.amount)}
                        </span>

                        {item.kind === "EXPENSE" && !item.isCreditCardPurchase ? (
                          <div className="flex items-center gap-1 min-w-[118px] justify-end">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => {
                                setEditingExpense({
                                  id: item.id,
                                  title: item.title,
                                  amount: item.amount,
                                  category: item.subtitle,
                                  spentAt: item.dueDate,
                                });
                                setExpenseModalOpen(true);
                              }}
                              aria-label="Editar gasto"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => handleDeleteExpense(item.id)}
                              aria-label="Excluir gasto"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5 text-[#BA1A1A]" />
                              )}
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {item.kind === "BILL" && item.billId && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={isBusy}
                                onClick={() => handleConvertBillToExpense(item)}
                                title="Converter em gasto avulso"
                                aria-label="Converter em gasto avulso"
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5 text-[#B45309]" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant={item.isPaid ? "emerald" : "outline"}
                              disabled={isBusy}
                              onClick={() => handleToggle(item)}
                              className="min-w-[118px]"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : item.isPaid ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Pago
                                </>
                              ) : (
                                <>
                                  <Circle className="h-3.5 w-3.5" />
                                  Marcar pago
                                </>
                              )}
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ExpenseDialog
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        editingExpense={editingExpense}
        onSaved={async (targetMonth) => {
          if (targetMonth !== month) {
            setMonth(targetMonth);
          } else {
            await loadDashboard(month);
          }
        }}
      />
      <ReportDialog
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        defaultMonth={month}
      />

      <ConfirmDialog
        state={confirmState}
        onClose={() => setConfirmState(null)}
      />
    </AppShell>
  );
}
