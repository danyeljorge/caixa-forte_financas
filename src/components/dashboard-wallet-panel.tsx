"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarRange,
  ChevronRight,
  Handshake,
  Plus,
  Receipt,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { cn, formatCurrency, formatDateBR } from "@/lib/utils";
import type { DashboardObligationItem } from "@/lib/finance";

interface WalletPanelProps {
  loading: boolean;
  monthLabel: string;
  freeBalance: number;
  totalObligations: number;
  paidBillsPct: number;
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
  creditCardsSummary: {
    count: number;
    totalLimit: number;
    totalAvailable: number;
    totalOpenInvoices: number;
  };
  goalsWidget: {
    activeCount: number;
    totalPlannedMonthly: number;
    topGoal: {
      name: string;
      completionPercent: number;
      remainingAmount: number;
    } | null;
  } | null;
  planningWidget: {
    nextMonthBalance: number;
    nextMonthLabel: string;
    negativeRiskCount: number;
    topOpportunity: string | null;
  } | null;
  obligations: DashboardObligationItem[];
}

const UPCOMING_ICON_STYLES = [
  "bg-[#6366F1]/20 text-[#818CF8]",
  "bg-[#4ADE80]/20 text-[#4ADE80]",
  "bg-[#F472B6]/20 text-[#F472B6]",
  "bg-[#38BDF8]/20 text-[#38BDF8]",
];

