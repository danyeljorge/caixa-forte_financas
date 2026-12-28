"use client";

import * as React from "react";
import { Info } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatCurrency,
  formatReferenceMonth,
  getCurrentDateInputSP,
} from "@/lib/utils";
import type { CardPaymentType } from "@/lib/credit-cards";

interface InvoiceSummary {
  id: string;
  referenceMonth: string;
  purchasesTotal: number;
  installmentsTotal: number;
  feesTotal: number;
  refundsTotal: number;
  creditsAppliedTotal: number;
  paymentsTotal: number;
  remainingBalance: number;
  status: string;
}

interface CardPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cardId: string | null;
  defaultInvoiceId?: string | null;
  onPaid: () => void;
}

export function CardPaymentDialog({
  open,
  onOpenChange,
  cardId,
  defaultInvoiceId,
  onPaid,
}: CardPaymentDialogProps) {
  const [loading, setLoading] = React.useState(false);
  const [cardName, setCardName] = React.useState("");
  const [invoices, setInvoices] = React.useState<InvoiceSummary[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = React.useState("");
  const [paymentType, setPaymentType] = React.useState<CardPaymentType>("TOTAL");
  const [amount, setAmount] = React.useState("");
  const [date, setDate] = React.useState(getCurrentDateInputSP());
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !cardId) return;
    let active = true;
    setLoading(true);
    setError(null);
    setDate(getCurrentDateInputSP());
    setNotes("");

    fetch(`/api/credit-cards/${cardId}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setCardName(data.card?.name || "Cartão");
        const allInvoices: InvoiceSummary[] = data.invoices || [];
        const payable = allInvoices.filter(
          (i) => i.status !== "CANCELLED" && i.remainingBalance > 0
        );
        const list = payable.length > 0 ? payable : allInvoices.filter((i) => i.status !== "CANCELLED");
        setInvoices(list);

        const preferred =
          (defaultInvoiceId && list.find((i) => i.id === defaultInvoiceId)) ||
          list.find((i) => i.status === "OVERDUE") ||
          list.find((i) => i.status === "CLOSED") ||
          list[0];

        if (preferred) {
          setSelectedInvoiceId(preferred.id);
          setPaymentType("TOTAL");
          setAmount(
            preferred.remainingBalance > 0
              ? String(preferred.remainingBalance.toFixed(2))
              : ""
          );
        } else {
          setSelectedInvoiceId("");
          setPaymentType("ADVANCE");
          setAmount("");
        }
      })
      .catch(() => {
        if (active) setError("Erro ao carregar dados da fatura.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, cardId, defaultInvoiceId]);

  const selectedInvoice = invoices.find((i) => i.id === selectedInvoiceId) ?? null;
  const originalNet = selectedInvoice
    ? selectedInvoice.paymentsTotal + selectedInvoice.remainingBalance
    : 0;
  const numericAmount = Number(amount || 0);
  const excessPreview =
    selectedInvoice && numericAmount > selectedInvoice.remainingBalance
      ? numericAmount - selectedInvoice.remainingBalance
      : !selectedInvoice && numericAmount > 0
      ? numericAmount
      : 0;

  function handleSelectInvoice(invId: string) {
    setSelectedInvoiceId(invId);
    const inv = invoices.find((i) => i.id === invId);
    if (inv && paymentType === "TOTAL") {
      setAmount(inv.remainingBalance > 0 ? inv.remainingBalance.toFixed(2) : "");
    }
  }

  function handlePaymentTypeChange(nextType: CardPaymentType) {
    setPaymentType(nextType);
    if (nextType === "TOTAL" && selectedInvoice) {
      setAmount(
        selectedInvoice.remainingBalance > 0
          ? selectedInvoice.remainingBalance.toFixed(2)
          : ""
      );
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cardId) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/credit-cards/${cardId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: selectedInvoiceId || null,
          amount: numericAmount,
          date,
          paymentType,
          notes: notes.trim() || null,
          idempotencyKey: `ui-pay-${cardId}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Erro ao registrar pagamento.");
        return;
      }

      onOpenChange(false);
      onPaid();
    } catch {
      setError("Erro de conexão ao registrar pagamento.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => onOpenChange(false)}
      title={`Pagar Fatura — ${cardName}`}
      description="Registre pagamento total, parcial, antecipado ou superior ao saldo devedor."
      className="max-w-lg"
    >

        {loading ? (
          <div className="py-8 text-center text-sm text-[#5C5452] dark:text-[#A3AABF]">
            Carregando faturas...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {invoices.length > 0 && (
              <div>
                <Label htmlFor="pay-invoice">Fatura de Referência</Label>
                <select
                  id="pay-invoice"
                  value={selectedInvoiceId}
                  onChange={(e) => handleSelectInvoice(e.target.value)}
                  className="flex h-10 w-full rounded-xl border border-[#D1C4C1] dark:border-white/15 bg-white dark:bg-[#0F1219] px-3 py-2 text-sm mt-1"
                >
                  {invoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {formatReferenceMonth(inv.referenceMonth)} — Restante:{" "}
                      {formatCurrency(inv.remainingBalance)} ({inv.status})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedInvoice && (
              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F7F5F2] dark:bg-white/[0.03] p-3 border border-[#E5E2DD] dark:border-white/10 text-xs">
                <div>
                  <p className="text-[#5C5452] dark:text-[#A3AABF]">Valor Original</p>
                  <p className="font-bold text-sm">{formatCurrency(originalNet)}</p>
                </div>
                <div>
                  <p className="text-[#5C5452] dark:text-[#A3AABF]">Já Pago</p>
                  <p className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(selectedInvoice.paymentsTotal)}
                  </p>
                </div>
                <div>
                  <p className="text-[#5C5452] dark:text-[#A3AABF]">Restante</p>
                  <p className="font-bold text-sm text-[#AC3400] dark:text-[#FFB59D]">
                    {formatCurrency(selectedInvoice.remainingBalance)}
                  </p>
                </div>
              </div>
            )}

            <div>
              <Label>Tipo de Pagamento</Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-1">
                {(
                  [
                    { id: "TOTAL", label: "Total" },
                    { id: "PARTIAL", label: "Parcial" },
                    { id: "ADVANCE", label: "Antecipado" },
                    { id: "CUSTOM", label: "Personalizado" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handlePaymentTypeChange(t.id)}
                    className={`h-9 rounded-xl text-xs font-semibold border transition-colors ${
                      paymentType === t.id
                        ? "bg-[#141010] text-white dark:bg-white dark:text-[#090C15] border-transparent"
                        : "border-[#D1C4C1] dark:border-white/15"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="pay-amount">Valor do Pagamento (R$) *</Label>
                <Input
                  id="pay-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="pay-date">Data do Pagamento *</Label>
                <Input
                  id="pay-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
            </div>

            {excessPreview > 0 && (
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                <Info className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  O valor excede a fatura selecionada em{" "}
                  <strong>{formatCurrency(excessPreview)}</strong>. Caso não haja outras faturas em aberto, esse valor ficará registrado como{" "}
                  <strong>crédito excedente</strong> no cartão.
                </span>
              </div>
            )}

            <div>
              <Label htmlFor="pay-notes">Observações (opcional)</Label>
              <Input
                id="pay-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Pagamento antecipado para liberar limite"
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
              <Button type="submit" disabled={saving || numericAmount <= 0}>
                {saving ? "Confirmando..." : "Confirmar Pagamento"}
              </Button>
            </div>
          </form>
        )}
    </Dialog>
  );
}
