"use client";

import * as React from "react";
import Link from "next/link";
import {
  Plus,
  Target,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  ArrowUpRight,
  Pause,
  Play,
  CheckCircle2,
  Trash2,
  ArrowDownCircle,
  ArrowUpCircle,
  Loader2,
  Pencil,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { ConfirmDialog, type ConfirmDialogState } from "@/components/confirm-dialog";
import {
  GOAL_CATEGORIES,
  type GoalPriorityType,
  type GoalStatusType,
} from "@/lib/goals-calc";
import type { EnrichedGoal } from "@/lib/goals";
import { cn, formatCurrency, formatDateBR, getCurrentDateInputSP } from "@/lib/utils";

interface GoalsOverviewResponse {
  summary: {
    totalTarget: number;
    totalAccumulated: number;
    totalRemaining: number;
    totalPlannedMonthly: number;
    activeCount: number;
    completedCount: number;
  };
  goals: EnrichedGoal[];
  budgetDistribution: {
    availableCapacity: number;
    minLiquidityReserve: number;
    effectiveCapacity: number;
    totalPlanned: number;
    deficit: number;
    hasConflict: boolean;
    allocations: Array<{
      id: string;
      name: string;
      priority: GoalPriorityType;
      planned: number;
      suggested: number;
      delta: number;
    }>;
  };
  emergencyContext: {
    defaultEssentialMonthlyCost: number;
    essentialBills: Array<{
      id: string;
      title: string;
      amount: number;
      category: string;
      isDefaultEssential: boolean;
    }>;
    liquidInvestmentsBalance: number;
  };
  investments: Array<{
    id: string;
    name: string;
    type: string;
    institution: string;
    currentBalance: number;
    monthlyDeposit: number;
    expectedAnnualRate: number;
    allocatedElsewhere: number;
  }>;
}

const PRIORITY_LABELS: Record<GoalPriorityType, string> = {
  ESSENTIAL: "Essencial",
  HIGH: "Alta",
  MEDIUM: "Média",
  LOW: "Baixa",
};

const STATUS_LABELS: Record<GoalStatusType, string> = {
  IN_PROGRESS: "Em andamento",
  PAUSED: "Pausada",
  COMPLETED: "Concluída",
  CANCELLED: "Cancelada",
  ARCHIVED: "Arquivada",
};

export default function MetasPage() {
  const [data, setData] = React.useState<GoalsOverviewResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [confirmState, setConfirmState] = React.useState<ConfirmDialogState | null>(null);

  // Filters & sorting
  const [catFilter, setCatFilter] = React.useState("ALL");
  const [prioFilter, setPrioFilter] = React.useState("ALL");
  const [statusFilter, setStatusFilter] = React.useState("IN_PROGRESS");
  const [sortBy, setSortBy] = React.useState<"priority" | "deadline" | "remaining" | "progress">("priority");

  // Goal modal
  const [goalModalOpen, setGoalModalOpen] = React.useState(false);
  const [editingGoal, setEditingGoal] = React.useState<EnrichedGoal | null>(null);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [category, setCategory] = React.useState<string>(GOAL_CATEGORIES[0]);
  const [targetAmount, setTargetAmount] = React.useState("");
  const [initialAmount, setInitialAmount] = React.useState("0");
  const [targetDate, setTargetDate] = React.useState("");
  const [plannedMonthly, setPlannedMonthly] = React.useState("0");
  const [priority, setPriority] = React.useState<GoalPriorityType>("MEDIUM");
  const [investmentId, setInvestmentId] = React.useState("");
  const [useInvestmentReturn, setUseInvestmentReturn] = React.useState(false);
  const [emergencyMonths, setEmergencyMonths] = React.useState(6);
  const [selectedEssentialIds, setSelectedEssentialIds] = React.useState<string[]>([]);
  const [savingGoal, setSavingGoal] = React.useState(false);

  // Transaction modal
  const [txGoal, setTxGoal] = React.useState<EnrichedGoal | null>(null);
  const [txType, setTxType] = React.useState<"CONTRIBUTION" | "WITHDRAWAL" | "EXTRAORDINARY">("CONTRIBUTION");
  const [txAmount, setTxAmount] = React.useState("");
  const [txDate, setTxDate] = React.useState(getCurrentDateInputSP);
  const [txDesc, setTxDesc] = React.useState("");
  const [savingTx, setSavingTx] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/goals");
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (res.ok) {
        const json = (await res.json()) as GoalsOverviewResponse;
        setData(json);
        setSelectedEssentialIds(
          json.emergencyContext.essentialBills
            .filter((b) => b.isDefaultEssential)
            .map((b) => b.id)
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  function openNewGoal() {
    setEditingGoal(null);
    setName("");
    setDescription("");
    setCategory(GOAL_CATEGORIES[0]);
    setTargetAmount("");
    setInitialAmount("0");
    setTargetDate("");
    setPlannedMonthly("0");
    setPriority("MEDIUM");
    setInvestmentId("");
    setUseInvestmentReturn(false);
    setEmergencyMonths(6);
    setGoalModalOpen(true);
  }

  function openEditGoal(g: EnrichedGoal) {
    setEditingGoal(g);
    setName(g.name);
    setDescription(g.description ?? "");
    setCategory(g.category);
    setTargetAmount(String(g.targetAmount));
    setInitialAmount(String(g.initialAmount));
    setTargetDate(g.targetDate ? g.targetDate.slice(0, 10) : "");
    setPlannedMonthly(String(g.plannedMonthlyDeposit));
    setPriority(g.priority);
    setInvestmentId(g.investmentId ?? "");
    setUseInvestmentReturn(g.useInvestmentReturn);
    setEmergencyMonths(g.emergencyMonths ?? 6);
    setGoalModalOpen(true);
  }

  const essentialMonthlyCost = React.useMemo(() => {
    if (!data) return 0;
    return data.emergencyContext.essentialBills
      .filter((b) => selectedEssentialIds.includes(b.id))
      .reduce((acc, b) => acc + b.amount, 0);
  }, [data, selectedEssentialIds]);

  async function handleSaveGoal(e: React.FormEvent) {
    e.preventDefault();
    setSavingGoal(true);
    try {
      const isEmergency = category === "Reserva de emergência";
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        category,
        targetAmount: parseFloat(targetAmount),
        initialAmount: parseFloat(initialAmount) || 0,
        targetDate: targetDate || null,
        plannedMonthlyDeposit: parseFloat(plannedMonthly) || 0,
        priority,
        investmentId: investmentId || null,
        useInvestmentReturn,
        emergencyMonths: isEmergency ? emergencyMonths : null,
        essentialMonthlyCost: isEmergency ? essentialMonthlyCost : null,
      };

      const url = editingGoal ? `/api/goals/${editingGoal.id}` : "/api/goals";
      const method = editingGoal ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setGoalModalOpen(false);
        await loadData();
      }
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleStatusChange(goal: EnrichedGoal, status: GoalStatusType) {
    await fetch(`/api/goals/${goal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await loadData();
  }

  function handleDeleteGoal(goal: EnrichedGoal) {
    setConfirmState({
      title: "Excluir meta",
      description: `Tem certeza que deseja excluir a meta "${goal.name}" e seu histórico de movimentações?`,
      confirmLabel: "Excluir",
      variant: "destructive",
      onConfirm: async () => {
        await fetch(`/api/goals/${goal.id}`, { method: "DELETE" });
        await loadData();
      },
    });
  }

  async function handleSaveTx(e: React.FormEvent) {
    e.preventDefault();
    if (!txGoal) return;
    setSavingTx(true);
    try {
      const res = await fetch(`/api/goals/${txGoal.id}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: txType,
          amount: parseFloat(txAmount),
          date: txDate,
          description: txDesc.trim() || null,
        }),
      });
      if (res.ok) {
        setTxGoal(null);
        setTxAmount("");
        setTxDesc("");
        await loadData();
      }
    } finally {
      setSavingTx(false);
    }
  }

  const filteredGoals = React.useMemo(() => {
    const list = (data?.goals ?? []).filter((g) => {
      if (catFilter !== "ALL" && g.category !== catFilter) return false;
      if (prioFilter !== "ALL" && g.priority !== prioFilter) return false;
      if (statusFilter !== "ALL" && g.status !== statusFilter) return false;
      return true;
    });

    const prioWeight: Record<GoalPriorityType, number> = {
      ESSENTIAL: 4,
      HIGH: 3,
      MEDIUM: 2,
      LOW: 1,
    };

    return list.sort((a, b) => {
      if (sortBy === "priority") return prioWeight[b.priority] - prioWeight[a.priority];
      if (sortBy === "remaining") return a.metrics.remainingAmount - b.metrics.remainingAmount;
      if (sortBy === "progress") return b.metrics.completionPercent - a.metrics.completionPercent;
      if (!a.targetDate && !b.targetDate) return 0;
      if (!a.targetDate) return 1;
      if (!b.targetDate) return -1;
      return a.targetDate.localeCompare(b.targetDate);
    });
  }, [data, catFilter, prioFilter, statusFilter, sortBy]);

  const emergencyGoals = (data?.goals ?? []).filter(
    (g) => g.category === "Reserva de emergência" && g.status !== "CANCELLED"
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-headline text-2xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-[28px]">
              Metas e Objetivos
            </h1>
            <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B] sm:text-sm">
              Organize objetivos, acompanhe aportes e simule prazos reais
            </p>
          </div>
          <Button onClick={openNewGoal}>
            <Plus className="h-4 w-4" /> Nova Meta
          </Button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Total Destinado", val: formatCurrency(data?.summary.totalTarget) },
            { label: "Acumulado", val: formatCurrency(data?.summary.totalAccumulated), green: true },
            { label: "Valor Restante", val: formatCurrency(data?.summary.totalRemaining) },
            { label: "Aportes/Mês", val: formatCurrency(data?.summary.totalPlannedMonthly) },
            { label: "Metas Ativas", val: String(data?.summary.activeCount ?? 0) },
            { label: "Concluídas", val: String(data?.summary.completedCount ?? 0) },
          ].map((c) => (
            <Card key={c.label}>
              <CardContent className="p-4">
                <p className="text-[11px] font-medium text-[#4E4543] dark:text-[#9A8E8B]">
                  {c.label}
                </p>
                <p
                  className={cn(
                    "mt-1 font-headline text-lg font-bold",
                    c.green
                      ? "text-[#0E7C5B] dark:text-[#6EE7B7]"
                      : "text-[#1B1C1A] dark:text-[#E3E2DF]"
                  )}
                >
                  {loading && !data ? "..." : c.val}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Budget Conflict Alert */}
        {data?.budgetDistribution.hasConflict && (
          <Card className="border-[#B45309]/40 bg-[#FFF4E5]/70 dark:bg-[#2F2414]/60">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 shrink-0 text-[#B45309] dark:text-[#FBBF24] mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                    Conflito de orçamento entre metas (Déficit de{" "}
                    {formatCurrency(data.budgetDistribution.deficit)}/mês)
                  </p>
                  <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B]">
                    Seus aportes planejados somam{" "}
                    <strong>{formatCurrency(data.budgetDistribution.totalPlanned)}</strong>, mas sua
                    capacidade disponível atual é{" "}
                    <strong>{formatCurrency(data.budgetDistribution.effectiveCapacity)}</strong>.
                    Sugestão por prioridade:
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {data.budgetDistribution.allocations.map((a) => (
                      <Badge key={a.id} variant="outline" className="text-[11px]">
                        {a.name}: {formatCurrency(a.suggested)}/mês
                        {a.delta < 0 ? ` (${formatCurrency(a.delta)})` : ""}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Emergency Reserve Highlight */}
        {data && (
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-full bg-[#E3F5EE] text-[#0E7C5B] flex items-center justify-center">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Reserva de Emergência</CardTitle>
                    <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B]">
                      Custo essencial base:{" "}
                      {formatCurrency(data.emergencyContext.defaultEssentialMonthlyCost)}/mês •
                      Liquidez imediata:{" "}
                      {formatCurrency(data.emergencyContext.liquidInvestmentsBalance)}
                    </p>
                  </div>
                </div>
                {emergencyGoals.length === 0 && (
                  <Button
                    size="sm"
                    variant="emerald"
                    onClick={() => {
                      openNewGoal();
                      setCategory("Reserva de emergência");
                      setName("Reserva de Emergência");
                      setPriority("ESSENTIAL");
                      const target = data.emergencyContext.defaultEssentialMonthlyCost * 6;
                      if (target > 0) setTargetAmount(String(target));
                    }}
                  >
                    Criar Reserva
                  </Button>
                )}
              </div>
            </CardHeader>
            {emergencyGoals.length > 0 && (
              <CardContent className="pt-0">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {emergencyGoals.map((eg) => {
                    const cost =
                      eg.essentialMonthlyCost ||
                      data.emergencyContext.defaultEssentialMonthlyCost;
                    const monthsProtected =
                      cost > 0
                        ? (eg.metrics.accumulatedAmount / cost).toFixed(1)
                        : "—";
                    return (
                      <div
                        key={eg.id}
                        className="rounded-2xl border border-[#D1C4C1]/60 bg-[#FAF9F5] p-3.5 dark:border-[#4E4543]/60 dark:bg-[#1F201E]"
                      >
                        <p className="text-xs font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                          {eg.name}
                        </p>
                        <p className="mt-1 text-lg font-bold text-[#0E7C5B] dark:text-[#6EE7B7]">
                          {monthsProtected} meses protegidos
                        </p>
                        <p className="text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                          Acumulado: {formatCurrency(eg.metrics.accumulatedAmount)} de{" "}
                          {formatCurrency(eg.targetAmount)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            )}
          </Card>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-full border border-[#D1C4C1] bg-white px-3 text-xs font-medium dark:border-[#4E4543] dark:bg-[#1B1C1A]"
          >
            <option value="ALL">Todos os status</option>
            <option value="IN_PROGRESS">Em andamento</option>
            <option value="PAUSED">Pausada</option>
            <option value="COMPLETED">Concluída</option>
            <option value="ARCHIVED">Arquivada</option>
          </select>

          <select
            value={prioFilter}
            onChange={(e) => setPrioFilter(e.target.value)}
            className="h-9 rounded-full border border-[#D1C4C1] bg-white px-3 text-xs font-medium dark:border-[#4E4543] dark:bg-[#1B1C1A]"
          >
            <option value="ALL">Todas prioridades</option>
            <option value="ESSENTIAL">Essencial</option>
            <option value="HIGH">Alta</option>
            <option value="MEDIUM">Média</option>
            <option value="LOW">Baixa</option>
          </select>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="h-9 rounded-full border border-[#D1C4C1] bg-white px-3 text-xs font-medium dark:border-[#4E4543] dark:bg-[#1B1C1A]"
          >
            <option value="ALL">Todas categorias</option>
            {GOAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-9 rounded-full border border-[#D1C4C1] bg-white px-3 text-xs font-medium dark:border-[#4E4543] dark:bg-[#1B1C1A]"
          >
            <option value="priority">Ordenar: Prioridade</option>
            <option value="deadline">Ordenar: Prazo</option>
            <option value="remaining">Ordenar: Menor restante</option>
            <option value="progress">Ordenar: Maior progresso</option>
          </select>
        </div>

        {/* Goal Cards */}
        {loading && !data ? (
          <div className="flex items-center justify-center py-12 text-sm text-[#4E4543]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando metas...
          </div>
        ) : filteredGoals.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-[#4E4543] dark:text-[#9A8E8B]">
              Nenhuma meta encontrada com os filtros atuais. Clique em{" "}
              <strong>Nova Meta</strong> para começar.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredGoals.map((goal) => (
              <Card key={goal.id} className="flex flex-col justify-between">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-2xl bg-[#E3F5EE] text-[#0E7C5B] dark:bg-[#0E7C5B]/20 dark:text-[#6EE7B7] flex items-center justify-center shrink-0">
                        <Target className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-headline text-base font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                          {goal.name}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary">{goal.category}</Badge>
                          <Badge variant="outline">{PRIORITY_LABELS[goal.priority]}</Badge>
                          <Badge
                            variant={
                              goal.metrics.classification === "COMPLETED" ||
                              goal.metrics.classification === "AHEAD" ||
                              goal.metrics.classification === "ON_TRACK"
                                ? "default"
                                : "destructive"
                            }
                          >
                            {goal.status !== "IN_PROGRESS"
                              ? STATUS_LABELS[goal.status]
                              : goal.metrics.classificationLabel}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                        {formatCurrency(goal.metrics.accumulatedAmount)}{" "}
                        <span className="font-normal text-[#7F7572]">
                          de {formatCurrency(goal.targetAmount)}
                        </span>
                      </span>
                      <span className="font-bold text-[#0E7C5B] dark:text-[#6EE7B7]">
                        {goal.metrics.completionPercent}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFEEEA] dark:bg-[#292A28]">
                      <div
                        className="h-full bg-[#0E7C5B] transition-all duration-300"
                        style={{ width: `${goal.metrics.completionPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#FAF9F5] p-3 text-xs dark:bg-[#1F201E]">
                    <div>
                      <p className="text-[10px] text-[#7F7572]">Restante</p>
                      <p className="font-semibold">{formatCurrency(goal.metrics.remainingAmount)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#7F7572]">Aporte/mês</p>
                      <p className="font-semibold">
                        {formatCurrency(goal.plannedMonthlyDeposit)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#7F7572]">Previsão</p>
                      <p className="font-semibold">
                        {goal.metrics.estimatedCompletionDate
                          ? formatDateBR(goal.metrics.estimatedCompletionDate)
                          : "Indefinida"}
                      </p>
                    </div>
                  </div>

                  {goal.investmentName && (
                    <p className="text-[11px] text-[#0E7C5B] dark:text-[#6EE7B7] flex items-center gap-1">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Vinculada a: {goal.investmentName}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="emerald"
                        onClick={() => {
                          setTxGoal(goal);
                          setTxType("CONTRIBUTION");
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" /> Aporte
                      </Button>
                      <Link href={`/metas/${goal.id}`}>
                        <Button size="sm" variant="outline">
                          Detalhes <ArrowUpRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>

                    <div className="flex items-center gap-1">
                      {goal.status === "IN_PROGRESS" ? (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Pausar meta"
                          onClick={() => handleStatusChange(goal, "PAUSED")}
                        >
                          <Pause className="h-3.5 w-3.5" />
                        </Button>
                      ) : goal.status === "PAUSED" ? (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Retomar meta"
                          onClick={() => handleStatusChange(goal, "IN_PROGRESS")}
                        >
                          <Play className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                      {goal.status !== "COMPLETED" && (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Marcar como concluída"
                          onClick={() => handleStatusChange(goal, "COMPLETED")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#0E7C5B]" />
                        </Button>
                      )}
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        title="Editar"
                        onClick={() => openEditGoal(goal)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        title="Excluir"
                        onClick={() => handleDeleteGoal(goal)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#BA1A1A]" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Modal Nova / Editar Meta */}
      <Dialog
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? "Editar Meta" : "Nova Meta Financeira"}
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Nome da meta</Label>
            <Input
              required
              placeholder="Ex: Reserva de Emergência, Viagem, Carro..."
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Categoria</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-[#D1C4C1] bg-[#FAF9F5] px-3 text-sm dark:border-[#4E4543] dark:bg-[#121412]"
              >
                {GOAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Prioridade</Label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as GoalPriorityType)}
                className="flex h-10 w-full rounded-xl border border-[#D1C4C1] bg-[#FAF9F5] px-3 text-sm dark:border-[#4E4543] dark:bg-[#121412]"
              >
                <option value="ESSENTIAL">Essencial</option>
                <option value="HIGH">Alta</option>
                <option value="MEDIUM">Média</option>
                <option value="LOW">Baixa</option>
              </select>
            </div>
          </div>

          {category === "Reserva de emergência" && data && (
            <div className="rounded-2xl border border-[#0E7C5B]/30 bg-[#E3F5EE]/50 p-3 space-y-2 dark:bg-[#0E7C5B]/10">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Calculadora de Reserva ({emergencyMonths} meses)</span>
                <span className="text-[#0E7C5B]">
                  Meta sugerida: {formatCurrency(essentialMonthlyCost * emergencyMonths)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[3, 6, 9, 12].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setEmergencyMonths(m);
                      setTargetAmount(String((essentialMonthlyCost * m).toFixed(2)));
                    }}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[11px] font-semibold",
                      emergencyMonths === m
                        ? "bg-[#0E7C5B] text-white"
                        : "bg-white text-[#4E4543] dark:bg-[#1B1C1A] dark:text-[#9A8E8B]"
                    )}
                  >
                    {m} meses
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Valor objetivo (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="1"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Valor inicial reservado (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={initialAmount}
                onChange={(e) => setInitialAmount(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Aporte mensal planejado (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={plannedMonthly}
                onChange={(e) => setPlannedMonthly(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Data limite (opcional)</Label>
              <Input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Investimento vinculado (opcional)</Label>
            <select
              value={investmentId}
              onChange={(e) => setInvestmentId(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-[#D1C4C1] bg-[#FAF9F5] px-3 text-sm dark:border-[#4E4543] dark:bg-[#121412]"
            >
              <option value="">Nenhum (controle manual)</option>
              {(data?.investments ?? []).map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.name} ({formatCurrency(inv.currentBalance)})
                </option>
              ))}
            </select>
          </div>

          {investmentId && (
            <label className="flex items-center gap-2 text-xs text-[#4E4543] dark:text-[#9A8E8B] cursor-pointer">
              <input
                type="checkbox"
                checked={useInvestmentReturn}
                onChange={(e) => setUseInvestmentReturn(e.target.checked)}
                className="h-4 w-4 accent-[#0E7C5B]"
              />
              Considerar rentabilidade do investimento na projeção
            </label>
          )}

          <div className="space-y-1.5">
            <Label>Descrição (opcional)</Label>
            <Input
              placeholder="Detalhes do objetivo..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setGoalModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={savingGoal}>
              {savingGoal ? "Salvando..." : "Salvar Meta"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal Aporte / Retirada */}
      <Dialog
        open={Boolean(txGoal)}
        onClose={() => setTxGoal(null)}
        title={txGoal ? `Movimentação — ${txGoal.name}` : "Movimentação"}
      >
        <form onSubmit={handleSaveTx} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: "CONTRIBUTION", label: "Aporte", icon: ArrowUpCircle },
                { key: "EXTRAORDINARY", label: "Extra", icon: TrendingUp },
                { key: "WITHDRAWAL", label: "Retirada", icon: ArrowDownCircle },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTxType(opt.key)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold",
                  txType === opt.key
                    ? "border-[#141010] bg-[#141010] text-white dark:border-[#E3E2DF] dark:bg-[#E3E2DF] dark:text-[#121412]"
                    : "border-[#D1C4C1] text-[#4E4543] dark:border-[#4E4543] dark:text-[#9A8E8B]"
                )}
              >
                <opt.icon className="h-3.5 w-3.5" /> {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Data</Label>
              <Input
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Descrição (opcional)</Label>
            <Input
              placeholder="Ex: Aporte do mês, Bônus..."
              value={txDesc}
              onChange={(e) => setTxDesc(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setTxGoal(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={savingTx}>
              {savingTx ? "Salvando..." : "Registrar"}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />
    </AppShell>
  );
}
