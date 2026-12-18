"use client";

import * as React from "react";
import {
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  Circle,
  Loader2,
  Banknote,
  Receipt,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import {
  cn,
  formatCurrency,
  formatReferenceMonth,
  getCurrentReferenceMonth,
} from "@/lib/utils";
import { getCached, invalidateCache, setCached } from "@/lib/client-cache";

interface IncomeItem {
  id: string;
  title: string;
  amount: number;
  expectedDay: number;
  isRecurring: boolean;
  referenceMonth: string | null;
}

interface BillItem {
  id: string;
  title: string;
  amount: number;
  dueDay: number;
  category: string;
  isRecurring: boolean;
  referenceMonth: string | null;
  payment: {
    id: string;
    isPaid: boolean;
    paidAt: string | null;
    paidAmount: number | null;
    referenceMonth: string;
  } | null;
}

const CATEGORIES = [
  "Moradia",
  "Energia / Água",
  "Internet / Celular",
  "Alimentação",
  "Transporte",
  "Cartão de Crédito",
  "Saúde",
  "Educação",
  "Assinaturas",
  "Investimento",
  "Outros",
];

export default function ContasPage() {
  const [month, setMonth] = React.useState(getCurrentReferenceMonth);
  const [incomes, setIncomes] = React.useState<IncomeItem[]>([]);
  const [bills, setBills] = React.useState<BillItem[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Income modal state
  const [incomeModalOpen, setIncomeModalOpen] = React.useState(false);
  const [editingIncome, setEditingIncome] = React.useState<IncomeItem | null>(null);
  const [incomeTitle, setIncomeTitle] = React.useState("");
  const [incomeAmount, setIncomeAmount] = React.useState("");
  const [incomeDay, setIncomeDay] = React.useState("5");
  const [incomeRecurring, setIncomeRecurring] = React.useState(true);
  const [savingIncome, setSavingIncome] = React.useState(false);

  // Bill modal state
  const [billModalOpen, setBillModalOpen] = React.useState(false);
  const [editingBill, setEditingBill] = React.useState<BillItem | null>(null);
  const [billTitle, setBillTitle] = React.useState("");
  const [billAmount, setBillAmount] = React.useState("");
  const [billDay, setBillDay] = React.useState("10");
  const [billCategory, setBillCategory] = React.useState("Moradia");
  const [billRecurring, setBillRecurring] = React.useState(true);
  const [savingBill, setSavingBill] = React.useState(false);

  const loadAll = React.useCallback(async (targetMonth: string) => {
    const incKey = "incomes";
    const billsKey = `bills:${targetMonth}`;
    const cachedInc = getCached<IncomeItem[]>(incKey);
    const cachedBills = getCached<BillItem[]>(billsKey);

    if (cachedInc) setIncomes(cachedInc);
    if (cachedBills) setBills(cachedBills);
    setLoading(!(cachedInc && cachedBills));

    try {
      const [incRes, billsRes] = await Promise.all([
        fetch("/api/incomes"),
        fetch(`/api/bills?month=${targetMonth}`),
      ]);
      if (incRes.ok) {
        const incJson = (await incRes.json()) as IncomeItem[];
        setCached(incKey, incJson);
        setIncomes(incJson);
      }
      if (billsRes.ok) {
        const billsJson = (await billsRes.json()) as BillItem[];
        setCached(billsKey, billsJson);
        setBills(billsJson);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadAll(month);
  }, [month, loadAll]);

  function openNewIncome() {
    setEditingIncome(null);
    setIncomeTitle("");
    setIncomeAmount("");
    setIncomeDay("5");
    setIncomeRecurring(true);
    setIncomeModalOpen(true);
  }

  function openEditIncome(item: IncomeItem) {
    setEditingIncome(item);
    setIncomeTitle(item.title);
    setIncomeAmount(String(item.amount));
    setIncomeDay(String(item.expectedDay));
    setIncomeRecurring(item.isRecurring);
    setIncomeModalOpen(true);
  }

  async function saveIncome(e: React.FormEvent) {
    e.preventDefault();
    setSavingIncome(true);
    try {
      const payload = {
        title: incomeTitle,
        amount: parseFloat(incomeAmount),
        expectedDay: parseInt(incomeDay, 10),
        isRecurring: incomeRecurring,
        referenceMonth: incomeRecurring ? null : month,
      };

      const res = await fetch(
        editingIncome ? `/api/incomes/${editingIncome.id}` : "/api/incomes",
        {
          method: editingIncome ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (res.ok) {
        invalidateCache("dashboard:");
        invalidateCache("incomes");
        setIncomeModalOpen(false);
        await loadAll(month);
      }
    } finally {
      setSavingIncome(false);
    }
  }

  async function deleteIncome(id: string) {
    if (!confirm("Excluir esta fonte de renda?")) return;
    await fetch(`/api/incomes/${id}`, { method: "DELETE" });
    await loadAll(month);
  }

  function openNewBill() {
    setEditingBill(null);
    setBillTitle("");
    setBillAmount("");
    setBillDay("10");
    setBillCategory("Moradia");
    setBillRecurring(true);
    setBillModalOpen(true);
  }

  function openEditBill(item: BillItem) {
    setEditingBill(item);
    setBillTitle(item.title);
    setBillAmount(String(item.amount));
    setBillDay(String(item.dueDay));
    setBillCategory(item.category);
    setBillRecurring(item.isRecurring);
    setBillModalOpen(true);
  }

  async function saveBill(e: React.FormEvent) {
    e.preventDefault();
    setSavingBill(true);
    try {
      const payload = {
        title: billTitle,
        amount: parseFloat(billAmount),
        dueDay: parseInt(billDay, 10),
        category: billCategory,
        isRecurring: billRecurring,
        referenceMonth: billRecurring ? null : month,
      };

      const res = await fetch(
        editingBill ? `/api/bills/${editingBill.id}` : "/api/bills",
        {
          method: editingBill ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (res.ok) {
        invalidateCache("dashboard:");
        invalidateCache("bills:");
        setBillModalOpen(false);
        await loadAll(month);
      }
    } finally {
      setSavingBill(false);
    }
  }

  async function deleteBill(id: string) {
    if (!confirm("Excluir esta conta?")) return;
    await fetch(`/api/bills/${id}`, { method: "DELETE" });
    await loadAll(month);
  }

  async function toggleBillPayment(paymentId: string) {
    await fetch(`/api/bill-payments/${paymentId}/toggle`, { method: "PATCH" });
    invalidateCache("dashboard:");
    invalidateCache("bills:");
    await loadAll(month);
  }

  const visibleIncomes = incomes.filter(
    (inc) => inc.isRecurring || inc.referenceMonth === month
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-headline text-2xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-[28px]">
              Contas & Salário
            </h1>
            <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B] sm:text-sm">
              Gerencie suas receitas e contas mensais ({formatReferenceMonth(month)})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="month-picker" className="text-xs text-[#4E4543] dark:text-[#9A8E8B]">
              Mês:
            </Label>
            <Input
              id="month-picker"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-40 bg-white dark:bg-[#1B1C1A]"
            />
          </div>
        </div>

        {/* Fontes de Renda */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-[#E3F5EE] text-[#0E7C5B] flex items-center justify-center">
                <Banknote className="h-4 w-4" />
              </div>
              <CardTitle>Fontes de Renda</CardTitle>
            </div>
            <Button size="sm" onClick={openNewIncome}>
              <Plus className="h-4 w-4" /> Nova Renda
            </Button>
          </CardHeader>
          <CardContent>
            {loading && incomes.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                <Loader2 className="mx-auto h-5 w-5 animate-spin" />
              </div>
            ) : visibleIncomes.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Nenhuma receita cadastrada.
              </p>
            ) : (
              <div className="divide-y divide-border/60">
                {visibleIncomes.map((inc) => (
                  <div
                    key={inc.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium">{inc.title}</p>
                        <Badge variant="outline" className="text-[10px]">
                          {inc.isRecurring ? "Recorrente" : "Avulsa"}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Recebimento previsto: dia {inc.expectedDay}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#0E7C5B]">
                        {formatCurrency(inc.amount)}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => openEditIncome(inc)}
                        aria-label="Editar renda"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => deleteIncome(inc.id)}
                        aria-label="Excluir renda"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-400" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Contas Mensais */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-[#FFEDE8] text-[#AC3400] flex items-center justify-center">
                <Receipt className="h-4 w-4" />
              </div>
              <CardTitle>Contas de {formatReferenceMonth(month)}</CardTitle>
            </div>
            <Button size="sm" onClick={openNewBill}>
              <Plus className="h-4 w-4" /> Nova Conta
            </Button>
          </CardHeader>
          <CardContent>
            {loading && bills.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                <Loader2 className="mx-auto h-5 w-5 animate-spin" />
              </div>
            ) : bills.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Nenhuma conta cadastrada para este mês.
              </p>
            ) : (
              <div className="divide-y divide-border/60">
                {bills.map((bill) => {
                  const isPaid = bill.payment?.isPaid ?? false;
                  return (
                    <div
                      key={bill.id}
                      className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p
                            className={cn(
                              "text-sm font-medium",
                              isPaid && "line-through text-muted-foreground"
                            )}
                          >
                            {bill.title}
                          </p>
                          <Badge variant="secondary" className="text-[10px]">
                            {bill.category}
                          </Badge>
                          {!bill.isRecurring && (
                            <Badge variant="outline" className="text-[10px]">
                              Avulsa
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Vencimento: dia {bill.dueDay}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 sm:justify-end">
                        <span className="text-sm font-semibold">
                          {formatCurrency(bill.amount)}
                        </span>
                        {bill.payment && (
                          <Button
                            size="sm"
                            variant={isPaid ? "emerald" : "outline"}
                            onClick={() => toggleBillPayment(bill.payment!.id)}
                          >
                            {isPaid ? (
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
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => openEditBill(bill)}
                          aria-label="Editar conta"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => deleteBill(bill.id)}
                          aria-label="Excluir conta"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-400" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Renda */}
      <Dialog
        open={incomeModalOpen}
        onClose={() => setIncomeModalOpen(false)}
        title={editingIncome ? "Editar Renda" : "Nova Fonte de Renda"}
      >
        <form onSubmit={saveIncome} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Descrição</Label>
            <Input
              required
              placeholder="Ex: Salário, Freelance..."
              value={incomeTitle}
              onChange={(e) => setIncomeTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="3500.00"
                value={incomeAmount}
                onChange={(e) => setIncomeAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Dia previsto (1-31)</Label>
              <Input
                type="number"
                min="1"
                max="31"
                required
                value={incomeDay}
                onChange={(e) => setIncomeDay(e.target.value)}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={incomeRecurring}
              onChange={(e) => setIncomeRecurring(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            Receita recorrente todo mês
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIncomeModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={savingIncome}>
              {savingIncome ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal Conta */}
      <Dialog
        open={billModalOpen}
        onClose={() => setBillModalOpen(false)}
        title={editingBill ? "Editar Conta" : "Nova Conta Mensal"}
      >
        <form onSubmit={saveBill} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Título da conta</Label>
            <Input
              required
              placeholder="Ex: Aluguel, Internet, Energia..."
              value={billTitle}
              onChange={(e) => setBillTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="150.00"
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Dia de vencimento (1-31)</Label>
              <Input
                type="number"
                min="1"
                max="31"
                required
                value={billDay}
                onChange={(e) => setBillDay(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Categoria</Label>
            <select
              value={billCategory}
              onChange={(e) => setBillCategory(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-[#D1C4C1] bg-[#FAF9F5] px-3.5 py-2 text-sm text-[#1B1C1A] dark:border-[#4E4543] dark:bg-[#121412] dark:text-[#E3E2DF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7C5B]/30"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-white text-[#1B1C1A] dark:bg-[#1B1C1A] dark:text-[#E3E2DF]">
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={billRecurring}
              onChange={(e) => setBillRecurring(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            Conta fixa/recorrente todo mês
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setBillModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={savingBill}>
              {savingBill ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </form>
      </Dialog>
    </AppShell>
  );
}