export function DashboardWalletPanel({
  loading,
  monthLabel,
  freeBalance,
  totalObligations,
  paidBillsPct,
  debtsSummary,
  investmentsSummary,
  creditCardsSummary,
  goalsWidget,
  planningWidget,
  obligations,
}: WalletPanelProps) {
  const [focusedCard, setFocusedCard] = React.useState<
    "investments" | "goals" | "debts" | "creditCards"
  >("investments");

  const upcomingItems = React.useMemo(() => {
    const pending = obligations.filter((o) => !o.isPaid);
    if (pending.length > 0) return pending.slice(0, 3);
    return obligations.slice(0, 3);
  }, [obligations]);

  const activeCardTheme = {
    investments: "bg-gradient-to-br from-[#6366F1] via-[#8B5CF6] to-[#A855F7] shadow-[0_12px_30px_rgba(99,102,241,0.35)]",
    goals: "bg-gradient-to-br from-[#67E8D0] via-[#86EFAC] to-[#BEF264] text-[#0A0D16] shadow-[0_12px_30px_rgba(134,239,172,0.3)]",
    debts: "bg-gradient-to-br from-[#FF9A6C] to-[#F472B6] text-[#0A0D16] shadow-[0_12px_30px_rgba(244,114,182,0.3)]",
    creditCards: "bg-gradient-to-br from-[#06B6D4] to-[#2563EB] shadow-[0_12px_30px_rgba(37,99,235,0.35)]",
  }[focusedCard];
  const isCardInStack = (card: typeof focusedCard) => focusedCard !== card;

  return (
    <div className="flex flex-col gap-5 rounded-3xl border border-[#D1C4C1]/60 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#131724] dark:shadow-[0_8px_30px_rgba(0,0,0,0.28)] sm:p-6">
      {/* Header: Minha Carteira */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="font-headline text-base font-bold text-[#1B1C1A] dark:text-[#F4F5F8]">
            Minha Carteira
          </h2>
          <span className="text-xs font-semibold text-[#7F7572] dark:text-[#8E95A8]">
            4
          </span>
        </div>
        <Link
          href="/investimentos"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#141010] px-3 py-1 text-xs font-semibold text-white transition-transform hover:scale-105 dark:bg-white dark:text-[#090C15]"
        >
          Gerenciar <Plus className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Stacked Colorful Cards */}
      <div className="relative pt-1">
        {isCardInStack("investments") && (
          <button
            type="button"
            onClick={() => setFocusedCard("investments")}
            className="relative z-0 flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-[#6366F1] to-[#A855F7] px-4 py-3 text-left text-white shadow-md transition-transform duration-200 hover:-translate-y-0.5"
          >
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              <span className="text-xs font-bold">Investimentos</span>
            </div>
            <span className="font-mono text-xs font-bold">{investmentsSummary.assetsCount} ativo(s)</span>
          </button>
        )}

        {/* Card 0: Crédito */}
        {isCardInStack("creditCards") && <button
          type="button"
          onClick={() => setFocusedCard("creditCards")}
          className={cn(
            "relative z-0 flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-[#06B6D4] to-[#2563EB] px-4 py-3 text-left text-white shadow-md transition-transform duration-200 hover:-translate-y-0.5",
            focusedCard === "creditCards" && "ring-2 ring-white/80"
          )}
        >
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4" />
            <span className="text-xs font-bold">Cartões de Crédito</span>
          </div>
          <span className="font-mono text-xs font-bold">{creditCardsSummary.count} cadastrado(s)</span>
        </button>}

        {/* Card 1 (Back - Coral/Orange): Acordos */}
        {isCardInStack("debts") && <button
          type="button"
          onClick={() => setFocusedCard("debts")}
          className={cn(
            "relative z-10 flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-[#FF9A6C] to-[#F472B6] px-4 py-3 text-left text-[#0A0D16] shadow-md transition-transform duration-200 hover:-translate-y-0.5",
            focusedCard === "debts" && "ring-2 ring-white/80"
          )}
        >
          <div className="flex items-center gap-2">
            <Handshake className="h-4 w-4" />
            <span className="text-xs font-bold">Acordos & Dívidas</span>
          </div>
          <span className="font-mono text-xs font-bold">
            {debtsSummary.activeCount} ativa(s)
          </span>
        </button>}

        {/* Card 2 (Middle - Mint/Lime): Metas */}
        {isCardInStack("goals") && <button
          type="button"
          onClick={() => setFocusedCard("goals")}
          className={cn(
            "relative z-20 -mt-2 flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-[#67E8D0] via-[#86EFAC] to-[#BEF264] px-4 py-3 text-left text-[#0A0D16] shadow-md transition-transform duration-200 hover:-translate-y-0.5",
            focusedCard === "goals" && "ring-2 ring-white/80"
          )}
        >
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4" />
            <span className="text-xs font-bold">Metas & Objetivos</span>
          </div>
          <span className="font-mono text-xs font-bold">
            {goalsWidget?.activeCount ?? 0} ativa(s)
          </span>
        </button>}

        {/* Card 3 (Front - Vibrant Violet/Indigo Glass Card) */}
        <div
          key={focusedCard}
          className={cn(
            "relative z-30 -mt-2 overflow-hidden rounded-2xl p-4 text-white wallet-card-flip transition-colors duration-500",
            activeCardTheme
          )}
        >
          {/* Decorative glow */}
          <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/20 blur-xl" />

          {focusedCard === "investments" && (
            <div className="relative space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/90">
                  <TrendingUp className="h-3.5 w-3.5" /> Investimentos
                </span>
                <span className="font-mono text-xs text-white/80">
                  {investmentsSummary.assetsCount} ativo(s)
                </span>
              </div>
              <div>
                <p className="font-headline text-2xl font-bold tracking-tight">
                  {loading ? "..." : formatCurrency(investmentsSummary.totalBalance)}
                </p>
                <p className="mt-0.5 text-xs text-white/85">
                  Aporte mensal: +{formatCurrency(investmentsSummary.monthlyDeposit)}
                </p>
              </div>
              <div className="flex items-center justify-between border-t border-white/15 pt-2.5 text-xs">
                <span className="text-white/80">Carteira consolidada</span>
                <Link
                  href="/investimentos"
                  className="inline-flex items-center gap-1 font-semibold text-white hover:underline"
                >
                  Abrir <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          )}

          {focusedCard === "goals" && (
            <div className="relative space-y-3">
              <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-current/90">
                  <Target className="h-3.5 w-3.5" /> Metas
                </span>
                <span className="font-mono text-xs opacity-75">
                  {goalsWidget?.topGoal ? `${goalsWidget.topGoal.completionPercent}%` : "0%"}
                </span>
              </div>
              <div>
                <p className="truncate font-headline text-lg font-bold">
                  {goalsWidget?.topGoal?.name ?? "Nenhuma meta ativa"}
                </p>
                <p className="mt-0.5 text-xs opacity-75">
                  Planejado: {formatCurrency(goalsWidget?.totalPlannedMonthly ?? 0)}/mês
                </p>
              </div>
              <div className="flex items-center justify-between border-t border-white/15 pt-2.5 text-xs">
                <span className="opacity-75">Acompanhar progresso</span>
                <Link
                  href="/metas"
                  className="inline-flex items-center gap-1 font-semibold text-current hover:underline"
                >
                  Abrir <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          )}

          {focusedCard === "debts" && (
            <div className="relative space-y-3">
              <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-current/90">
                  <Handshake className="h-3.5 w-3.5" /> Acordos
                </span>
                <span className="font-mono text-xs opacity-75">
                  {debtsSummary.paidPercent}% quitado
                </span>
              </div>
              <div>
                <p className="font-headline text-2xl font-bold tracking-tight">
                  {loading ? "..." : formatCurrency(debtsSummary.remainingAmount)}
                </p>
                <p className="mt-0.5 text-xs opacity-75">
                  Saldo restante de acordos ativos
                </p>
              </div>
              <div className="flex items-center justify-between border-t border-white/15 pt-2.5 text-xs">
                <span className="opacity-75">Gestão de dívidas</span>
                <Link
                  href="/dividas"
                  className="inline-flex items-center gap-1 font-semibold text-current hover:underline"
                >
                  Abrir <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          )}

          {focusedCard === "creditCards" && (
            <div className="relative space-y-3">
              <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-current/90">
                  <Receipt className="h-3.5 w-3.5" /> Cartões de Crédito
                </span>
                <span className="font-mono text-xs opacity-75">
                  {creditCardsSummary.count} cartão(ões)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><p className="text-[11px] opacity-70">Limite disponível</p><p className="font-headline text-xl font-bold">{formatCurrency(creditCardsSummary.totalAvailable)}</p></div>
                <div><p className="text-[11px] opacity-70">Fatura em aberto</p><p className="font-headline text-xl font-bold">{formatCurrency(creditCardsSummary.totalOpenInvoices)}</p></div>
              </div>
              <div className="flex items-center justify-between border-t border-white/15 pt-2.5 text-xs">
                <span className="opacity-75">Limite total: {formatCurrency(creditCardsSummary.totalLimit)}</span>
                <Link href="/cartoes" className="inline-flex items-center gap-1 font-semibold text-current hover:underline">
                  Abrir <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      <style jsx>{`
        .wallet-card-flip {
          animation: wallet-card-flip 480ms cubic-bezier(0.22, 1, 0.36, 1);
          transform-origin: center bottom;
        }

        @keyframes wallet-card-flip {
          0% {
            opacity: 0.35;
            transform: perspective(700px) rotateY(-80deg) translateX(24px) scale(0.96);
          }
          65% {
            opacity: 1;
            transform: perspective(700px) rotateY(8deg) translateX(-3px) scale(1.01);
          }
          100% {
            transform: perspective(700px) rotateY(0deg) translateX(0) scale(1);
          }
        }
      `}</style>

      {/* Upcoming / Subscriptions-style List */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="font-headline text-sm font-bold text-[#1B1C1A] dark:text-[#F4F5F8]">
              Próximos Lançamentos
            </h3>
            <span className="text-xs font-semibold text-[#7F7572] dark:text-[#8E95A8]">
              {obligations.filter((o) => !o.isPaid).length}
            </span>
          </div>
          <Link
            href="/contas"
            className="inline-flex items-center gap-0.5 text-xs font-medium text-[#7F7572] hover:text-[#1B1C1A] dark:text-[#8E95A8] dark:hover:text-white"
          >
            Ver tudo <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {upcomingItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D1C4C1]/60 p-4 text-center text-xs text-[#7F7572] dark:border-white/[0.08] dark:text-[#8E95A8]">
            Nenhuma conta pendente neste mês.
          </div>
        ) : (
          <div className="space-y-2">
            {upcomingItems.map((item, idx) => (
              <div
                key={`${item.kind}-${item.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#D1C4C1]/40 bg-[#FAF9F5] px-3.5 py-2.5 dark:border-white/[0.06] dark:bg-[#1A1F30]/80"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      UPCOMING_ICON_STYLES[idx % UPCOMING_ICON_STYLES.length]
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
                    <p className="truncate text-xs font-semibold text-[#1B1C1A] dark:text-[#F4F5F8]">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[#7F7572] dark:text-[#8E95A8]">
                      {item.isPaid ? "Pago em" : "Vence"} {formatDateBR(item.dueDate)}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs font-bold text-[#1B1C1A] dark:text-[#F4F5F8]">
                  {formatCurrency(item.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Consultor IA & Previsão Compact Card */}
      <div className="rounded-2xl border border-[#D1C4C1]/50 bg-[#FAF9F5] p-4 dark:border-white/[0.08] dark:bg-[#1A1F30]/70 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#A855F7]/20 text-[#9333EA] dark:text-[#D8B4FE]">
              <Sparkles className="h-3.5 w-3.5" />
            </div>
            <div>
              <p className="font-headline text-xs font-bold text-[#1B1C1A] dark:text-[#F4F5F8]">
                Consultor IA • {monthLabel}
              </p>
            </div>
          </div>
          {planningWidget && (
            <Link
              href="/planejamento"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7F7572] hover:text-[#1B1C1A] dark:text-[#8E95A8] dark:hover:text-white"
            >
              <CalendarRange className="h-3 w-3" /> Previsão
            </Link>
          )}
        </div>

        <p className="text-xs leading-relaxed text-[#4E4543] dark:text-[#9CA3AF]">
          {totalObligations === 0
            ? "Cadastre suas receitas e contas para receber análises estratégicas do seu orçamento."
            : `${paidBillsPct}% das obrigações quitadas. ${
                freeBalance > 0
                  ? `Saldo livre de ${formatCurrency(freeBalance)} disponível para metas ou reservas.`
                  : "Orçamento apertado neste mês — peça uma priorização ao Consultor."
              }`}
        </p>

        <Link
          href="/consultor"
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#141010] py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-[#090C15]"
        >
          Analisar mês com IA <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
