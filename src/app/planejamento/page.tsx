"use client";

import * as React from "react";
import {
  CalendarRange,
  Settings,
  Plus,
  Sparkles,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Trash2,
  CheckCircle2,
  Loader2,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { ConfirmDialog, type ConfirmDialogState } from "@/components/confirm-dialog";
import { GroupedBarChart, LineAreaChart } from "@/components/planning-charts";
import type {
  FinancialOpportunity,
  ProjectedMonth,
  ProjectionResult,
  ProjectionSummary,
  ScenarioEventInput,
} from "@/lib/planning-calc";
import {
  cn,
  formatCurrency,
  formatReferenceMonth,
  getCurrentDateInputSP,
} from "@/lib/utils";

interface ScenarioItem {
  id: string;
  name: string;
  description: string | null;
  type: string;
  events: Array<{
    id: string;
    type: ScenarioEventInput["type"];
    title: string;
    amount: number;
    startDate: string;
    endDate: string | null;
    installmentsQty: number | null;
    frequency: "ONCE" | "MONTHLY";
    category: string | null;
  }>;
}

interface PlanningResponse {
  currentMonthFreeBalance: number;
  totalInvestedBalance: number;
  totalReservedInGoals: number;
  settings: {
    initialBalance: number | null;
    minLiquidityReserve: number;
    includeThirteenth: boolean;
    thirteenthMonth: number;
    conservativeFactor: number;
    optimisticFactor: number;
  };
  base: ProjectionResult;
  simulated: ProjectionResult | null;
  comparison: {
    current: ProjectionSummary;
    simulated: ProjectionSummary | null;
    conservative: ProjectionSummary;
    intermediate: ProjectionSummary;
    optimistic: ProjectionSummary;
  };
  scenarios: ScenarioItem[];
}

const EVENT_TYPE_LABELS: Record<ScenarioEventInput["type"], string> = {
  INSTALLMENT_PURCHASE: "Nova compra parcelada",
  CASH_PURCHASE: "Compra à vista",
  INCOME_INCREASE: "Aumento salarial / renda",
  INCOME_DECREASE: "Redução salarial",
  TEMPORARY_INCOME_LOSS: "Perda temporária de renda",
  NEW_INCOME: "Nova fonte de renda",
  NEW_RECURRING_EXPENSE: "Nova despesa recorrente",
  CANCEL_SUBSCRIPTION: "Cancelamento de assinatura",
  EARLY_DEBT_PAYOFF: "Quitação antecipada de dívida",
  INCREASE_INVESTMENT: "Aumento de aportes",
  EMERGENCY_EXPENSE: "Despesa emergencial",
  BUDGET_CHANGE: "Alteração de orçamento",
};

export default function PlanejamentoPage() {
  const [monthsCount, setMonthsCount] = React.useState(12);
  const [selectedScenarioId, setSelectedScenarioId] = React.useState<string>("");
  const [data, setData] = React.useState<PlanningResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [expandedMonth, setExpandedMonth] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<"projection" | "calendar" | "scenarios">("projection");
  const [confirmState, setConfirmState] = React.useState<ConfirmDialogState | null>(null);

  // Settings modal
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [initialBalInput, setInitialBalInput] = React.useState("");
  const [minReserveInput, setMinReserveInput] = React.useState("0");
  const [include13th, setInclude13th] = React.useState(false);
  const [savingSettings, setSavingSettings] = React.useState(false);

  // Scenario modal
  const [scenarioOpen, setScenarioOpen] = React.useState(false);
  const [scenName, setScenName] = React.useState("");
  const [scenDesc, setScenDesc] = React.useState("");
  const [draftEvents, setDraftEvents] = React.useState<
    Array<{
      type: ScenarioEventInput["type"];
      title: string;
      amount: string;
      startDate: string;
      endDate: string;
      installmentsQty: string;
      frequency: "ONCE" | "MONTHLY";
    }>
  >([
    {
      type: "INSTALLMENT_PURCHASE",
      title: "",
      amount: "",
      startDate: getCurrentDateInputSP(),
      endDate: "",
      installmentsQty: "6",
      frequency: "MONTHLY",
    },
  ]);
  const [savingScenario, setSavingScenario] = React.useState(false);

  const loadProjection = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ months: String(monthsCount) });
      if (selectedScenarioId) qs.set("scenarioId", selectedScenarioId);
      const res = await fetch(`/api/planning/projection?${qs.toString()}`);
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (res.ok) {
        const json = (await res.json()) as PlanningResponse;
        setData(json);
        setInitialBalInput(
          json.settings.initialBalance !== null ? String(json.settings.initialBalance) : ""
        );
        setMinReserveInput(String(json.settings.minLiquidityReserve));
        setInclude13th(json.settings.includeThirteenth);
      }
    } finally {
      setLoading(false);
    }
  }, [monthsCount, selectedScenarioId]);

  React.useEffect(() => {
    loadProjection();
  }, [loadProjection]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/planning/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          initialBalance: initialBalInput.trim() === "" ? null : parseFloat(initialBalInput),
          minLiquidityReserve: parseFloat(minReserveInput) || 0,
          includeThirteenth: include13th,
        }),
      });
      if (res.ok) {
        setSettingsOpen(false);
        await loadProjection();
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function saveScenario(e: React.FormEvent) {
    e.preventDefault();
    setSavingScenario(true);
    try {
      const events = draftEvents
        .filter((ev) => ev.title.trim() && parseFloat(ev.amount) > 0)
        .map((ev) => ({
          type: ev.type,
          title: ev.title.trim(),
          amount: parseFloat(ev.amount),
          startDate: ev.startDate,
          endDate: ev.endDate || null,
          installmentsQty:
            ev.type === "INSTALLMENT_PURCHASE"
              ? parseInt(ev.installmentsQty, 10) || 1
              : null,
          frequency:
            ev.type === "CASH_PURCHASE" || ev.type === "EMERGENCY_EXPENSE"
              ? "ONCE"
              : ev.frequency,
        }));

      const res = await fetch("/api/planning/scenarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: scenName.trim(),
          description: scenDesc.trim() || null,
          events,
        }),
      });
      if (res.ok) {
        const created = (await res.json()) as { id: string };
        setScenarioOpen(false);
        setScenName("");
        setScenDesc("");
        setSelectedScenarioId(created.id);
        await loadProjection();
      }
    } finally {
      setSavingScenario(false);
    }
  }

  function handleDeleteScenario(scen: ScenarioItem) {
    setConfirmState({
      title: "Excluir cenário",
      description: `Deseja excluir o cenário "${scen.name}"?`,
      confirmLabel: "Excluir",
      variant: "destructive",
      onConfirm: async () => {
        await fetch(`/api/planning/scenarios/${scen.id}`, { method: "DELETE" });
        if (selectedScenarioId === scen.id) setSelectedScenarioId("");
        await loadProjection();
      },
    });
  }

  function handleApplyScenario(scen: ScenarioItem) {
    setConfirmState({
      title: "Aplicar cenário aos dados reais",
      description: `Isso criará lançamentos reais no seu orçamento a partir dos eventos de "${scen.name}". Deseja continuar?`,
      confirmLabel: "Aplicar agora",
      variant: "convert",
      onConfirm: async () => {
        const res = await fetch(`/api/planning/scenarios/${scen.id}/apply`, {
          method: "POST",
        });
        if (res.ok) {
          await loadProjection();
        }
      },
    });
  }

  const activeProjection = data?.simulated ?? data?.base ?? null;
  const activeMonths: ProjectedMonth[] = activeProjection?.months ?? [];
  const opportunities: FinancialOpportunity[] = activeProjection?.opportunities ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-headline text-2xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-[28px]">
              Planejamento Financeiro
            </h1>
            <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B] sm:text-sm">
              Projeção de fluxo de caixa, calendário futuro e simulação de cenários
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={monthsCount}
              onChange={(e) => setMonthsCount(Number(e.target.value))}
              className="h-9 rounded-full border border-[#D1C4C1] bg-white px-3 text-xs font-semibold dark:border-[#4E4543] dark:bg-[#1B1C1A]"
            >
              <option value={3}>Próximos 3 meses</option>
              <option value={6}>Próximos 6 meses</option>
              <option value={12}>Próximos 12 meses</option>
              <option value={24}>Próximos 24 meses</option>
            </select>

            <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}>
              <Settings className="h-3.5 w-3.5" /> Premissas
            </Button>

            <Button size="sm" onClick={() => setScenarioOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Simular Cenário
            </Button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              label: "Saldo Projetado Final",
              val: formatCurrency(activeProjection?.summary.endBalance),
              highlight: (activeProjection?.summary.endBalance ?? 0) >= 0 ? "green" : "red",
            },
            {
              label: "Média Mensal Livre",
              val: formatCurrency(activeProjection?.summary.avgMonthlyAvailable),
            },
            {
              label: "Receitas Previstas",
              val: formatCurrency(activeProjection?.summary.totalProjectedIncome),
            },
            {
              label: "Despesas + Dívidas",
              val: formatCurrency(
                (activeProjection?.summary.totalProjectedExpenses ?? 0) +
                  (activeProjection?.summary.totalProjectedDebts ?? 0)
              ),
            },
            {
              label: "Aportes Planejados",
              val: formatCurrency(activeProjection?.summary.totalPlannedDeposits),
            },
            {
              label: "Meses em Risco",
              val: String(activeProjection?.summary.negativeRiskMonthsCount ?? 0),
              highlight:
                (activeProjection?.summary.negativeRiskMonthsCount ?? 0) > 0
                  ? "red"
                  : "green",
            },
          ].map((c) => (
            <Card key={c.label}>
              <CardContent className="p-4">
                <p className="text-[11px] font-medium text-[#4E4543] dark:text-[#9A8E8B]">
                  {c.label}
                </p>
                <p
                  className={cn(
                    "mt-1 font-headline text-lg font-bold",
                    c.highlight === "green"
                      ? "text-[#0E7C5B] dark:text-[#6EE7B7]"
                      : c.highlight === "red"
                      ? "text-[#BA1A1A] dark:text-[#FFB4AB]"
                      : "text-[#1B1C1A] dark:text-[#E3E2DF]"
                  )}
                >
                  {loading && !data ? "..." : c.val}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Differentiating balances */}
        {data && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4E4543] dark:text-[#9A8E8B]">
            <Badge variant="outline">
              Saldo inicial ({data.base.summary.initialBalanceIsEstimated ? "estimado" : "informado"}):{" "}
              {formatCurrency(data.base.summary.initialBalance)}
            </Badge>
            <Badge variant="outline">
              Orçamentário mês atual: {formatCurrency(data.currentMonthFreeBalance)}
            </Badge>
            <Badge variant="outline">
              Patrimônio investido: {formatCurrency(data.totalInvestedBalance)}
            </Badge>
            <Badge variant="outline">
              Reservado em metas: {formatCurrency(data.totalReservedInGoals)}
            </Badge>
          </div>
        )}

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-full border border-[#D1C4C1]/70 bg-white p-1 dark:border-[#4E4543] dark:bg-[#1B1C1A]">
            {(
              [
                { key: "projection", label: "Projeção & Gráficos" },
                { key: "calendar", label: "Calendário Futuro" },
                { key: "scenarios", label: "Comparar Cenários" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  activeTab === t.key
                    ? "bg-[#141010] text-white dark:bg-[#E3E2DF] dark:text-[#121412]"
                    : "text-[#4E4543] dark:text-[#9A8E8B]"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {data && data.scenarios.length > 0 && (
            <select
              value={selectedScenarioId}
              onChange={(e) => setSelectedScenarioId(e.target.value)}
              className="h-9 rounded-full border border-[#D1C4C1] bg-white px-3 text-xs font-medium dark:border-[#4E4543] dark:bg-[#1B1C1A]"
            >
              <option value="">Cenário: Real (Atual)</option>
              {data.scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  Simulado: {s.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {loading && !data ? (
          <div className="flex items-center justify-center py-16 text-sm text-[#4E4543]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Calculando projeções...
          </div>
        ) : activeTab === "projection" ? (
          <>
            {/* Charts */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Receitas vs Despesas e Aportes</CardTitle>
                </CardHeader>
                <CardContent>
                  <GroupedBarChart
                    data={activeMonths.map((m) => ({
                      label: m.month,
                      income: m.totalIncome,
                      expenses: m.totalBillsAndExpenses + m.totalDebtInstallments,
                      deposits: m.totalPlannedDeposits,
                    }))}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Evolução do Saldo Acumulado</CardTitle>
                </CardHeader>
                <CardContent>
                  <LineAreaChart
                    points={activeMonths.map((m) => ({
                      label: m.month,
                      value: m.finalBalance,
                      secondaryValue: m.additionalDepositCapacity,
                    }))}
                    primaryLabel="Saldo projetado"
                    secondaryLabel="Capacidade livre"
                  />
                </CardContent>
              </Card>
            </div>

            {/* Opportunities */}
            {opportunities.length > 0 && (
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#0E7C5B]" />
                    <CardTitle className="text-base">Oportunidades Financeiras</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {opportunities.map((opp) => (
                    <div
                      key={opp.id}
                      className={cn(
                        "rounded-2xl border p-3.5 text-xs space-y-1",
                        opp.severity === "danger"
                          ? "border-[#BA1A1A]/30 bg-[#FFDAD6]/40 dark:bg-[#93000A]/20"
                          : opp.severity === "positive"
                          ? "border-[#0E7C5B]/30 bg-[#E3F5EE]/50 dark:bg-[#0E7C5B]/15"
                          : "border-[#D1C4C1]/60 bg-[#FAF9F5] dark:border-[#4E4543]/60 dark:bg-[#1F201E]"
                      )}
                    >
                      <p className="font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                        {opp.title}
                      </p>
                      <p className="text-[#4E4543] dark:text-[#9A8E8B] leading-relaxed">
                        {opp.description}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Monthly Projection Table */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Fluxo de Caixa Mensal Projetado</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D1C4C1]/60 text-[#7F7572]">
                      <th className="py-2.5 pr-3">Mês</th>
                      <th className="py-2.5 pr-3">Inicial</th>
                      <th className="py-2.5 pr-3">Receitas</th>
                      <th className="py-2.5 pr-3">Despesas</th>
                      <th className="py-2.5 pr-3">Parcelas</th>
                      <th className="py-2.5 pr-3">Aportes</th>
                      <th className="py-2.5 pr-3">Saldo Final</th>
                      <th className="py-2.5">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D1C4C1]/40">
                    {activeMonths.map((m) => {
                      const isExpanded = expandedMonth === m.month;
                      return (
                        <React.Fragment key={m.month}>
                          <tr
                            onClick={() =>
                              setExpandedMonth(isExpanded ? null : m.month)
                            }
                            className={cn(
                              "cursor-pointer transition-colors hover:bg-[#FAF9F5] dark:hover:bg-[#1F201E]",
                              m.isNegativeRisk && "bg-[#FFDAD6]/25 dark:bg-[#93000A]/15"
                            )}
                          >
                            <td className="py-3 pr-3 font-semibold flex items-center gap-1.5">
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                              {formatReferenceMonth(m.month)}
                            </td>
                            <td className="py-3 pr-3 font-mono">
                              {formatCurrency(m.initialBalance)}
                            </td>
                            <td className="py-3 pr-3 font-mono text-[#0E7C5B]">
                              {formatCurrency(m.totalIncome)}
                            </td>
                            <td className="py-3 pr-3 font-mono text-[#AC3400]">
                              {formatCurrency(m.totalBillsAndExpenses)}
                            </td>
                            <td className="py-3 pr-3 font-mono">
                              {formatCurrency(m.totalDebtInstallments)}
                            </td>
                            <td className="py-3 pr-3 font-mono">
                              {formatCurrency(m.totalPlannedDeposits)}
                            </td>
                            <td
                              className={cn(
                                "py-3 pr-3 font-mono font-bold",
                                m.finalBalance < 0 ? "text-[#BA1A1A]" : "text-[#0E7C5B]"
                              )}
                            >
                              {formatCurrency(m.finalBalance)}
                            </td>
                            <td className="py-3">
                              {m.isNegativeRisk ? (
                                <Badge variant="destructive">Risco déficit</Badge>
                              ) : m.isHighCommitment ? (
                                <Badge variant="outline">
                                  {m.incomeCommitmentPercent}% comprometido
                                </Badge>
                              ) : (
                                <Badge variant="default">Saudável</Badge>
                              )}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr>
                              <td colSpan={8} className="bg-[#FAF9F5] p-3 dark:bg-[#1F201E]">
                                <div className="space-y-1.5">
                                  {m.events.map((ev) => (
                                    <div
                                      key={ev.id}
                                      className="flex items-center justify-between text-xs"
                                    >
                                      <span>
                                        Dia {String(ev.day).padStart(2, "0")} • {ev.title}{" "}
                                        {ev.isEstimated && (
                                          <Badge variant="outline" className="ml-1 text-[10px]">
                                            Estimativa
                                          </Badge>
                                        )}
                                      </span>
                                      <span
                                        className={cn(
                                          "font-mono font-semibold",
                                          ev.amount > 0
                                            ? "text-[#0E7C5B]"
                                            : ev.amount < 0
                                            ? "text-[#AC3400]"
                                            : "text-[#7F7572]"
                                        )}
                                      >
                                        {ev.amount === 0 ? "Marco" : formatCurrency(ev.amount)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        ) : activeTab === "calendar" ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {activeMonths.map((m) => (
              <Card key={m.month}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <CalendarRange className="h-4 w-4 text-[#0E7C5B]" />
                      {formatReferenceMonth(m.month)}
                    </CardTitle>
                    <Badge variant={m.finalBalance < 0 ? "destructive" : "secondary"}>
                      Saldo: {formatCurrency(m.finalBalance)}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 max-h-64 overflow-y-auto">
                  {m.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between rounded-xl bg-[#FAF9F5] px-3 py-2 text-xs dark:bg-[#1F201E]"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate font-semibold">{ev.title}</p>
                        <p className="text-[10px] text-[#7F7572]">
                          {ev.date} • {ev.category}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "font-mono font-bold shrink-0",
                          ev.amount > 0
                            ? "text-[#0E7C5B]"
                            : ev.amount < 0
                            ? "text-[#AC3400]"
                            : "text-[#7F7572]"
                        )}
                      >
                        {ev.amount === 0 ? "Marco" : formatCurrency(ev.amount)}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="space-y-5">
            {data && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Comparação: Atual vs Conservador vs Intermediário vs Otimista
                  </CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#D1C4C1]/60 text-[#7F7572]">
                        <th className="py-2 pr-3">Cenário</th>
                        <th className="py-2 pr-3">Saldo Final</th>
                        <th className="py-2 pr-3">Média Livre/Mês</th>
                        <th className="py-2 pr-3">Receitas</th>
                        <th className="py-2 pr-3">Despesas</th>
                        <th className="py-2">Meses Negativos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D1C4C1]/40">
                      {[
                        { label: "Atual (Real)", s: data.comparison.current },
                        ...(data.comparison.simulated
                          ? [{ label: "Cenário Simulado", s: data.comparison.simulated }]
                          : []),
                        { label: "Conservador", s: data.comparison.conservative },
                        { label: "Intermediário", s: data.comparison.intermediate },
                        { label: "Otimista", s: data.comparison.optimistic },
                      ].map((row) => (
                        <tr key={row.label}>
                          <td className="py-2.5 pr-3 font-semibold">{row.label}</td>
                          <td className="py-2.5 pr-3 font-mono font-bold">
                            {formatCurrency(row.s.endBalance)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono">
                            {formatCurrency(row.s.avgMonthlyAvailable)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[#0E7C5B]">
                            {formatCurrency(row.s.totalProjectedIncome)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[#AC3400]">
                            {formatCurrency(row.s.totalProjectedExpenses)}
                          </td>
                          <td className="py-2.5">{row.s.negativeRiskMonthsCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Cenários Salvos (Isolados dos Dados Reais)</CardTitle>
                <Button size="sm" onClick={() => setScenarioOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Novo Cenário
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {!data || data.scenarios.length === 0 ? (
                  <p className="py-4 text-center text-sm text-[#7F7572]">
                    Nenhum cenário salvo ainda. Crie um cenário para testar compras, aumentos ou cortes.
                  </p>
                ) : (
                  data.scenarios.map((scen) => (
                    <div
                      key={scen.id}
                      className="flex flex-col gap-3 rounded-2xl border border-[#D1C4C1]/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-semibold">{scen.name}</p>
                        <p className="text-xs text-[#7F7572]">
                          {scen.events.length} evento(s) •{" "}
                          {scen.description || "Sem descrição"}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant={selectedScenarioId === scen.id ? "default" : "outline"}
                          onClick={() => {
                            setSelectedScenarioId(scen.id);
                            setActiveTab("projection");
                          }}
                        >
                          <TrendingUp className="h-3.5 w-3.5" /> Visualizar
                        </Button>
                        <Button
                          size="sm"
                          variant="emerald"
                          onClick={() => handleApplyScenario(scen)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Aplicar
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => handleDeleteScenario(scen)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[#BA1A1A]" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Modal Premissas */}
      <Dialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Premissas do Planejamento"
      >
        <form onSubmit={saveSettings} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Saldo bancário inicial (deixe vazio para estimar)</Label>
            <Input
              type="number"
              step="0.01"
              placeholder="Ex: 1500.00"
              value={initialBalInput}
              onChange={(e) => setInitialBalInput(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Reserva mínima de liquidez (R$)</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={minReserveInput}
              onChange={(e) => setMinReserveInput(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={include13th}
              onChange={(e) => setInclude13th(e.target.checked)}
              className="h-4 w-4 accent-[#0E7C5B]"
            />
            Considerar 13º salário estimado em Dezembro
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSettingsOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={savingSettings}>
              {savingSettings ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal Simular Cenário */}
      <Dialog
        open={scenarioOpen}
        onClose={() => setScenarioOpen(false)}
        title="Simular Cenário Financeiro"
        description="Combine um ou mais eventos hipotéticos sem alterar seus dados reais."
      >
        <form onSubmit={saveScenario} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Nome do cenário</Label>
            <Input
              required
              placeholder="Ex: Compra do Notebook + Aumento Salarial"
              value={scenName}
              onChange={(e) => setScenName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Descrição (opcional)</Label>
            <Input
              placeholder="Observações..."
              value={scenDesc}
              onChange={(e) => setScenDesc(e.target.value)}
            />
          </div>

          <div className="space-y-3">
            {draftEvents.map((ev, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[#D1C4C1]/60 p-3 space-y-2.5 dark:border-[#4E4543]"
              >
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={ev.type}
                    onChange={(e) => {
                      const next = [...draftEvents];
                      next[idx].type = e.target.value as ScenarioEventInput["type"];
                      setDraftEvents(next);
                    }}
                    className="flex h-9 rounded-xl border border-[#D1C4C1] bg-[#FAF9F5] px-2 text-xs dark:border-[#4E4543] dark:bg-[#121412]"
                  >
                    {Object.entries(EVENT_TYPE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                  <Input
                    required
                    placeholder="Descrição do evento"
                    value={ev.title}
                    onChange={(e) => {
                      const next = [...draftEvents];
                      next[idx].title = e.target.value;
                      setDraftEvents(next);
                    }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="Valor/mês"
                    value={ev.amount}
                    onChange={(e) => {
                      const next = [...draftEvents];
                      next[idx].amount = e.target.value;
                      setDraftEvents(next);
                    }}
                  />
                  <Input
                    type="date"
                    required
                    value={ev.startDate}
                    onChange={(e) => {
                      const next = [...draftEvents];
                      next[idx].startDate = e.target.value;
                      setDraftEvents(next);
                    }}
                  />
                  {ev.type === "INSTALLMENT_PURCHASE" ? (
                    <Input
                      type="number"
                      min="1"
                      max="120"
                      placeholder="Parcelas"
                      value={ev.installmentsQty}
                      onChange={(e) => {
                        const next = [...draftEvents];
                        next[idx].installmentsQty = e.target.value;
                        setDraftEvents(next);
                      }}
                    />
                  ) : (
                    <Input
                      type="date"
                      value={ev.endDate}
                      onChange={(e) => {
                        const next = [...draftEvents];
                        next[idx].endDate = e.target.value;
                        setDraftEvents(next);
                      }}
                    />
                  )}
                </div>
              </div>
            ))}

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setDraftEvents((prev) => [
                  ...prev,
                  {
                    type: "NEW_RECURRING_EXPENSE",
                    title: "",
                    amount: "",
                    startDate: getCurrentDateInputSP(),
                    endDate: "",
                    installmentsQty: "1",
                    frequency: "MONTHLY",
                  },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" /> Adicionar outro evento
            </Button>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setScenarioOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={savingScenario}>
              {savingScenario ? "Simulando..." : "Salvar & Simular"}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />
    </AppShell>
  );
}
