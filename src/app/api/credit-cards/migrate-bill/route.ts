import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";
import {
  ensureInvoiceForMonth,
  recalculateInvoiceTotalsAndStatus,
} from "@/lib/credit-cards";
import { resolveInvoiceCycle } from "@/lib/credit-card-calc";
import { invalidateEnsuredMonth } from "@/lib/finance";

const migrateSchema = z.object({
  billId: z.string().min(1),
  cardId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = migrateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }

    const [bill, card] = await Promise.all([
      prisma.monthlyBill.findFirst({
        where: { id: parsed.data.billId, userId, isCardInvoiceBill: false },
      }),
      prisma.creditCard.findFirst({
        where: { id: parsed.data.cardId, userId },
      }),
    ]);

    if (!bill || !card) {
      return NextResponse.json(
        { error: "Conta ou cartão não encontrado" },
        { status: 404 }
      );
    }

    await prisma.$transaction(async (tx) => {
      const cycle = resolveInvoiceCycle(new Date(), card.closingDay, card.dueDay);
      const invoice = await ensureInvoiceForMonth(tx, card, cycle.referenceMonth);

      await tx.creditCardInvoice.update({
        where: { id: invoice.id },
        data: { linkedBillId: bill.id },
      });

      await tx.monthlyBill.update({
        where: { id: bill.id },
        data: {
          isCardInvoiceBill: true,
          creditCardId: card.id,
          paymentMethod: "PIX",
          isRecurring: false,
          referenceMonth: invoice.referenceMonth,
        },
      });

      if (Number(invoice.remainingBalance) === 0 && Number(bill.amount) > 0) {
        await tx.creditCardTransaction.create({
          data: {
            cardId: card.id,
            userId,
            invoiceId: invoice.id,
            type: "INITIAL_BALANCE",
            direction: "DEBIT",
            description: `Migração de fatura: ${bill.title}`,
            category: "Cartão de Crédito",
            amount: Number(bill.amount),
            occurredAt: new Date(),
          },
        });
      }

      await recalculateInvoiceTotalsAndStatus(tx, invoice.id);
    });

    invalidateEnsuredMonth(userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em POST /api/credit-cards/migrate-bill:", error);
    return NextResponse.json(
      { error: "Erro ao vincular conta existente ao cartão" },
      { status: 500 }
    );
  }
}
