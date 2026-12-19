"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Sparkles,
  Trash2,
  Loader2,
  Sliders,
  CheckCircle2,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { LineAreaChart } from "@/components/planning-charts";
import { ConfirmDialog, type ConfirmDialogState } from "@/components/confirm-dialog";
import { calculateGoalMetrics, addMonthsDate } from "@/lib/goals-calc";
import type { EnrichedGoal } from "@/lib/goals";
import { formatCurrency, formatDateBR } from "@/lib/utils";

export default function MetaDetailPage() {
  const params = useParams<{ id: string }>();
  const goalId = params.id;

  const [goal, setGoal] = React.useState<EnrichedGoal | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [confirmState, setConfirmState] = React.useState<ConfirmDialogState | null>(null);

  // Simulator state
  const [simTarget, setSimTarget] = React.useState("");
  const [simMonthly, setSimMonthly] = React.useState("");
  const [simInitial, setSimInitial] = React.useState("");
  const [simRate, setSimRate] = React.useState("0");
  const [simDeadline, setSimDeadline] = React.useState("");
  const [applyingSim, setApplyingSim] = React.useState(false);
  const [simAppliedMsg, setSimAppliedMsg] = React.useState<string | null>(null);

  const loadGoal = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/goals/${goalId}`);
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (res.ok) {
        const json = (await res.json()) as { goal: EnrichedGoal };
        setGoal(json.goal);
        setSimTarget(String(json.goal.targetAmount));
        setSimMonthly(String(json.goal.plannedMonthlyDeposit));
        setSimInitial(String(json.goal.metrics.accumulatedAmount));
        setSimRate(String(json.goal.investmentAnnualRate ?? 0));
        setSimDeadline(json.goal.targetDate ? json.goal.targetDate.slice(0, 10) : "");
      }
    } finally {
      setLoading(false);
    }
  }, [goalId]);

  React.useEffect(() => {
    loadGoal();
  }, [loadGoal]);

  const simResult = React.useMemo(() => {
    const targetAmt = parseFloat(simTarget) || 0;
    const initialAmt = parseFloat(simInitial) || 0;
    const monthlyAmt = parseFloat(simMonthly) || 0;
    const annualRate = parseFloat(simRate) || 0;
    const targetDate = simDeadline ? new Date(`${simDeadline}T12:00:00.000Z`) : null;
    return calculateGoalMetrics({
      targetAmount: targetAmt,
      initialAmount: initialAmt,
      startDate: new Date(),
      targetDate,
      plannedMonthlyDeposit: monthlyAmt,
      status: "IN_PROGRESS",
      useInvestmentReturn: annualRate !== 0,
      annualReturnRatePercent: annualRate,
      allocatedInvestmentAmount: 0,
      transactions: [],
    });
  }, [simTarget, simInitial, simMonthly, simRate, simDeadline]);

  const evolutionPoints = React.useMemo(() => {
    if (!goal) return [];
    const months = Math.min(36, Math.max(6, simResult.estimatedCompletionMonths ?? 12));
    const monthly = parseFloat(simMonthly) || 0;
    const r = simResult.monthlyReturnRate / 100;
    let bal = parseFloat(simInitial) || 0;
    const pts = [];
    const now = new Date();
    for (let i = 0; i <= months; i++) {
      const d = addMonthsDate(now, i);
      pts.push({
        label: `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(
          d.getUTCFullYear()
        ).slice(2)}`,
        value: Math.round(bal * 100) / 100,
        secondaryValue: parseFloat(simTarget) || goal.targetAmount,
      });
      bal = bal * (1 + r) + monthly;
    }
    return pts;
  }, [goal, simResult, simMonthly, simInitial, simTarget]);

  async function applySimulation() {
    if (!goal) return;
    setApplyingSim(true);
    setSimAppliedMsg(null);
    try {
      const res = await fetch(`/api/goals/${goal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetAmount: parseFloat(simTarget) || goal.targetAmount,
          plannedMonthlyDeposit: parseFloat(simMonthly) || 0,
          targetDate: simDeadline || null,
        }),
      });
      if (res.ok) {
        setSimAppliedMsg("Valores simulados aplicados à meta!");
        await loadGoal();
      }
    } finally {
      setApplyingSim(false);
    }
  }

  function handleDeleteTx(txId: string) {
    setConfirmState({
      title: "Excluir movimentação",
      description: "Deseja remover esta movimentação do histórico da meta?",
      confirmLabel: "Excluir",
      variant: "destructive",
      onConfirm: async () => {
        await fetch(`/api/goals/${goalId}/transactions/${txId}`, {
          method: "DELETE",
        });
        await loadGoal();
      },
    });
  }

  if (loading && !goal) {
    return (
      <AppShell>
        <div className="flex items-center justify-center py-20 text-sm text-[#4E4543]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando detalhes da meta...
        </div>
      </AppShell>
    );
  }

  if (!goal) {
    return (
      <AppShell>
        <div className="space-y-4 py-12 text-center">
          <p className="text-sm text-[#4E4543]">Meta não encontrada.</p>
          <Link href="/metas">
            <Button variant="outline">Voltar para Metas</Button>
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/metas">
              <Button size="icon" variant="outline">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="font-headline text-2xl font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                {goal.name}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{goal.category}</Badge>
                <Badge variant="default">{goal.metrics.classificationLabel}</Badge>
              </div>
            </div>
          </div>

          <Link href="/consultor">
            <Button variant="emerald" size="sm">
              <Sparkles className="h-3.5 w-3.5" /> Analisar com Consultor IA
            </Button>
          </Link>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] text-[#7F7572]">Acumulado</p>
              <p className="mt-1 font-headline text-xl font-bold text-[#0E7C5B]">
                {formatCurrency(goal.metrics.accumulatedAmount)}
              </p>
              <p className="text-[11px] text-[#7F7572]">
                {goal.metrics.completionPercent}% de {formatCurrency(goal.targetAmount)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] text-[#7F7572]">Valor Restante</p>
              <p className="mt-1 font-headline text-xl font-bold">
                {formatCurrency(goal.metrics.remainingAmount)}
              </p>
              <p className="text-[11px] text-[#7F7572]">
                Planejado vs Realizado:{" "}
                {goal.metrics.plannedVsRealizedDiff >= 0 ? "+" : ""}
                {formatCurrency(goal.metrics.plannedVsRealizedDiff)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] text-[#7F7572]">Aporte Necessário</p>
              <p className="mt-1 font-headline text-xl font-bold">
                {goal.metrics.requiredMonthlyDeposit !== null
                  ? formatCurrency(goal.metrics.requiredMonthlyDeposit)
                  : "Sem prazo"}
              </p>
              <p className="text-[11px] text-[#7F7572]">
                Planejado: {formatCurrency(goal.plannedMonthlyDeposit)}/mês
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] text-[#7F7572]">Conclusão Estimada</p>
              <p className="mt-1 font-headline text-xl font-bold">
                {goal.metrics.estimatedCompletionDate
                  ? formatDateBR(goal.metrics.estimatedCompletionDate)
                  : "Indefinida"}
              </p>
              <p className="text-[11px] text-[#7F7572]">
                {goal.metrics.estimatedCompletionMonths !== null
                  ? `${goal.metrics.estimatedCompletionMonths} mês(es)`
                  : "Defina um aporte"}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Chart + Simulator */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-base">Projeção de Evolução</CardTitle>
            </CardHeader>
            <CardContent>
              <LineAreaChart
                points={evolutionPoints}
                primaryLabel="Saldo projetado"
                secondaryLabel="Objetivo"
              />
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#0E7C5B]" />
                <CardTitle className="text-base">Simulador da Meta</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {simAppliedMsg && (
                <div className="flex items-center gap-2 rounded-xl bg-[#E3F5EE] px-3 py-2 text-xs font-medium text-[#084C37]">
                  <CheckCircle2 className="h-4 w-4" /> {simAppliedMsg}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Objetivo (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={simTarget}
                    onChange={(e) => setSimTarget(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Saldo inicial (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={simInitial}
                    onChange={(e) => setSimInitial(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Aporte mensal (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={simMonthly}
                    onChange={(e) => setSimMonthly(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Rentabilidade (% a.a.)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={simRate}
                    onChange={(e) => setSimRate(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Prazo limite (opcional)</Label>
                <Input
                  type="date"
                  value={simDeadline}
                  onChange={(e) => setSimDeadline(e.target.value)}
                />
              </div>

              <div className="rounded-2xl bg-[#FAF9F5] p-3 text-xs space-y-1 dark:bg-[#1F201E]">
                <p>
                  <strong>Previsão simulada:</strong>{" "}
                  {simResult.estimatedCompletionDate
                    ? `${formatDateBR(simResult.estimatedCompletionDate)} (${simResult.estimatedCompletionMonths} meses)`
                    : "Sem prazo definido (aporte zero)"}
                </p>
                {simResult.requiredMonthlyDeposit !== null && (
                  <p>
                    <strong>Aporte necessário p/ prazo:</strong>{" "}
                    {formatCurrency(simResult.requiredMonthlyDeposit)}/mês
                  </p>
                )}
              </div>

              <Button
                className="w-full"
                onClick={applySimulation}
                disabled={applyingSim}
              >
                {applyingSim ? "Aplicando..." : "Aplicar valores simulados à meta"}
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Transaction History */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Histórico de Movimentações</CardTitle>
          </CardHeader>
          <CardContent>
            {goal.transactions.length === 0 ? (
              <p className="py-4 text-center text-sm text-[#7F7572]">
                Nenhuma movimentação registrada manualmente ainda.
              </p>
            ) : (
              <div className="divide-y divide-[#D1C4C1]/50">
                {goal.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold">
                        {tx.type === "WITHDRAWAL"
                          ? "Retirada"
                          : tx.type === "EXTRAORDINARY"
                          ? "Aporte Extraordinário"
                          : "Aporte"}{" "}
                        {tx.description ? `— ${tx.description}` : ""}
                      </p>
                      <p className="text-xs text-[#7F7572]">
                        {formatDateBR(tx.date)}
                        {tx.linkedInvestmentId ? " • Vinculada a investimento" : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          tx.type === "WITHDRAWAL"
                            ? "font-mono font-bold text-[#AC3400]"
                            : "font-mono font-bold text-[#0E7C5B]"
                        }
                      >
                        {tx.type === "WITHDRAWAL" ? "- " : "+ "}
                        {formatCurrency(tx.amount)}
                      </span>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => handleDeleteTx(tx.id)}
                        aria-label="Excluir movimentação"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#BA1A1A]" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />
    </AppShell>
  );
}
