"use client";

import * as React from "react";
import {
  Plus,
  Handshake,
  CheckCircle2,
  Circle,
  Trash2,
  ChevronDown,
  ChevronUp,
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
import {
  ConfirmDialog,
  type ConfirmDialogState,
} from "@/components/confirm-dialog";
import { cn, formatCurrency, formatDateBR } from "@/lib/utils";
import { getCached, invalidateCache, setCached } from "@/lib/client-cache";

interface DebtInstallmentItem {
  id: string;
  number: number;
  dueDate: string;
  amount: number;
  isPaid: boolean;
  paidAt: string | null;
}

interface DebtItem {
  id: string;
  creditor: string;
  description: string | null;
  originalAmount: number;
  status: "OPEN" | "NEGOTIATED" | "PAID_OFF";
  agreementType: "CASH" | "INSTALLMENTS" | null;
  agreedAmount: number | null;
  installmentsQty: number | null;
  installmentVal: number | null;
  paidOffAt: string | null;
  installments: DebtInstallmentItem[];
}

const STATUS_BADGE: Record<
  DebtItem["status"],
  { label: string; variant: "destructive" | "warning" | "default" }
> = {
  OPEN: { label: "Em aberto", variant: "destructive" },
  NEGOTIATED: { label: "Acordo ativo", variant: "warning" },
  PAID_OFF: { label: "Quitada", variant: "default" },
};

export default function DividasPage() {
  const [debts, setDebts] = React.useState<DebtItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [confirmState, setConfirmState] =
    React.useState<ConfirmDialogState | null>(null);
  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>({});

  // Nova dívida
  const [newDebtOpen, setNewDebtOpen] = React.useState(false);
  const [creditor, setCreditor] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [originalAmount, setOriginalAmount] = React.useState("");
  const [newCashAmount, setNewCashAmount] = React.useState("");
  const [newIsInstallment, setNewIsInstallment] = React.useState(false);
  const [newInstallmentVal, setNewInstallmentVal] = React.useState("");
  const [newInstallmentsQty, setNewInstallmentsQty] = React.useState("6");
  const [newFirstDueDate, setNewFirstDueDate] = React.useState(() => {
    const now = new Date();
    return now.toISOString().slice(0, 10);
  });
  const [newMarkAsPaidOff, setNewMarkAsPaidOff] = React.useState(false);
  const [savingDebt, setSavingDebt] = React.useState(false);

  // Editar dívida
  const [editingDebt, setEditingDebt] = React.useState<DebtItem | null>(null);
  const [editCreditor, setEditCreditor] = React.useState("");
  const [editDescription, setEditDescription] = React.useState("");
  const [editOriginalAmount, setEditOriginalAmount] = React.useState("");
  const [editCashAmount, setEditCashAmount] = React.useState("");
  const [savingEditDebt, setSavingEditDebt] = React.useState(false);

  // Registrar Acordo
  const [agreementDebt, setAgreementDebt] = React.useState<DebtItem | null>(null);
  const [agreementType, setAgreementType] = React.useState<"CASH" | "INSTALLMENTS">(
    "INSTALLMENTS"
  );
  const [cashAmount, setCashAmount] = React.useState("");
  const [markAsPaid, setMarkAsPaid] = React.useState(true);
  const [installmentVal, setInstallmentVal] = React.useState("");
  const [installmentsQty, setInstallmentsQty] = React.useState("6");
  const [firstDueDate, setFirstDueDate] = React.useState(() => {
    const now = new Date();
    return now.toISOString().slice(0, 10);
  });
  const [savingAgreement, setSavingAgreement] = React.useState(false);

  const loadDebts = React.useCallback(async () => {
    const cached = getCached<DebtItem[]>("debts");
    if (cached) {
      setDebts(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch("/api/debts");
      if (res.ok) {
        const json = (await res.json()) as DebtItem[];
        setCached("debts", json);
        setDebts(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadDebts();
  }, [loadDebts]);

  async function handleCreateDebt(e: React.FormEvent) {
    e.preventDefault();
    setSavingDebt(true);
    try {
      const parsedInstVal = parseFloat(newInstallmentVal || "0");
      const parsedInstQty = parseInt(newInstallmentsQty || "0", 10);
      const parsedOriginal = parseFloat(originalAmount || "0");
      const parsedCash = parseFloat(newCashAmount || "0");

      const effectiveOriginal = newIsInstallment
        ? parsedOriginal > 0
          ? parsedOriginal
          : Number((parsedInstVal * parsedInstQty).toFixed(2))
        : parsedOriginal > 0
          ? parsedOriginal
          : parsedCash;

      const effectiveAgreedAmount =
        !newIsInstallment &&
        parsedCash > 0 &&
        parsedOriginal > 0 &&
        parsedCash !== parsedOriginal
          ? parsedCash
          : undefined;

      const paymentMode = newIsInstallment
        ? "INSTALLMENTS"
        : newMarkAsPaidOff
          ? "PAID_OFF"
          : "OPEN";

      const res = await fetch("/api/debts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creditor,
          description: description || null,
          originalAmount: effectiveOriginal,
          ...(effectiveAgreedAmount !== undefined
            ? { agreedAmount: effectiveAgreedAmount }
            : {}),
          paymentMode,
          markAsPaid: newMarkAsPaidOff,
          ...(newIsInstallment
            ? {
                installmentVal: parsedInstVal,
                installmentsQty: parsedInstQty,
                firstDueDate: newFirstDueDate,
              }
            : {}),
        }),
      });
      if (res.ok) {
        const created = (await res.json()) as DebtItem;
        invalidateCache("debts");
        invalidateCache("dashboard:");
        setNewDebtOpen(false);
        setCreditor("");
        setDescription("");
        setOriginalAmount("");
        setNewCashAmount("");
        setNewIsInstallment(false);
        setNewInstallmentVal("");
        setNewInstallmentsQty("6");
        setNewMarkAsPaidOff(false);
        if (created.installments?.length > 0) {
          setExpandedIds((prev) => ({ ...prev, [created.id]: true }));
        }
        await loadDebts();
      }
    } finally {
      setSavingDebt(false);
    }
  }

  async function markDebtAsPaidOff(debtId: string) {
    await fetch(`/api/debts/${debtId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAsPaidOff: true }),
    });
    invalidateCache("debts");
    invalidateCache("dashboard:");
    await loadDebts();
  }

  function openEditDebtModal(debt: DebtItem) {
    setEditingDebt(debt);
    setEditCreditor(debt.creditor);
    setEditDescription(debt.description ?? "");
    setEditOriginalAmount(String(debt.originalAmount));
    setEditCashAmount(
      debt.agreedAmount !== null && debt.agreementType !== "INSTALLMENTS"
        ? String(debt.agreedAmount)
        : ""
    );
  }

  async function handleSaveEditDebt(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDebt) return;
    setSavingEditDebt(true);
    try {
      const parsedOriginal = parseFloat(editOriginalAmount || "0");
      const parsedCash = parseFloat(editCashAmount || "0");

      const payload: Record<string, unknown> = {
        creditor: editCreditor,
        description: editDescription || null,
        originalAmount: parsedOriginal,
      };

      if (editingDebt.agreementType !== "INSTALLMENTS") {
        payload.agreedAmount =
          parsedCash > 0 && parsedCash !== parsedOriginal ? parsedCash : null;
      }

      const res = await fetch(`/api/debts/${editingDebt.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        invalidateCache("debts");
        invalidateCache("dashboard:");
        setEditingDebt(null);
        await loadDebts();
      }
    } finally {
      setSavingEditDebt(false);
    }
  }

  function openAgreementModal(debt: DebtItem) {
    setAgreementDebt(debt);
    setAgreementType("INSTALLMENTS");
    setCashAmount(String(debt.agreedAmount ?? debt.originalAmount));
    setMarkAsPaid(true);
    setInstallmentVal("");
    setInstallmentsQty("6");
  }

  async function handleSaveAgreement(e: React.FormEvent) {
    e.preventDefault();
    if (!agreementDebt) return;
    setSavingAgreement(true);
    try {
      const payload =
        agreementType === "CASH"
          ? {
              agreementType: "CASH",
              agreedAmount: parseFloat(cashAmount),
              markAsPaid,
            }
          : {
              agreementType: "INSTALLMENTS",
              installmentVal: parseFloat(installmentVal),
              installmentsQty: parseInt(installmentsQty, 10),
              firstDueDate,
            };

      const res = await fetch(`/api/debts/${agreementDebt.id}/agreement`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        invalidateCache("debts");
        invalidateCache("dashboard:");
        const updatedId = agreementDebt.id;
        setAgreementDebt(null);
        setExpandedIds((prev) => ({ ...prev, [updatedId]: true }));
        await loadDebts();
      }
    } finally {
      setSavingAgreement(false);
    }
  }

  async function toggleInstallment(installmentId: string) {
    await fetch(`/api/debt-installments/${installmentId}/toggle`, {
      method: "PATCH",
    });
    invalidateCache("debts");
    invalidateCache("dashboard:");
    await loadDebts();
  }

  function deleteDebt(id: string) {
    setConfirmState({
      title: "Excluir dívida",
      description: "Tem certeza que deseja excluir esta dívida e todas as suas parcelas?",
      confirmLabel: "Excluir",
      variant: "destructive",
      onConfirm: async () => {
        await fetch(`/api/debts/${id}`, { method: "DELETE" });
        invalidateCache("debts");
        invalidateCache("dashboard:");
        await loadDebts();
      },
    });
  }

  const totalOpenOriginal = debts
    .filter((d) => d.status === "OPEN")
    .reduce((acc, d) => acc + d.originalAmount, 0);

  const openNonInstallmentDebts = debts.filter(
    (d) => d.status !== "PAID_OFF" && d.agreementType !== "INSTALLMENTS"
  );
  const totalOpenCash = openNonInstallmentDebts.reduce(
    (acc, d) => acc + (d.agreedAmount ?? d.originalAmount),
    0
  );
  const totalOpenCashSavings = openNonInstallmentDebts.reduce(
    (acc, d) => acc + Math.max(0, d.originalAmount - (d.agreedAmount ?? d.originalAmount)),
    0
  );

  const totalRemainingInstallments = debts
    .flatMap((d) => d.installments)
    .filter((i) => !i.isPaid)
    .reduce((acc, i) => acc + i.amount, 0);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-headline text-2xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-[28px]">
              Dívidas & Acordos Serasa
            </h1>
            <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B] sm:text-sm">
              Controle dívidas em aberto, negocie acordos à vista ou parcelados e dê baixa nas parcelas
            </p>
          </div>
          <Button onClick={() => setNewDebtOpen(true)}>
            <Plus className="h-4 w-4" /> Cadastrar Dívida
          </Button>
        </div>

        {/* Resumo */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-[#4E4543] dark:text-[#9A8E8B]">
                Total em Aberto (sem acordo)
              </p>
              <p className="mt-1.5 font-headline text-2xl font-bold text-[#BA1A1A]">
                {formatCurrency(totalOpenOriginal)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-[#4E4543] dark:text-[#9A8E8B]">
                Total à Vista (com desconto)
              </p>
              <p className="mt-1.5 font-headline text-2xl font-bold text-[#0E7C5B]">
                {formatCurrency(totalOpenCash)}
              </p>
              {totalOpenCashSavings > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Desconto total: {formatCurrency(totalOpenCashSavings)}
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-[#4E4543] dark:text-[#9A8E8B]">
                Saldo Restante em Acordos
              </p>
              <p className="mt-1.5 font-headline text-2xl font-bold text-[#AC3400]">
                {formatCurrency(totalRemainingInstallments)}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Lista de Dívidas */}
        {loading && debts.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          </div>
        ) : debts.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Nenhuma dívida cadastrada. Tudo limpo por aqui!
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {debts.map((debt) => {
              const badge = STATUS_BADGE[debt.status];
              const isExpanded = Boolean(expandedIds[debt.id]);
              const paidCount = debt.installments.filter((i) => i.isPaid).length;
              const discountValue =
                debt.agreedAmount !== null && debt.originalAmount > debt.agreedAmount
                  ? debt.originalAmount - debt.agreedAmount
                  : 0;
              const discountPercent =
                discountValue > 0 && debt.originalAmount > 0
                  ? Math.round((discountValue / debt.originalAmount) * 100)
                  : 0;

              return (
                <Card key={debt.id}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="text-base">{debt.creditor}</CardTitle>
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </div>
                        {debt.description && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {debt.description}
                          </p>
                        )}
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span>
                            Original:{" "}
                            <strong className="text-foreground">
                              {formatCurrency(debt.originalAmount)}
                            </strong>
                          </span>
                          {debt.agreedAmount !== null && (
                            <span>
                              {debt.agreementType === "CASH" ? "À vista:" : "Acordo:"}{" "}
                              <strong className="text-[#0E7C5B]">
                                {formatCurrency(debt.agreedAmount)}
                              </strong>
                            </span>
                          )}
                          {discountValue > 0 && (
                            <span>
                              Desconto:{" "}
                              <strong className="text-[#0E7C5B]">
                                {formatCurrency(discountValue)} ({discountPercent}%)
                              </strong>
                            </span>
                          )}
                          {debt.agreementType === "INSTALLMENTS" && (
                            <span>
                              Parcelas:{" "}
                              <strong className="text-foreground">
                                {paidCount}/{debt.installmentsQty} pagas
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {debt.status !== "PAID_OFF" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => markDebtAsPaidOff(debt.id)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#0E7C5B]" />
                              Quitar
                            </Button>
                            <Button
                              size="sm"
                              variant="emerald"
                              onClick={() => openAgreementModal(debt)}
                            >
                              <Handshake className="h-3.5 w-3.5" />
                              Registrar Acordo
                            </Button>
                          </>
                        )}
                        {debt.installments.length > 0 && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setExpandedIds((prev) => ({
                                ...prev,
                                [debt.id]: !isExpanded,
                              }))
                            }
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" /> Ocultar
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" /> Parcelas
                              </>
                            )}
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => openEditDebtModal(debt)}
                          aria-label="Editar dívida"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => deleteDebt(debt.id)}
                          aria-label="Excluir dívida"
                        >
                          <Trash2 className="h-4 w-4 text-red-400" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  {isExpanded && debt.installments.length > 0 && (
                    <CardContent className="border-t border-border/60 pt-3">
                      <div className="divide-y divide-border/50">
                        {debt.installments.map((inst) => (
                          <div
                            key={inst.id}
                            className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
                          >
                            <div>
                              <p
                                className={cn(
                                  "text-sm font-medium",
                                  inst.isPaid && "line-through text-muted-foreground"
                                )}
                              >
                                Parcela {inst.number}/{debt.installmentsQty}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Vencimento: {formatDateBR(inst.dueDate)}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-semibold tabular-nums">
                                {formatCurrency(inst.amount)}
                              </span>
                              <Button
                                size="sm"
                                variant={inst.isPaid ? "emerald" : "outline"}
                                onClick={() => toggleInstallment(inst.id)}
                              >
                                {inst.isPaid ? (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Paga
                                  </>
                                ) : (
                                  <>
                                    <Circle className="h-3.5 w-3.5" />
                                    Quitar
                                  </>
                                )}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Nova Dívida */}
      <Dialog
        open={newDebtOpen}
        onClose={() => setNewDebtOpen(false)}
        title="Cadastrar Dívida"
      >
        <form onSubmit={handleCreateDebt} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Credor</Label>
            <Input
              required
              placeholder="Ex: Banco X, Cartão Loja Y..."
              value={creditor}
              onChange={(e) => setCreditor(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setNewIsInstallment(false)}
              className={cn(
                "rounded-full border p-2 text-xs font-semibold transition-colors sm:text-sm",
                !newIsInstallment
                  ? "border-[#141010] bg-[#141010] text-white dark:border-[#E3E2DF] dark:bg-[#E3E2DF] dark:text-[#121412]"
                  : "border-[#D1C4C1] text-[#4E4543] hover:bg-[#EFEEEA] dark:border-[#4E4543] dark:text-[#9A8E8B] dark:hover:bg-[#292A28]"
              )}
            >
              À Vista / Em Aberto
            </button>
            <button
              type="button"
              onClick={() => setNewIsInstallment(true)}
              className={cn(
                "rounded-full border p-2 text-xs font-semibold transition-colors sm:text-sm",
                newIsInstallment
                  ? "border-[#141010] bg-[#141010] text-white dark:border-[#E3E2DF] dark:bg-[#E3E2DF] dark:text-[#121412]"
                  : "border-[#D1C4C1] text-[#4E4543] hover:bg-[#EFEEEA] dark:border-[#4E4543] dark:text-[#9A8E8B] dark:hover:bg-[#292A28]"
              )}
            >
              Parcelado
            </button>
          </div>

          {!newIsInstallment ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Valor à vista (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="1850.00"
                  value={newCashAmount}
                  onChange={(e) => setNewCashAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Valor real da conta (opcional)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="Se diferente do à vista"
                  value={originalAmount}
                  onChange={(e) => setOriginalAmount(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-[#D1C4C1]/60 bg-[#FAF9F5] p-3.5 dark:border-[#4E4543]/60 dark:bg-[#121412]">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Valor da parcela (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="199.90"
                    value={newInstallmentVal}
                    onChange={(e) => setNewInstallmentVal(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Qtd. de vezes</Label>
                  <Input
                    type="number"
                    min="1"
                    max="120"
                    required
                    value={newInstallmentsQty}
                    onChange={(e) => setNewInstallmentsQty(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>1º vencimento</Label>
                  <Input
                    type="date"
                    required
                    value={newFirstDueDate}
                    onChange={(e) => setNewFirstDueDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Valor original (opcional)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="Se diferente do total"
                    value={originalAmount}
                    onChange={(e) => setOriginalAmount(e.target.value)}
                  />
                </div>
              </div>
              {newInstallmentVal && newInstallmentsQty && (
                <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B]">
                  Total parcelado:{" "}
                  <strong className="text-[#0E7C5B] dark:text-[#6EE7B7]">
                    {formatCurrency(
                      parseFloat(newInstallmentVal || "0") *
                        parseInt(newInstallmentsQty || "0", 10)
                    )}
                  </strong>{" "}
                  em {newInstallmentsQty}x mensais (você poderá quitar parcela por parcela).
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Observação (opcional)</Label>
            <Input
              placeholder="Ex: Negociação Serasa Limpa Nome"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={newMarkAsPaidOff}
              onChange={(e) => setNewMarkAsPaidOff(e.target.checked)}
              className="h-4 w-4 accent-[#0E7C5B]"
            />
            Marcar dívida como quitada
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setNewDebtOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={savingDebt}>
              {savingDebt ? "Salvando..." : "Cadastrar"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal Registrar Acordo */}
      <Dialog
        open={Boolean(agreementDebt)}
        onClose={() => setAgreementDebt(null)}
        title={`Registrar Acordo — ${agreementDebt?.creditor ?? ""}`}
        description={`Valor original: ${formatCurrency(agreementDebt?.originalAmount)}`}
      >
        <form onSubmit={handleSaveAgreement} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAgreementType("CASH")}
              className={cn(
                "rounded-full border p-2.5 text-sm font-semibold transition-colors",
                agreementType === "CASH"
                  ? "border-[#141010] bg-[#141010] text-white"
                  : "border-[#D1C4C1] text-[#4E4543] hover:bg-[#EFEEEA]"
              )}
            >
              À Vista (Desconto)
            </button>
            <button
              type="button"
              onClick={() => setAgreementType("INSTALLMENTS")}
              className={cn(
                "rounded-full border p-2.5 text-sm font-semibold transition-colors",
                agreementType === "INSTALLMENTS"
                  ? "border-[#141010] bg-[#141010] text-white"
                  : "border-[#D1C4C1] text-[#4E4543] hover:bg-[#EFEEEA]"
              )}
            >
              Parcelado
            </button>
          </div>

          {agreementType === "CASH" ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Valor negociado à vista (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={cashAmount}
                  onChange={(e) => setCashAmount(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={markAsPaid}
                  onChange={(e) => setMarkAsPaid(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                Já foi pago? Marcar dívida como quitada (PAID_OFF)
              </label>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Valor da parcela (R$)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="199.90"
                    value={installmentVal}
                    onChange={(e) => setInstallmentVal(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Qtd. de parcelas</Label>
                  <Input
                    type="number"
                    min="1"
                    max="120"
                    required
                    value={installmentsQty}
                    onChange={(e) => setInstallmentsQty(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Data da 1ª parcela</Label>
                <Input
                  type="date"
                  required
                  value={firstDueDate}
                  onChange={(e) => setFirstDueDate(e.target.value)}
                />
              </div>
              {installmentVal && installmentsQty && (
                <p className="rounded-xl bg-secondary/60 p-3 text-xs text-muted-foreground">
                  Total do acordo:{" "}
                  <strong className="text-primary">
                    {formatCurrency(
                      parseFloat(installmentVal || "0") *
                        parseInt(installmentsQty || "0", 10)
                    )}
                  </strong>{" "}
                  em {installmentsQty}x mensais geradas automaticamente.
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAgreementDebt(null)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={savingAgreement}>
              {savingAgreement ? "Gerando..." : "Confirmar Acordo"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal Editar Dívida */}
      <Dialog
        open={Boolean(editingDebt)}
        onClose={() => setEditingDebt(null)}
        title="Editar Dívida"
      >
        <form onSubmit={handleSaveEditDebt} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Credor</Label>
            <Input
              required
              placeholder="Ex: Banco X, Cartão Loja Y..."
              value={editCreditor}
              onChange={(e) => setEditCreditor(e.target.value)}
            />
          </div>

          {editingDebt?.agreementType !== "INSTALLMENTS" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Valor real da conta (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={editOriginalAmount}
                  onChange={(e) => setEditOriginalAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Valor à vista (opcional)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="Se houver desconto"
                  value={editCashAmount}
                  onChange={(e) => setEditCashAmount(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>Valor original (R$)</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={editOriginalAmount}
                onChange={(e) => setEditOriginalAmount(e.target.value)}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Observação (opcional)</Label>
            <Input
              placeholder="Ex: Negociação Serasa Limpa Nome"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingDebt(null)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={savingEditDebt}>
              {savingEditDebt ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        state={confirmState}
        onClose={() => setConfirmState(null)}
      />
    </AppShell>
  );
}
