"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Pencil, Trash2, TrendingUp, Building2, Loader2, CandlestickChart } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/utils";
import { getCached, invalidateCache, setCached } from "@/lib/client-cache";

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
  }, [loadInvestments]);

  function openNew() {
    setEditing(null);
    setName("");
    setType("CDI / CDB");
    setInstitution("");
    setCurrentBalance("");
    setMonthlyDeposit("");
    setExpectedAnnualRate("11.5");
    setTargetMonths("24");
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
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        type,
        institution,
        currentBalance: parseFloat(currentBalance || "0"),
        monthlyDeposit: parseFloat(monthlyDeposit || "0"),
        expectedAnnualRate: parseFloat(expectedAnnualRate || "0"),
        targetMonths: parseInt(targetMonths || "12", 10),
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
        invalidateCache("investments");
        invalidateCache("dashboard:");
        setModalOpen(false);
        await loadInvestments();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Remover este ativo da carteira?")) return;
    await fetch(`/api/investments/${id}`, { method: "DELETE" });
    invalidateCache("investments");
    invalidateCache("dashboard:");
    await loadInvestments();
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

                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold tabular-nums">
                            {formatCurrency(inv.currentBalance)}
                          </span>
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
    </AppShell>
  );
}
