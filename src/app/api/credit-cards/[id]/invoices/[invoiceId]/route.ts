import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";
import {
  ensureInvoiceForMonth,
  recalculateInvoiceTotalsAndStatus,
} from "@/lib/credit-cards";
import { invalidateEnsuredMonth } from "@/lib/finance";

const moveTxSchema = z.object({
  transactionId: z.string().min(1),
  targetReferenceMonth: z.string().regex(/^\d{4}-\d{2}$/),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; invoiceId: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id: cardId, invoiceId } = await context.params;
    const body = await req.json();
    const parsed = moveTxSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }

    const card = await prisma.creditCard.findFirst({
      where: { id: cardId, userId },
    });
    if (!card) {
      return NextResponse.json({ error: "Cartão não encontrado" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      const targetInvoice = await ensureInvoiceForMonth(
        tx,
        card,
        parsed.data.targetReferenceMonth
      );

      await tx.creditCardTransaction.updateMany({
        where: {
          id: parsed.data.transactionId,
          cardId: card.id,
          userId,
          invoiceId,
        },
        data: { invoiceId: targetInvoice.id },
      });

      await recalculateInvoiceTotalsAndStatus(tx, invoiceId);
      await recalculateInvoiceTotalsAndStatus(tx, targetInvoice.id);
    });

    invalidateEnsuredMonth(userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em PATCH /api/credit-cards/[id]/invoices/[invoiceId]:", error);
    return NextResponse.json(
      { error: "Erro ao corrigir fatura de referência" },
      { status: 500 }
    );
  }
}
