"use client";

import * as React from "react";
import Link from "next/link";
import {
  Plus,
  Minus,
  Pencil,
  Trash2,
  TrendingUp,
  Building2,
  Loader2,
  CandlestickChart,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import {
  ConfirmDialog,
  type ConfirmDialogState,
} from "@/components/confirm-dialog";
import { formatCurrency, getCurrentReferenceMonth } from "@/lib/utils";
import { getCached, invalidateCache, setCached } from "@/lib/client-cache";
import { GOAL_CATEGORIES, type GoalPriorityType } from "@/lib/goals-calc";

interface InvestmentItem {
  id: string;
  name: string;
  type: string;
  institution: string;
  currentBalance: number;
  monthlyDeposit: number;
  expectedAnnualRate: number;
  targetMonths: number;
}

const ASSET_TYPES = ["CDI / CDB", "Tesouro Selic", "FII", "Ações", "LCI / LCA", "Reserva / Caixinha", "Outros"];

function simulateCompoundGrowth(
  investments: InvestmentItem[],
  months: number
): { projectedTotal: number; totalInvested: number; totalInterest: number } {
  let projectedTotal = 0;
  let totalInvested = 0;

  for (const inv of investments) {
    const monthlyRate = Math.pow(1 + inv.expectedAnnualRate / 100, 1 / 12) - 1;
    let balance = inv.currentBalance;
    totalInvested += inv.currentBalance + inv.monthlyDeposit * months;

    for (let m = 0; m < months; m++) {
      balance = balance * (1 + monthlyRate) + inv.monthlyDeposit;
    }
    projectedTotal += balance;
  }

  return {
    projectedTotal,
    totalInvested,
    totalInterest: Math.max(0, projectedTotal - totalInvested),
  };
}

export default function InvestimentosPage() {
  const [investments, setInvestments] = React.useState<InvestmentItem[]>([]);
  const [freeBalance, setFreeBalance] = React.useState<number | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [groupBy, setGroupBy] = React.useState<"institution" | "type">("institution");
  const [projectionMonths, setProjectionMonths] = React.useState(24);

  // Modal state
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<InvestmentItem | null>(null);
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState("CDI / CDB");
  const [institution, setInstitution] = React.useState("");
  const [currentBalance, setCurrentBalance] = React.useState("");
  const [monthlyDeposit, setMonthlyDeposit] = React.useState("");
  const [expectedAnnualRate, setExpectedAnnualRate] = React.useState("11.5");
  const [targetMonths, setTargetMonths] = React.useState("24");
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  // Move (Aportar / Resgatar) modal state
  const [moveModalOpen, setMoveModalOpen] = React.useState(false);
  const [movingInv, setMovingInv] = React.useState<InvestmentItem | null>(null);
  const [moveType, setMoveType] = React.useState<"DEPOSIT" | "WITHDRAW">("DEPOSIT");
  const [moveAmount, setMoveAmount] = React.useState("");
  const [moveError, setMoveError] = React.useState<string | null>(null);
  const [moving, setMoving] = React.useState(false);
  const [confirmState, setConfirmState] =
    React.useState<ConfirmDialogState | null>(null);
  const [createGoal, setCreateGoal] = React.useState(false);
  const [goalCategory, setGoalCategory] = React.useState<string>(GOAL_CATEGORIES[0]);
  const [goalTargetAmount, setGoalTargetAmount] = React.useState("");
  const [goalPriority, setGoalPriority] = React.useState<GoalPriorityType>("MEDIUM");

  const loadAccountBalance = React.useCallback(async () => {
    try {
      const month = getCurrentReferenceMonth();
      const res = await fetch(`/api/dashboard?month=${month}`);
      if (res.ok) {
        const json = (await res.json()) as { freeBalance?: number };
        if (typeof json.freeBalance === "number") {
          setFreeBalance(json.freeBalance);
        }
      }
    } catch {
      // ignore non-critical balance preview error
    }
  }, []);

  const loadInvestments = React.useCallback(async () => {
    const cached = getCached<InvestmentItem[]>("investments");
    if (cached) {
      setInvestments(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch("/api/investments");
      if (res.ok) {
        const json = (await res.json()) as InvestmentItem[];
        setCached("investments", json);
        setInvestments(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadInvestments();
    loadAccountBalance();
  }, [loadInvestments, loadAccountBalance]);

  function openNew() {
    setEditing(null);
    setName("");
    setType("CDI / CDB");
    setInstitution("");
    setCurrentBalance("");
    setMonthlyDeposit("");
    setExpectedAnnualRate("11.5");
    setTargetMonths("24");
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(inv: InvestmentItem) {
    setEditing(inv);
    setName(inv.name);
    setType(inv.type);
    setInstitution(inv.institution);
    setCurrentBalance(String(inv.currentBalance));
    setMonthlyDeposit(String(inv.monthlyDeposit));
    setExpectedAnnualRate(String(inv.expectedAnnualRate));
    setTargetMonths(String(inv.targetMonths));
    setFormError(null);
    setModalOpen(true);
  }

  function openMove(inv: InvestmentItem, initialType: "DEPOSIT" | "WITHDRAW") {
    setMovingInv(inv);
    setMoveType(initialType);
    setMoveAmount(
      initialType === "DEPOSIT" && inv.monthlyDeposit > 0
        ? String(inv.monthlyDeposit)
        : ""
    );
    setMoveError(null);
    setMoveModalOpen(true);
  }

  function invalidateRelatedCaches() {
    invalidateCache("investments");
    invalidateCache("dashboard:");
    invalidateCache("bills:");
    invalidateCache("incomes");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name,
        type,
        institution,
        currentBalance: parseFloat(currentBalance || "0"),
        monthlyDeposit: parseFloat(monthlyDeposit || "0"),
        expectedAnnualRate: parseFloat(expectedAnnualRate || "0"),
        targetMonths: parseInt(targetMonths || "12", 10),
        ...(!editing && createGoal
          ? {
              createGoal: true,
              goalCategory,
              goalTargetAmount: goalTargetAmount
                ? parseFloat(goalTargetAmount)
                : undefined,
              goalPriority,
            }
          : {}),
      };

      const res = await fetch(
        editing ? `/api/investments/${editing.id}` : "/api/investments",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (res.ok) {
        invalidateRelatedCaches();
        setModalOpen(false);
        await Promise.all([loadInvestments(), loadAccountBalance()]);
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setFormError(data.error ?? "Erro ao salvar investimento");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleMove(e: React.FormEvent) {
    e.preventDefault();
    if (!movingInv) return;
    setMoving(true);
    setMoveError(null);
    try {
      const parsedAmount = parseFloat(moveAmount || "0");
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        setMoveError("Informe um valor maior que zero.");
        return;
      }

      const res = await fetch(`/api/investments/${movingInv.id}/move`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: moveType,
          amount: parsedAmount,
        }),
      });

      if (res.ok) {
        invalidateRelatedCaches();
        setMoveModalOpen(false);
        await Promise.all([loadInvestments(), loadAccountBalance()]);
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setMoveError(data.error ?? "Erro ao movimentar investimento");
      }
    } finally {
      setMoving(false);
    }
  }

  function handleDelete(id: string) {
    setConfirmState({
      title: "Remover ativo",
      description: "Tem certeza que deseja remover este ativo da carteira?",
      confirmLabel: "Remover",
      variant: "destructive",
      onConfirm: async () => {
        await fetch(`/api/investments/${id}`, { method: "DELETE" });
        invalidateRelatedCaches();
        await Promise.all([loadInvestments(), loadAccountBalance()]);
      },
    });
  }

  const totalCurrent = investments.reduce((acc, i) => acc + i.currentBalance, 0);
  const totalMonthlyDeposit = investments.reduce((acc, i) => acc + i.monthlyDeposit, 0);
  const projection = simulateCompoundGrowth(investments, projectionMonths);

  const grouped = investments.reduce<Record<string, InvestmentItem[]>>((acc, inv) => {
    const key = groupBy === "institution" ? inv.institution : inv.type;
    if (!acc[key]) acc[key] = [];
    acc[key].push(inv);
    return acc;
  }, {});

  const yearsLabel =
    projectionMonths >= 12
      ? `${(projectionMonths / 12).toFixed(1).replace(".0", "")} ano(s)`
      : `${projectionMonths} mês(es)`;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-headline text-2xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-[28px]">
              Investimentos & Projeção
            </h1>
            <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B] sm:text-sm">
              Acompanhe sua carteira por instituição e simule juros compostos
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {freeBalance !== null && (
              <div className="flex items-center gap-1.5 rounded-full border border-[#D1C4C1]/70 bg-[#FAF9F5] px-3 py-1.5 text-xs dark:border-[#4E4543] dark:bg-[#1B1C1A]">
                <Wallet className="h-3.5 w-3.5 text-[#0E7C5B]" />
                <span className="text-[#4E4543] dark:text-[#9A8E8B]">Saldo em conta:</span>
                <span
                  className={`font-semibold tabular-nums ${
                    freeBalance >= 0
                      ? "text-[#0E7C5B] dark:text-[#6EE7B7]"
                      : "text-[#BA1A1A] dark:text-[#FFB4AB]"
                  }`}
                >
                  {formatCurrency(freeBalance)}
                </span>
              </div>
            )}
            <Link href="/investimentos/bolsa">
              <Button variant="outline">
                <CandlestickChart className="h-4 w-4 text-[#0E7C5B]" /> Bolsa & Ações
              </Button>
            </Link>
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> Novo Ativo
            </Button>
          </div>
        </div>

        {/* Simulador de Projeção */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-full bg-[#E3F5EE] text-[#0E7C5B] flex items-center justify-center">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <CardTitle>Simulador de Juros Compostos</CardTitle>
              </div>
              <Badge>{projectionMonths} meses ({yearsLabel})</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <input
                type="range"
                min={1}
                max={360}
                step={1}
                value={projectionMonths}
                onChange={(e) => setProjectionMonths(Number(e.target.value))}
                className="w-full accent-[#0E7C5B] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-[#7F7572]">
                <span>1 mês</span>
                <span>10 anos (120m)</span>
                <span>20 anos (240m)</span>
                <span>30 anos (360m)</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-[#D1C4C1]/50 bg-[#FAF9F5] dark:border-[#4E4543]/50 dark:bg-[#1F201E] p-3.5">
                <p className="text-[11px] text-[#4E4543] dark:text-[#9A8E8B]">Patrimônio Atual</p>
                <p className="mt-1 font-headline text-base font-bold text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-lg">
                  {formatCurrency(totalCurrent)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D1C4C1]/50 bg-[#FAF9F5] dark:border-[#4E4543]/50 dark:bg-[#1F201E] p-3.5">
                <p className="text-[11px] text-[#4E4543] dark:text-[#9A8E8B]">Aporte Mensal</p>
                <p className="mt-1 font-headline text-base font-bold text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-lg">
                  {formatCurrency(totalMonthlyDeposit)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D1C4C1]/50 bg-[#FAF9F5] dark:border-[#4E4543]/50 dark:bg-[#1F201E] p-3.5">
                <p className="text-[11px] text-[#4E4543] dark:text-[#9A8E8B]">Ganho em Juros</p>
                <p className="mt-1 font-headline text-base font-bold text-[#0E7C5B] dark:text-[#6EE7B7] sm:text-lg">
                  +{formatCurrency(projection.totalInterest)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#0E7C5B]/25 bg-[#E3F5EE] dark:border-[#0E7C5B]/40 dark:bg-[#0E7C5B]/20 p-3.5">
                <p className="text-[11px] font-medium text-[#084C37] dark:text-[#6EE7B7]">
                  Patrimônio Projetado
                </p>
                <p className="mt-1 font-headline text-base font-extrabold text-[#084C37] dark:text-[#6EE7B7] sm:text-lg">
                  {formatCurrency(projection.projectedTotal)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Agrupamento */}
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#4E4543]">
            Ativos Cadastrados ({investments.length})
          </h2>
          <div className="flex rounded-full border border-[#D1C4C1]/70 bg-white dark:border-[#4E4543] dark:bg-[#1B1C1A] p-1 text-xs">
            <button
              type="button"
              onClick={() => setGroupBy("institution")}
              className={`rounded-full px-3.5 py-1 font-semibold transition-colors ${
                groupBy === "institution"
                  ? "bg-[#141010] text-white dark:bg-[#E3E2DF] dark:text-[#121412]"
                  : "text-[#4E4543] dark:text-[#9A8E8B]"
              }`}
            >
              Por Instituição
            </button>
            <button
              type="button"
              onClick={() => setGroupBy("type")}
              className={`rounded-full px-3.5 py-1 font-semibold transition-colors ${
                groupBy === "type"
                  ? "bg-[#141010] text-white dark:bg-[#E3E2DF] dark:text-[#121412]"
                  : "text-[#4E4543] dark:text-[#9A8E8B]"
              }`}
            >
              Por Tipo
            </button>
          </div>
        </div>

        {loading && investments.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          </div>
        ) : investments.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Nenhum ativo cadastrado ainda. Clique em <strong>Novo Ativo</strong> para começar.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {Object.entries(grouped).map(([groupName, items]) => {
              const groupSum = items.reduce((acc, i) => acc + i.currentBalance, 0);
              return (
                <Card key={groupName}>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-primary" />
                      <CardTitle className="text-sm sm:text-base">{groupName}</CardTitle>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#0E7C5B]">
                      {formatCurrency(groupSum)}
                    </span>
                  </CardHeader>
                  <CardContent className="divide-y divide-border/60">
                    {items.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium">{inv.name}</p>
                            <Badge variant="secondary" className="text-[10px]">
                              {groupBy === "institution" ? inv.type : inv.institution}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Aporte: {formatCurrency(inv.monthlyDeposit)}/mês • Taxa:{" "}
                            {inv.expectedAnnualRate}% a.a.
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 sm:gap-2">
                          <span className="mr-1 text-sm font-semibold tabular-nums">
                            {formatCurrency(inv.currentBalance)}
                          </span>
                          <Button
                            size="icon"
                            variant="outline"
                            onClick={() => openMove(inv, "DEPOSIT")}
                            title="Adicionar valor (Aportar)"
                            aria-label="Adicionar valor"
                            className="h-8 w-8 border-[#0E7C5B]/40 text-[#0E7C5B] hover:bg-[#E3F5EE] dark:text-[#6EE7B7] dark:hover:bg-[#0E7C5B]/20"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            onClick={() => openMove(inv, "WITHDRAW")}
                            title="Remover valor (Resgatar)"
                            aria-label="Remover valor"
                            className="h-8 w-8 border-[#AC3400]/30 text-[#AC3400] hover:bg-[#FFEDE8] dark:text-[#FFB4AB] dark:hover:bg-[#AC3400]/20"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => openEdit(inv)}
                            aria-label="Editar ativo"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleDelete(inv.id)}
                            aria-label="Excluir ativo"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-400" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Ativo */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Editar Ativo" : "Novo Investimento"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] px-3.5 py-2.5 text-xs font-medium text-[#93000A] dark:border-[#FFB4AB]/30 dark:bg-[#93000A]/30 dark:text-[#FFB4AB]">
              {formError}
            </div>
          )}
          {freeBalance !== null && (
            <div className="flex items-center justify-between rounded-xl border border-[#D1C4C1]/60 bg-[#FAF9F5] px-3 py-2 text-xs dark:border-[#4E4543] dark:bg-[#1F201E]">
              <span className="text-[#4E4543] dark:text-[#9A8E8B]">
                Saldo disponível em conta:
              </span>
              <span className="font-semibold tabular-nums text-[#0E7C5B] dark:text-[#6EE7B7]">
                {formatCurrency(freeBalance)}
              </span>
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Nome do ativo</Label>
            <Input
              required
              placeholder="Ex: Caixinha Reserva, Tesouro Selic 2029..."
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Instituição</Label>
              <Input
                required
                placeholder="Ex: Nubank, PicPay, XP..."
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-[#D1C4C1] bg-[#FAF9F5] px-3.5 py-2 text-sm text-[#1B1C1A] dark:border-[#4E4543] dark:bg-[#121412] dark:text-[#E3E2DF]"
              >
                {ASSET_TYPES.map((t) => (
                  <option key={t} value={t} className="bg-white dark:bg-[#1B1C1A]">
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Saldo atual (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={currentBalance}
                onChange={(e) => setCurrentBalance(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Aporte mensal (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={monthlyDeposit}
                onChange={(e) => setMonthlyDeposit(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Taxa anual esperada (%)</Label>
              <Input
                type="number"
                step="0.1"
                min="0"
                max="200"
                required
                value={expectedAnnualRate}
                onChange={(e) => setExpectedAnnualRate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Meta de prazo (meses)</Label>
              <Input
                type="number"
                min="1"
                max="600"
                required
                value={targetMonths}
                onChange={(e) => setTargetMonths(e.target.value)}
              />
            </div>
          </div>

          {!editing && (
            <div className="rounded-2xl border border-[#D1C4C1]/70 bg-[#FAF9F5] p-3 space-y-3 dark:border-[#4E4543] dark:bg-[#1F201E]">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={createGoal}
                  onChange={(e) => setCreateGoal(e.target.checked)}
                  className="h-4 w-4 accent-[#0E7C5B]"
                />
                Marcar como Objetivo Financeiro (aparece em Metas e Objetivos)
              </label>
              {createGoal && (
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={goalCategory}
                    onChange={(e) => setGoalCategory(e.target.value)}
                    className="flex h-9 rounded-xl border border-[#D1C4C1] bg-white px-2 text-xs dark:border-[#4E4543] dark:bg-[#121412]"
                  >
                    {GOAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Valor alvo (R$)"
                    value={goalTargetAmount}
                    onChange={(e) => setGoalTargetAmount(e.target.value)}
                  />
                  <select
                    value={goalPriority}
                    onChange={(e) => setGoalPriority(e.target.value as GoalPriorityType)}
                    className="flex h-9 rounded-xl border border-[#D1C4C1] bg-white px-2 text-xs dark:border-[#4E4543] dark:bg-[#121412]"
                  >
                    <option value="ESSENTIAL">Essencial</option>
                    <option value="HIGH">Alta</option>
                    <option value="MEDIUM">Média</option>
                    <option value="LOW">Baixa</option>
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal Movimentar (Adicionar / Remover) */}
      <Dialog
        open={moveModalOpen}
        onClose={() => setMoveModalOpen(false)}
        title={movingInv ? `Movimentar: ${movingInv.name}` : "Movimentar Investimento"}
      >
        {movingInv && (
          <form onSubmit={handleMove} className="space-y-4">
            {moveError && (
              <div className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] px-3.5 py-2.5 text-xs font-medium text-[#93000A] dark:border-[#FFB4AB]/30 dark:bg-[#93000A]/30 dark:text-[#FFB4AB]">
                {moveError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#D1C4C1]/60 bg-[#FAF9F5] p-1 dark:border-[#4E4543] dark:bg-[#121412]">
              <button
                type="button"
                onClick={() => {
                  setMoveType("DEPOSIT");
                  setMoveError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
                  moveType === "DEPOSIT"
                    ? "bg-[#0E7C5B] text-white"
                    : "text-[#4E4543] dark:text-[#9A8E8B]"
                }`}
              >
                <Plus className="h-3.5 w-3.5" /> Adicionar (Aporte)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoveType("WITHDRAW");
                  setMoveError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
                  moveType === "WITHDRAW"
                    ? "bg-[#AC3400] text-white"
                    : "text-[#4E4543] dark:text-[#9A8E8B]"
                }`}
              >
                <Minus className="h-3.5 w-3.5" /> Remover (Resgate)
              </button>
            </div>

            <div className="space-y-1.5 rounded-xl border border-[#D1C4C1]/60 bg-[#FAF9F5] px-3.5 py-2.5 text-xs dark:border-[#4E4543] dark:bg-[#1F201E]">
              <div className="flex items-center justify-between">
                <span className="text-[#4E4543] dark:text-[#9A8E8B]">
                  Saldo atual no ativo:
                </span>
                <span className="font-semibold tabular-nums text-[#1B1C1A] dark:text-[#E3E2DF]">
                  {formatCurrency(movingInv.currentBalance)}
                </span>
              </div>
              {freeBalance !== null && (
                <div className="flex items-center justify-between">
                  <span className="text-[#4E4543] dark:text-[#9A8E8B]">
                    Saldo disponível em conta:
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      freeBalance >= 0
                        ? "text-[#0E7C5B] dark:text-[#6EE7B7]"
                        : "text-[#BA1A1A] dark:text-[#FFB4AB]"
                    }`}
                  >
                    {formatCurrency(freeBalance)}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>
                  {moveType === "DEPOSIT" ? "Valor a adicionar (R$)" : "Valor a remover (R$)"}
                </Label>
                {moveType === "DEPOSIT" && movingInv.monthlyDeposit > 0 && (
                  <button
                    type="button"
                    onClick={() => setMoveAmount(String(movingInv.monthlyDeposit))}
                    className="text-[11px] font-medium text-[#0E7C5B] hover:underline dark:text-[#6EE7B7]"
                  >
                    Usar aporte mensal ({formatCurrency(movingInv.monthlyDeposit)})
                  </button>
                )}
              </div>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0,00"
                value={moveAmount}
                onChange={(e) => setMoveAmount(e.target.value)}
              />
              <p className="text-[11px] text-[#7F7572] dark:text-[#9A8E8B]">
                {moveType === "DEPOSIT"
                  ? "O valor será descontado do saldo em conta e registrado no extrato como Investimento (pago)."
                  : "O valor será subtraído do ativo e devolvido ao saldo da conta."}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setMoveModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={moving}>
                {moving
                  ? "Processando..."
                  : moveType === "DEPOSIT"
                  ? "Adicionar valor"
                  : "Remover valor"}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      <ConfirmDialog
        state={confirmState}
        onClose={() => setConfirmState(null)}
      />
    </AppShell>
  );
}
