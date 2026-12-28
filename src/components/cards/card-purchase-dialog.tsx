"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EXPENSE_CATEGORIES,
  formatCurrency,
  formatReferenceMonth,
  getCurrentDateInputSP,
} from "@/lib/utils";
import { resolveInvoiceCycle, splitInstallmentsExact } from "@/lib/credit-card-calc";
import type { CreditCardItem } from "@/components/cards/credit-card-visual";

interface CardPurchaseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: CreditCardItem[];
  defaultCardId?: string | null;
  onSaved: () => void;
}

export function CardPurchaseDialog({
  open,
  onOpenChange,
  cards,
  defaultCardId,
  onSaved,
}: CardPurchaseDialogProps) {
  const activeCards = React.useMemo(
    () => cards.filter((c) => c.isActive && !c.isArchived),
    [cards]
  );

  const [cardId, setCardId] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [category, setCategory] = React.useState<string>("Outros");
  const [date, setDate] = React.useState(getCurrentDateInputSP());
  const [isInstallment, setIsInstallment] = React.useState(false);
  const [installmentsCount, setInstallmentsCount] = React.useState("2");
  const [overrideMonth, setOverrideMonth] = React.useState("");
  const [allowOverLimit, setAllowOverLimit] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setDescription("");
    setAmount("");
    setCategory("Outros");
    setDate(getCurrentDateInputSP());
    setIsInstallment(false);
    setInstallmentsCount("2");
    setOverrideMonth("");
    setAllowOverLimit(false);
    setNotes("");
    setCardId(defaultCardId || activeCards[0]?.id || "");
  }, [open, defaultCardId, activeCards]);

  const selectedCard = activeCards.find((c) => c.id === cardId) ?? activeCards[0];
  const numericAmount = Number(amount || 0);
  const count = isInstallment ? Math.max(2, Number(installmentsCount || 2)) : 1;

  const autoCycle = React.useMemo(() => {
    if (!selectedCard || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    return resolveInvoiceCycle(
      new Date(`${date}T12:00:00.000Z`),
      selectedCard.closingDay,
      selectedCard.dueDay
    );
  }, [selectedCard, date]);

  const installmentPreview = React.useMemo(() => {
    if (!isInstallment || numericAmount <= 0 || count < 2) return null;
    try {
      const parts = splitInstallmentsExact(numericAmount, count);
      return { first: parts[0], last: parts[parts.length - 1], count };
    } catch {
      return null;
    }
  }, [isInstallment, numericAmount, count]);

  const isOverLimit =
    selectedCard && numericAmount > 0 && numericAmount > selectedCard.metrics.availableLimit;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCard) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/credit-cards/${selectedCard.id}/purchases`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          amount: numericAmount,
          category,
          date,
          installmentsCount: count,
          overrideReferenceMonth: overrideMonth || null,
          allowOverLimit,
          notes: notes.trim() || null,
          idempotencyKey: `ui-purchase-${selectedCard.id}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Erro ao registrar compra.");
        return;
      }

      onOpenChange(false);
      onSaved();
    } catch {
      setError("Erro de conexão ao registrar compra.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => onOpenChange(false)}
      title="Nova Compra no Cartão"
      description="O limite e a fatura correspondente serão atualizados automaticamente."
      className="max-w-lg max-h-[90vh] overflow-y-auto"
    >

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="purchase-card">Cartão Utilizado *</Label>
            <select
              id="purchase-card"
              value={cardId}
              onChange={(e) => setCardId(e.target.value)}
              className="flex h-10 w-full rounded-xl border border-[#D1C4C1] dark:border-white/15 bg-white dark:bg-[#0F1219] px-3 py-2 text-sm mt-1"
              required
            >
              {activeCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.institution}) — Disponível:{" "}
                  {formatCurrency(c.metrics.availableLimit)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="purchase-desc">Descrição da Compra *</Label>
            <Input
              id="purchase-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Faculdade, Supermercado, GitHub Copilot"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="purchase-amount">Valor Total (R$) *</Label>
              <Input
                id="purchase-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="150.00"
                required
              />
            </div>
            <div>
              <Label htmlFor="purchase-date">Data da Compra *</Label>
              <Input
                id="purchase-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="purchase-cat">Categoria *</Label>
              <select
                id="purchase-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-[#D1C4C1] dark:border-white/15 bg-white dark:bg-[#0F1219] px-3 py-2 text-sm mt-1"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Forma</Label>
              <div className="flex gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setIsInstallment(false)}
                  className={`flex-1 h-10 rounded-xl text-xs font-semibold border transition-colors ${
                    !isInstallment
                      ? "bg-[#141010] text-white dark:bg-white dark:text-[#090C15] border-transparent"
                      : "border-[#D1C4C1] dark:border-white/15"
                  }`}
                >
                  À Vista
                </button>
                <button
                  type="button"
                  onClick={() => setIsInstallment(true)}
                  className={`flex-1 h-10 rounded-xl text-xs font-semibold border transition-colors ${
                    isInstallment
                      ? "bg-[#141010] text-white dark:bg-white dark:text-[#090C15] border-transparent"
                      : "border-[#D1C4C1] dark:border-white/15"
                  }`}
                >
                  Parcelado
                </button>
              </div>
            </div>
          </div>

          {isInstallment && (
            <div className="rounded-2xl bg-[#F7F5F2] dark:bg-white/[0.03] p-3 border border-[#E5E2DD] dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="purchase-inst">Quantidade de Parcelas (2 a 60)</Label>
                <Input
                  id="purchase-inst"
                  type="number"
                  min="2"
                  max="60"
                  value={installmentsCount}
                  onChange={(e) => setInstallmentsCount(e.target.value)}
                  className="w-24 text-center"
                />
              </div>
              {installmentPreview && (
                <p className="text-xs text-[#5C5452] dark:text-[#A3AABF]">
                  {installmentPreview.count}x de{" "}
                  <strong>{formatCurrency(installmentPreview.first)}</strong>
                  {installmentPreview.first !== installmentPreview.last
                    ? ` (última de ${formatCurrency(installmentPreview.last)})`
                    : ""}
                  . O limite integral de {formatCurrency(numericAmount)} será comprometido e liberado conforme os pagamentos.
                </p>
              )}
            </div>
          )}

          {autoCycle && (
            <div className="rounded-2xl bg-[#F7F5F2] dark:bg-white/[0.03] p-3 border border-[#E5E2DD] dark:border-white/10 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[#5C5452] dark:text-[#A3AABF]">
                  Fatura de referência prevista:
                </span>
                <span className="font-semibold">
                  {formatReferenceMonth(overrideMonth || autoCycle.referenceMonth)}
                </span>
              </div>
              <div>
                <Label htmlFor="purchase-override" className="text-[11px]">
                  Corrigir mês da fatura (opcional, caso o banco lance em outro ciclo)
                </Label>
                <Input
                  id="purchase-override"
                  type="month"
                  value={overrideMonth}
                  onChange={(e) => setOverrideMonth(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>
            </div>
          )}

          {isOverLimit && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 p-3 space-y-2 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Valor excede o limite disponível ({formatCurrency(selectedCard.metrics.availableLimit)})
                </span>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowOverLimit}
                  onChange={(e) => setAllowOverLimit(e.target.checked)}
                />
                <span>
                  Registrar compra já realizada acima do limite (conciliação manual)
                </span>
              </label>
            </div>
          )}

          <div>
            <Label htmlFor="purchase-notes">Observações (opcional)</Label>
            <Input
              id="purchase-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalhes adicionais"
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 font-medium">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={saving || (Boolean(isOverLimit) && !allowOverLimit)}
            >
              {saving ? "Registrando..." : "Registrar Compra"}
            </Button>
          </div>
        </form>
    </Dialog>
  );
}
