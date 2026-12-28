"use client";

import * as React from "react";
import Link from "next/link";
import {
  ShoppingBag,
  CreditCard as CreditCardIcon,
  Eye,
  Pencil,
  Archive,
  Sparkles,
} from "lucide-react";
import { BankLogo } from "@/components/cards/bank-badge";
import { getBankPreset } from "@/lib/card-brands";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface CreditCardItem {
  id: string;
  name: string;
  bankCode: string;
  institution: string;
  brand: string | null;
  totalLimit: number;
  closingDay: number;
  dueDay: number;
  color: string;
  excessCreditAsLimit: boolean;
  excessCreditBalance: number;
  isActive: boolean;
  isArchived: boolean;
  notes: string | null;
  metrics: {
    totalLimit: number;
    committedAmount: number;
    availableLimit: number;
    outstandingBalance: number;
    currentInvoiceRemaining: number;
    closedInvoicesRemaining: number;
    futureInvoicesRemaining: number;
    excessCreditBalance: number;
    utilizationPercent: number;
  };
  nextDueInvoice: {
    id: string;
    referenceMonth: string;
    dueDate: string;
    closingDate: string;
    remainingBalance: number;
    paymentsTotal: number;
    status: string;
    linkedBillId: string | null;
  } | null;
}

interface CreditCardVisualProps {
  card: CreditCardItem;
  onNewPurchase: (card: CreditCardItem) => void;
  onPayInvoice: (card: CreditCardItem) => void;
  onEdit: (card: CreditCardItem) => void;
  onArchive: (card: CreditCardItem) => void;
}

export function CreditCardVisual({
  card,
  onNewPurchase,
  onPayInvoice,
  onEdit,
  onArchive,
}: CreditCardVisualProps) {
  const preset = getBankPreset(card.bankCode);
  const primary = card.color || preset.primaryColor;
  const secondary = preset.code === "other" ? "#0F172A" : preset.secondaryColor;

  return (
    <div className="rounded-3xl bg-white dark:bg-[#161922] border border-[#E5E2DD] dark:border-white/10 shadow-sm overflow-hidden flex flex-col">
      {/* Cartão personalizado com cores e logo do banco */}
      <div
        className="relative p-5 text-white overflow-hidden"
        style={{
          background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`,
        }}
      >
        <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10 blur-xl pointer-events-none" />
        <div className="absolute -left-6 -bottom-10 h-28 w-28 rounded-full bg-black/15 blur-xl pointer-events-none" />

        <div className="relative flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-white/15 p-1 backdrop-blur-sm shadow-sm">
              <BankLogo bankCode={card.bankCode} className="h-9 w-9" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider font-semibold text-white/80">
                {card.institution}
              </p>
              <h3 className="text-lg font-bold leading-tight">{card.name}</h3>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1">
            {card.brand && (
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-sm">
                {card.brand}
              </span>
            )}
            {!card.isActive && (
              <span className="rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-semibold">
                Inativo
              </span>
            )}
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-3">
          <div>
            <p className="text-[11px] text-white/75">Limite Disponível</p>
            <p className="text-xl font-bold tracking-tight">
              {formatCurrency(card.metrics.availableLimit)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-white/75">Fatura Atual / Aberta</p>
            <p className="text-xl font-bold tracking-tight">
              {formatCurrency(
                card.metrics.currentInvoiceRemaining + card.metrics.closedInvoicesRemaining
              )}
            </p>
          </div>
        </div>

        {/* Barra de utilização */}
        <div className="relative mt-4">
          <div className="flex items-center justify-between text-[11px] text-white/85 mb-1">
            <span>
              Utilizado: {formatCurrency(card.metrics.committedAmount)} de{" "}
              {formatCurrency(card.metrics.totalLimit)}
            </span>
            <span className="font-semibold">{card.metrics.utilizationPercent}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-black/25 overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-all duration-300"
              style={{ width: `${Math.min(100, card.metrics.utilizationPercent)}%` }}
            />
          </div>
        </div>

        <div className="relative mt-3 flex items-center justify-between text-[11px] text-white/85">
          <span>Fecha dia {card.closingDay}</span>
          <span>Vence dia {card.dueDay}</span>
        </div>
      </div>

      {/* Detalhes complementares + ações */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2 text-xs">
          {card.metrics.futureInvoicesRemaining > 0 && (
            <div className="flex items-center justify-between text-[#5C5452] dark:text-[#A3AABF]">
              <span>Faturas futuras (parcelas)</span>
              <span className="font-semibold text-[#1B1C1A] dark:text-[#F4F5F8]">
                {formatCurrency(card.metrics.futureInvoicesRemaining)}
              </span>
            </div>
          )}
          {card.metrics.excessCreditBalance > 0 && (
            <div className="flex items-center justify-between rounded-xl bg-emerald-50 dark:bg-emerald-500/10 px-3 py-1.5 text-emerald-700 dark:text-emerald-300">
              <span className="flex items-center gap-1.5 font-medium">
                <Sparkles className="h-3.5 w-3.5" />
                Crédito excedente
              </span>
              <span className="font-bold">
                {formatCurrency(card.metrics.excessCreditBalance)}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => onNewPurchase(card)}
            disabled={!card.isActive}
            className="rounded-xl gap-1.5"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Nova Compra
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onPayInvoice(card)}
            className="rounded-xl gap-1.5"
          >
            <CreditCardIcon className="h-3.5 w-3.5" />
            Pagar Fatura
          </Button>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#E5E2DD] dark:border-white/10">
          <Link
            href={`/cartoes/${card.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#AC3400] dark:text-[#FFB59D] hover:underline"
          >
            <Eye className="h-3.5 w-3.5" />
            Ver Faturas e Histórico
          </Link>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(card)}
              className="p-1.5 rounded-lg text-[#5C5452] hover:bg-[#E9E8E4] dark:text-[#9A8E8B] dark:hover:bg-white/10 transition-colors"
              title="Editar cartão"
              aria-label="Editar cartão"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onArchive(card)}
              className="p-1.5 rounded-lg text-[#5C5452] hover:bg-red-50 hover:text-red-600 dark:text-[#9A8E8B] dark:hover:bg-red-500/10 dark:hover:text-red-400 transition-colors"
              title="Arquivar cartão"
              aria-label="Arquivar cartão"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
