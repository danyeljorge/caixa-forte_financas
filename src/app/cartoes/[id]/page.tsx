"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarDays, CreditCard, ReceiptText } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { formatCurrency, formatDateBR, formatReferenceMonth } from "@/lib/utils";

interface CardDetails {
  card: { id: string; name: string; institution: string; brand: string | null; totalLimit: number; closingDay: number; dueDay: number; isActive: boolean };
  metrics: { availableLimit: number; committedAmount: number; currentInvoiceRemaining: number; futureInvoicesRemaining: number };
  invoices: Array<{ id: string; referenceMonth: string; dueDate: string; remainingBalance: number; paymentsTotal: number; status: string; installments: Array<{ description: string; category: string; amount: number; installmentNumber: number; totalInstallments: number }> }>;
  transactions: Array<{ id: string; description: string; category: string; amount: number; occurredAt: string; direction: string; isReversed: boolean; isInstallment: boolean; installmentsCount: number }>;
}

const statusLabels: Record<string, string> = { OPEN: "Aberta", CLOSED: "Fechada", PARTIALLY_PAID: "Parcialmente paga", PAID: "Paga", OVERDUE: "Atrasada", CANCELLED: "Cancelada" };

export default function CreditCardDetailsPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = React.useState<CardDetails | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!params.id) return;
    fetch(`/api/credit-cards/${params.id}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Cartão não encontrado.");
        setData(json);
      })
      .catch((err) => setError(err.message));
  }, [params.id]);

  return (
    <AppShell>
      <div className="space-y-6">
        <Link href="/cartoes" className="inline-flex items-center gap-2 text-sm font-semibold text-[#AC3400] dark:text-[#FFB59D] hover:underline">
          <ArrowLeft className="h-4 w-4" /> Voltar para cartões
        </Link>
        {error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">{error}</div>
        ) : !data ? (
          <div className="rounded-2xl border border-[#E5E2DD] bg-white p-8 text-sm dark:border-white/10 dark:bg-[#161922]">Carregando faturas e histórico...</div>
        ) : (
          <>
            <div className="rounded-3xl bg-gradient-to-br from-[#820AD1] to-[#4E077E] p-6 text-white shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div><p className="text-xs uppercase tracking-wider text-white/70">{data.card.institution}</p><h1 className="text-3xl font-bold">{data.card.name}</h1><p className="mt-1 text-sm text-white/75">{data.card.brand || "Cartão de crédito"} • Fecha dia {data.card.closingDay} • Vence dia {data.card.dueDay}</p></div>
                <CreditCard className="h-8 w-8 text-white/80" />
              </div>
              <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div><p className="text-xs text-white/70">Limite total</p><p className="font-bold">{formatCurrency(data.card.totalLimit)}</p></div>
                <div><p className="text-xs text-white/70">Disponível</p><p className="font-bold">{formatCurrency(data.metrics.availableLimit)}</p></div>
                <div><p className="text-xs text-white/70">Comprometido</p><p className="font-bold">{formatCurrency(data.metrics.committedAmount)}</p></div>
                <div><p className="text-xs text-white/70">Faturas futuras</p><p className="font-bold">{formatCurrency(data.metrics.futureInvoicesRemaining)}</p></div>
              </div>
            </div>

            <section className="rounded-3xl border border-[#E5E2DD] bg-white p-5 dark:border-white/10 dark:bg-[#161922]">
              <div className="mb-4 flex items-center gap-2"><CalendarDays className="h-5 w-5 text-[#AC3400]" /><h2 className="text-lg font-bold">Faturas</h2></div>
              {data.invoices.length === 0 ? <p className="text-sm text-[#7F7572]">Nenhuma fatura registrada.</p> : <div className="space-y-3">{data.invoices.map((invoice) => <div key={invoice.id} className="rounded-2xl border border-[#E5E2DD] p-4 dark:border-white/10"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{formatReferenceMonth(invoice.referenceMonth)}</p><p className="text-xs text-[#7F7572]">Vencimento: {formatDateBR(invoice.dueDate)}</p></div><div className="text-right"><p className="font-bold">{formatCurrency(invoice.remainingBalance)}</p><span className="text-xs text-[#7F7572]">{statusLabels[invoice.status] || invoice.status}</span></div></div>{invoice.installments.length > 0 && <div className="mt-3 space-y-1 border-t border-[#E5E2DD] pt-3 dark:border-white/10">{invoice.installments.map((item, index) => <div key={`${invoice.id}-${index}`} className="flex justify-between gap-3 text-xs"><span>{item.description} <span className="text-[#7F7572]">({item.installmentNumber}/{item.totalInstallments})</span></span><b>{formatCurrency(item.amount)}</b></div>)}</div>}</div>)}</div>}
            </section>

            <section className="rounded-3xl border border-[#E5E2DD] bg-white p-5 dark:border-white/10 dark:bg-[#161922]">
              <div className="mb-4 flex items-center gap-2"><ReceiptText className="h-5 w-5 text-[#AC3400]" /><h2 className="text-lg font-bold">Histórico de lançamentos</h2></div>
              {data.transactions.length === 0 ? <p className="text-sm text-[#7F7572]">Nenhum lançamento registrado.</p> : <div className="divide-y divide-[#E5E2DD] dark:divide-white/10">{data.transactions.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-semibold">{item.description}</p><p className="text-xs text-[#7F7572]">{formatDateBR(item.occurredAt)} • {item.category}{item.isInstallment ? ` • ${item.installmentsCount}x` : ""}</p></div><span className={item.direction === "CREDIT" ? "font-bold text-emerald-600" : "font-bold text-[#AC3400]"}>{item.direction === "CREDIT" ? "+ " : "- "}{formatCurrency(item.amount)}</span></div>)}</div>}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
