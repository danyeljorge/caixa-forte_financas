"use client";

import * as React from "react";
import {
  Plus,
  ShoppingBag,
  CreditCard as CreditCardIcon,
  CalendarClock,
  Sparkles,
  Link2,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  CreditCardVisual,
  type CreditCardItem,
} from "@/components/cards/credit-card-visual";
import { CardFormDialog } from "@/components/cards/card-form-dialog";
import { CardPurchaseDialog } from "@/components/cards/card-purchase-dialog";
import { CardPaymentDialog } from "@/components/cards/card-payment-dialog";
import { formatCurrency, formatDateBR } from "@/lib/utils";

interface CardsOverviewResponse {
  cards: CreditCardItem[];
  summary: {
    activeCount: number;
    totalLimit: number;
    totalCommitted: number;
    totalAvailable: number;
    totalOpenInvoices: number;
    totalFutureObligations: number;
    totalExcessCredit: number;
    utilizationPercent: number;
    nextDueInvoice: {
      cardId: string;
      cardName: string;
      referenceMonth: string;
      dueDate: string;
      remainingBalance: number;
      status: string;
    } | null;
  };
  unlinkedCardBills: Array<{
    id: string;
    title: string;
    amount: number;
    dueDay: number;
    category: string;
  }>;
}

export default function CreditCardsPage() {
  const [data, setData] = React.useState<CardsOverviewResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [cardFormOpen, setCardFormOpen] = React.useState(false);
  const [editingCard, setEditingCard] = React.useState<CreditCardItem | null>(null);

  const [purchaseOpen, setPurchaseOpen] = React.useState(false);
  const [purchaseCardId, setPurchaseCardId] = React.useState<string | null>(null);

  const [paymentOpen, setPaymentOpen] = React.useState(false);
  const [paymentCardId, setPaymentCardId] = React.useState<string | null>(null);
  const [paymentInvoiceId, setPaymentInvoiceId] = React.useState<string | null>(null);

  const [archiveTarget, setArchiveTarget] = React.useState<CreditCardItem | null>(null);
  const [migratingBillId, setMigratingBillId] = React.useState<string | null>(null);
  const [migrateCardId, setMigrateCardId] = React.useState<string>("");

  const loadCards = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/credit-cards", { cache: "no-store" });
      if (!res.ok) throw new Error("Falha ao carregar cartões.");
      const json: CardsOverviewResponse = await res.json();
      setData(json);
      if (json.cards.length > 0 && !migrateCardId) {
        setMigrateCardId(json.cards[0].id);
      }
    } catch {
      setError("Não foi possível carregar seus cartões de crédito.");
    } finally {
      setLoading(false);
    }
  }, [migrateCardId]);

  React.useEffect(() => {
    loadCards();
  }, [loadCards]);

  async function handleArchiveConfirm() {
    if (!archiveTarget) return;
    await fetch(`/api/credit-cards/${archiveTarget.id}`, { method: "DELETE" });
    setArchiveTarget(null);
    loadCards();
  }

  async function handleMigrateBill(billId: string) {
    if (!migrateCardId) return;
    setMigratingBillId(billId);
    try {
      const res = await fetch("/api/credit-cards/migrate-bill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billId, cardId: migrateCardId }),
      });
      if (res.ok) {
        await loadCards();
      }
    } finally {
      setMigratingBillId(null);
    }
  }

  const summary = data?.summary;
  const cards = data?.cards ?? [];
  const unlinkedBills = data?.unlinkedCardBills ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-2xl sm:text-3xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#F4F5F8]">
              Cartões de Crédito
            </h1>
            <p className="text-sm text-[#5C5452] dark:text-[#A3AABF]">
              Controle de limites, faturas, parcelamentos e pagamentos integrados ao seu fluxo.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {cards.some((c) => c.isActive) && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPurchaseCardId(cards.find((c) => c.isActive)?.id ?? null);
                  setPurchaseOpen(true);
                }}
                className="rounded-full gap-1.5"
              >
                <ShoppingBag className="h-4 w-4" />
                Nova Compra
              </Button>
            )}
            <Button
              type="button"
              onClick={() => {
                setEditingCard(null);
                setCardFormOpen(true);
              }}
              className="rounded-full gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Novo Cartão
            </Button>
          </div>
        </div>

        {/* Resumo Consolidado */}
        {summary && (
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#161922] p-4 border border-[#E5E2DD] dark:border-white/10">
              <p className="text-xs text-[#5C5452] dark:text-[#A3AABF]">Limite Total</p>
              <p className="text-lg font-bold mt-1">{formatCurrency(summary.totalLimit)}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#161922] p-4 border border-[#E5E2DD] dark:border-white/10">
              <p className="text-xs text-[#5C5452] dark:text-[#A3AABF]">Limite Disponível</p>
              <p className="text-lg font-bold mt-1 text-emerald-600 dark:text-emerald-400">
                {formatCurrency(summary.totalAvailable)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#161922] p-4 border border-[#E5E2DD] dark:border-white/10">
              <p className="text-xs text-[#5C5452] dark:text-[#A3AABF]">Faturas em Aberto</p>
              <p className="text-lg font-bold mt-1 text-[#AC3400] dark:text-[#FFB59D]">
                {formatCurrency(summary.totalOpenInvoices)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#161922] p-4 border border-[#E5E2DD] dark:border-white/10">
              <p className="text-xs text-[#5C5452] dark:text-[#A3AABF]">Obrigações Futuras</p>
              <p className="text-lg font-bold mt-1">
                {formatCurrency(summary.totalFutureObligations)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#161922] p-4 border border-[#E5E2DD] dark:border-white/10">
              <p className="text-xs text-[#5C5452] dark:text-[#A3AABF] flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                Crédito Excedente
              </p>
              <p className="text-lg font-bold mt-1 text-emerald-600 dark:text-emerald-400">
                {formatCurrency(summary.totalExcessCredit)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#161922] p-4 border border-[#E5E2DD] dark:border-white/10">
              <p className="text-xs text-[#5C5452] dark:text-[#A3AABF] flex items-center gap-1">
                <CalendarClock className="h-3.5 w-3.5" />
                Próximo Vencimento
              </p>
              {summary.nextDueInvoice ? (
                <div className="mt-1">
                  <p className="text-sm font-bold truncate">
                    {summary.nextDueInvoice.cardName}
                  </p>
                  <p className="text-xs text-[#5C5452] dark:text-[#A3AABF]">
                    {formatDateBR(summary.nextDueInvoice.dueDate)} •{" "}
                    {formatCurrency(summary.nextDueInvoice.remainingBalance)}
                  </p>
                </div>
              ) : (
                <p className="text-sm font-medium mt-1 text-[#5C5452] dark:text-[#A3AABF]">
                  Nenhum pendente
                </p>
              )}
            </div>
          </div>
        )}

        {/* Migração controlada de contas manuais existentes */}
        {unlinkedBills.length > 0 && cards.length > 0 && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
              <Link2 className="h-4 w-4" />
              <span>
                Detectamos {unlinkedBills.length} conta(s) manual(is) que podem representar faturas de cartão
              </span>
            </div>
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Vincule-as a um cartão cadastrado para evitar duplicidade nas contas a pagar.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select
                value={migrateCardId}
                onChange={(e) => setMigrateCardId(e.target.value)}
                className="h-8 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-[#0F1219] px-2.5 text-xs"
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    Vincular ao cartão: {c.name}
                  </option>
                ))}
              </select>
              {unlinkedBills.map((b) => (
                <Button
                  key={b.id}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={migratingBillId === b.id}
                  onClick={() => handleMigrateBill(b.id)}
                  className="h-8 text-xs rounded-xl"
                >
                  {migratingBillId === b.id
                    ? "Vinculando..."
                    : `Vincular "${b.title}" (${formatCurrency(b.amount)})`}
                </Button>
              ))}
            </div>
          </div>
        )}

        {/* Lista de Cartões */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 rounded-3xl bg-[#E9E8E4]/60 dark:bg-white/5 animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl bg-red-50 dark:bg-red-500/10 p-6 text-center text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        ) : cards.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#161922] border border-[#E5E2DD] dark:border-white/10 p-10 text-center space-y-3">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#AC3400]/10 dark:bg-[#FFB59D]/10 flex items-center justify-center text-[#AC3400] dark:text-[#FFB59D]">
              <CreditCardIcon className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold">Nenhum cartão cadastrado</h2>
            <p className="text-sm text-[#5C5452] dark:text-[#A3AABF] max-w-md mx-auto">
              Cadastre seus cartões (Nubank, PicPay, Itaú, Santander, Bradesco, Next, PagBank, Caixa e outros) para acompanhar limites, faturas e parcelamentos automaticamente.
            </p>
            <Button
              type="button"
              onClick={() => {
                setEditingCard(null);
                setCardFormOpen(true);
              }}
              className="rounded-full gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Cadastrar Primeiro Cartão
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {cards.map((card) => (
              <CreditCardVisual
                key={card.id}
                card={card}
                onNewPurchase={(c) => {
                  setPurchaseCardId(c.id);
                  setPurchaseOpen(true);
                }}
                onPayInvoice={(c) => {
                  setPaymentCardId(c.id);
                  setPaymentInvoiceId(c.nextDueInvoice?.id ?? null);
                  setPaymentOpen(true);
                }}
                onEdit={(c) => {
                  setEditingCard(c);
                  setCardFormOpen(true);
                }}
                onArchive={(c) => setArchiveTarget(c)}
              />
            ))}
          </div>
        )}
      </div>

      <CardFormDialog
        open={cardFormOpen}
        onOpenChange={setCardFormOpen}
        editingCard={editingCard}
        unlinkedBills={unlinkedBills}
        onSaved={loadCards}
      />

      <CardPurchaseDialog
        open={purchaseOpen}
        onOpenChange={setPurchaseOpen}
        cards={cards}
        defaultCardId={purchaseCardId}
        onSaved={loadCards}
      />

      <CardPaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        cardId={paymentCardId}
        defaultInvoiceId={paymentInvoiceId}
        onPaid={loadCards}
      />

      <ConfirmDialog
        state={
          archiveTarget
            ? {
                title: "Arquivar Cartão",
                description: `Deseja arquivar o cartão "${archiveTarget.name}"? Seu histórico de compras e pagamentos será preservado.`,
                confirmLabel: "Arquivar",
                onConfirm: handleArchiveConfirm,
              }
            : null
        }
        onClose={() => setArchiveTarget(null)}
      />
    </AppShell>
  );
}
