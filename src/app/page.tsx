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
  ArrowRight,
  Handshake,
  TrendingUp,
  Receipt,
  Plus,
  Wallet,
  Pencil,
  Trash2,
  ArrowRightLeft,
  Target,
  CalendarRange,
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
import type { DashboardObligationItem } from "@/lib/finance";

interface DashboardData {
  referenceMonth: string;
  totalIncome: number;
  totalObligations: number;
  totalExpenses?: number;
  totalPaid: number;
  freeBalance: number;
  pendingCount: number;
  obligations: DashboardObligationItem[];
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
  const [tgLoading, setTgLoading] = React.useState(false);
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
    ])
      .then(([gJson, pJson]) => {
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
            <h1 className="font-headline text-2xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-[28px]">
              Visão Geral
            </h1>
            <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B] sm:text-sm">
              Controle mensal de receitas, contas fixas e parcelas de acordos
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center rounded-full border border-[#D1C4C1] bg-white dark:border-[#4E4543] dark:bg-[#1B1C1A] px-1.5 py-1 shadow-xs">
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
                className="rounded-full p-1.5 text-[#4E4543] hover:bg-[#EFEEEA] hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28] dark:hover:text-[#E3E2DF]"
                aria-label="Mês anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[138px] text-center text-xs font-semibold text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-[13px]">
                {formatReferenceMonth(month)}
              </span>
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                className="rounded-full p-1.5 text-[#4E4543] hover:bg-[#EFEEEA] hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28] dark:hover:text-[#E3E2DF]"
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
              className="h-9 px-4"
            >
              <Plus className="h-3.5 w-3.5" />
              Novo Gasto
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

        {/* Bento Hero Grid */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 7 Cols: Saldo Livre Real + Distribuição + 3 Mini Cards */}
          <Card className="lg:col-span-7">
            <CardContent className="p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#4E4543] dark:text-[#9A8E8B]">
                    Saldo Livre Real
                  </p>
                  <p
                    className={cn(
                      "mt-1 font-headline text-3xl font-bold tracking-tight sm:text-[40px] sm:leading-[46px]",
                      freeBalance >= 0
                        ? "text-[#1B1C1A] dark:text-[#E3E2DF]"
                        : "text-[#BA1A1A] dark:text-[#FFB4AB]"
                    )}
                  >
                    {loading && !data ? "..." : formatCurrency(freeBalance)}
                  </p>
                  <p className="mt-2 max-w-md text-xs text-[#4E4543] dark:text-[#9A8E8B] leading-relaxed">
                    Valor disponível após contas fixas, gastos avulsos e acordos Serasa do mês.
                  </p>
                </div>

                <Badge variant={freeBalance >= 0 ? "default" : "destructive"} className="px-3 py-1">
                  <TrendingUp className="h-3 w-3" />
                  {freePct}% da receita livre
                </Badge>
              </div>

              {/* Distribuição da Receita */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#4E4543] dark:text-[#9A8E8B]">
                    Distribuição da Receita ({formatCurrency(totalIncome)})
                  </span>
                  <span className="font-semibold text-[#0E7C5B] dark:text-[#6EE7B7]">
                    {paidBillsPct}% das contas pagas
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFEEEA] dark:bg-[#292A28] flex">
                  <div
                    className="h-full bg-[#0E7C5B] transition-all duration-300"
                    style={{ width: `${paidWidth}%` }}
                  />
                  <div
                    className="h-full bg-[#AC3400] transition-all duration-300"
                    style={{ width: `${unpaidWidth}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#4E4543] dark:text-[#9A8E8B]">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#0E7C5B]" /> Já pago
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#AC3400]" /> A vencer
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#D1C4C1] dark:bg-[#4E4543]" /> Saldo livre
                  </span>
                </div>
              </div>

              {/* 3 Nested Mini Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#D1C4C1]/50 bg-[#FAF9F5] dark:border-[#4E4543]/50 dark:bg-[#1F201E] p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#4E4543] dark:text-[#9A8E8B]">
                    <span>Receita do Mês</span>
                    <ArrowUpCircle className="h-4 w-4 text-[#0E7C5B]" />
                  </div>
                  <p className="mt-1.5 font-headline text-lg font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                    {loading && !data ? "..." : formatCurrency(totalIncome)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                    Entradas previstas
                  </p>
                </div>

                <div className="rounded-2xl border border-[#D1C4C1]/50 bg-[#FAF9F5] dark:border-[#4E4543]/50 dark:bg-[#1F201E] p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#4E4543] dark:text-[#9A8E8B]">
                    <span>Saídas do Mês</span>
                    <ArrowDownCircle className="h-4 w-4 text-[#AC3400]" />
                  </div>
                  <p className="mt-1.5 font-headline text-lg font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                    {loading && !data ? "..." : formatCurrency(totalObligations)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                    {data?.obligations.length ?? 0} lançamento(s) no mês
                  </p>
                </div>

                <div className="rounded-2xl border border-[#D1C4C1]/50 bg-[#FAF9F5] dark:border-[#4E4543]/50 dark:bg-[#1F201E] p-3.5">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[#4E4543] dark:text-[#9A8E8B]">
                    <span>Total já Pago</span>
                    <CheckCircle2 className="h-4 w-4 text-[#0E7C5B]" />
                  </div>
                  <p className="mt-1.5 font-headline text-lg font-bold text-[#0E7C5B] dark:text-[#6EE7B7]">
                    {loading && !data ? "..." : formatCurrency(totalPaid)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                    {data?.pendingCount ?? 0} pendência(s) no mês
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Right 5 Cols: Consultor IA + Acordos + Investimentos */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <Card className="flex-1">
              <CardContent className="p-5 sm:p-6 flex flex-col justify-between h-full gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-full bg-[#FFEDE8] text-[#AC3400] flex items-center justify-center">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-headline text-sm font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                          Consultor IA
                        </p>
                        <p className="text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                          Análise de {formatReferenceMonth(month)}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline">Dados reais</Badge>
                  </div>

                  <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B] leading-relaxed">
                    {totalObligations === 0
                      ? "Cadastre suas receitas e contas mensais para receber recomendações personalizadas de orçamento e quitação de dívidas."
                      : `Você já quitou ${paidBillsPct}% das obrigações do mês. ${
                          freeBalance > 0
                            ? `Com ${formatCurrency(freeBalance)} de saldo livre, você pode acelerar metas ou reservar para liquidez.`
                            : "Seu orçamento está apertado este mês — peça uma priorização estratégica ao Consultor IA."
                        }`}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#D1C4C1]/40">
                  <span className="text-[11px] text-[#7F7572]">
                    Quer simular outro cenário?
                  </span>
                  <Link href="/consultor">
                    <Button size="sm">
                      Analisar mês <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-2 gap-4">
              <Link href="/dividas" className="group">
                <Card className="h-full transition-colors group-hover:border-[#AC3400]/50">
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-[#FEF3C7] text-[#B45309] flex items-center justify-center">
                          <Handshake className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-xs font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                          Acordos
                        </span>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-[#7F7572] group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <div>
                      <p className="font-headline text-lg font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                        {loading && !data
                          ? "..."
                          : formatCurrency(data?.debtsSummary.remainingAmount)}
                      </p>
                      <p className="text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                        {data?.debtsSummary.activeCount ?? 0} ativa(s) •{" "}
                        {data?.debtsSummary.paidPercent ?? 0}% quitado
                      </p>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEEEA] dark:bg-[#292A28]">
                      <div
                        className="h-full bg-[#AC3400]"
                        style={{ width: `${data?.debtsSummary.paidPercent ?? 0}%` }}
                      />
                    </div>
                  </CardContent>
                </Card>
              </Link>

              <Link href="/investimentos" className="group">
                <Card className="h-full transition-colors group-hover:border-[#0E7C5B]/50">
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-[#E3F5EE] text-[#0E7C5B] flex items-center justify-center">
                          <TrendingUp className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-xs font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                          Investimentos
                        </span>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-[#7F7572] group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <div>
                      <p className="font-headline text-lg font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                        {loading && !data
                          ? "..."
                          : formatCurrency(data?.investmentsSummary.totalBalance)}
                      </p>
                      <p className="text-[11px] text-[#0E7C5B] dark:text-[#6EE7B7] font-medium">
                        +{formatCurrency(data?.investmentsSummary.monthlyDeposit)}/mês
                      </p>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEEEA] dark:bg-[#292A28]">
                      <div
                        className="h-full bg-[#0E7C5B]"
                        style={{
                          width:
                            (data?.investmentsSummary.assetsCount ?? 0) > 0 ? "65%" : "0%",
                        }}
                      />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </div>
          </div>
        </div>

        {/* Planejamento & Metas Summary Row */}
        {(goalsWidget || planningWidget) && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Link href="/metas" className="group">
              <Card className="h-full transition-colors group-hover:border-[#0E7C5B]/50">
                <CardContent className="p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-7 rounded-full bg-[#E3F5EE] text-[#0E7C5B] flex items-center justify-center">
                        <Target className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-xs font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                        Metas & Objetivos ({goalsWidget?.activeCount ?? 0} ativa(s))
                      </span>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[#7F7572] group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  {goalsWidget?.topGoal ? (
                    <>
                      <div className="flex items-center justify-between text-xs">
                        <span className="truncate font-medium">
                          Prioridade: {goalsWidget.topGoal.name}
                        </span>
                        <span className="font-bold text-[#0E7C5B]">
                          {goalsWidget.topGoal.completionPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEEEA] dark:bg-[#292A28]">
                        <div
                          className="h-full bg-[#0E7C5B]"
                          style={{ width: `${goalsWidget.topGoal.completionPercent}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#7F7572]">
                        Aportes planejados: {formatCurrency(goalsWidget.totalPlannedMonthly)}/mês
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[#7F7572]">
                      Nenhuma meta ativa ainda. Clique para criar seu primeiro objetivo.
                    </p>
                  )}
                </CardContent>
              </Card>
            </Link>

            <Link href="/planejamento" className="group">
              <Card className="h-full transition-colors group-hover:border-[#0E7C5B]/50">
                <CardContent className="p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-7 rounded-full bg-[#FFEDE8] text-[#AC3400] flex items-center justify-center">
                        <CalendarRange className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-xs font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                        Previsão Financeira ({planningWidget?.nextMonthLabel || "Próx. mês"})
                      </span>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[#7F7572] group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div className="flex items-center justify-between">
                    <p className="font-headline text-lg font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                      {formatCurrency(planningWidget?.nextMonthBalance ?? 0)}
                    </p>
                    {(planningWidget?.negativeRiskCount ?? 0) > 0 && (
                      <Badge variant="destructive">
                        {planningWidget?.negativeRiskCount} mês(es) em risco
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-[#7F7572]">
                    {planningWidget?.topOpportunity ??
                      "Veja projeções, calendário futuro e simule cenários."}
                  </p>
                </CardContent>
              </Card>
            </Link>
          </div>
        )}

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
              <div className="flex items-center justify-center py-12 text-sm text-[#4E4543]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando lançamentos...
              </div>
            ) : filteredObligations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D1C4C1] bg-[#FAF9F5] p-8 text-center text-sm text-[#4E4543]">
                Nenhum lançamento encontrado neste filtro. Cadastre suas contas na aba{" "}
                <Link href="/contas" className="font-semibold text-[#0E7C5B] underline">
                  Contas & Salário
                </Link>
                .
              </div>
            ) : (
              <div className="divide-y divide-[#D1C4C1]/50">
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
                              ? "bg-[#FFEDE8] text-[#AC3400]"
                              : item.kind === "EXPENSE"
                              ? "bg-[#FFF4E5] text-[#B45309] dark:bg-[#2F2414] dark:text-[#FBBF24]"
                              : "bg-[#EFEEEA] text-[#4E4543]"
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
                                "truncate text-sm font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]",
                                item.isPaid &&
                                  item.kind !== "EXPENSE" &&
                                  "line-through text-[#7F7572] dark:text-[#9A8E8B]"
                              )}
                            >
                              {item.title}
                            </p>
                            {item.kind === "EXPENSE" ? (
                              <Badge variant="outline">Gasto</Badge>
                            ) : item.isPaid ? (
                              <Badge variant="default">
                                <CheckCircle2 className="h-3 w-3" /> Pago
                              </Badge>
                            ) : (
                              <Badge variant="secondary">A vencer</Badge>
                            )}
                          </div>
                          <p className="text-xs text-[#7F7572] dark:text-[#9A8E8B]">
                            {item.kind === "EXPENSE" ? "Gasto em" : "Vence"}{" "}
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

                        {item.kind === "EXPENSE" ? (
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

      <ConfirmDialog
        state={confirmState}
        onClose={() => setConfirmState(null)}
      />
    </AppShell>
  );
}
