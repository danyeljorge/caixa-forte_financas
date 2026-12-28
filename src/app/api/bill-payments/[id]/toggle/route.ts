import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";
import { registerCardPurchase, reverseCardPurchase, CreditCardError } from "@/lib/credit-cards";
import { invalidateEnsuredMonth } from "@/lib/finance";

export async function PATCH(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id } = await context.params;

    const existing = await prisma.billPayment.findFirst({
      where: {
        id,
        bill: { userId },
      },
      include: { bill: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Pagamento não encontrado" }, { status: 404 });
    }

    if (existing.bill.isCardInvoiceBill) {
      return NextResponse.json(
        {
          error:
            "Faturas de cartão de crédito devem ser pagas pelo modal específico de pagamento de fatura.",
          code: "USE_CARD_PAYMENT_MODAL",
        },
        { status: 400 }
      );
    }

    const nextIsPaid = !existing.isPaid;

    if (!nextIsPaid && existing.paidWithCardTransactionId) {
      await reverseCardPurchase(userId, existing.paidWithCardTransactionId);
    }

    // Se a conta usa Cartão de Crédito como forma de pagamento e está sendo marcada como paga
    if (
      nextIsPaid &&
      existing.bill.paymentMethod === "CREDIT_CARD" &&
      existing.bill.creditCardId
    ) {
      const idempotencyKey = `bill-card-${existing.id}-${existing.referenceMonth}`;
      const purchaseResult = await registerCardPurchase({
        userId,
        cardId: existing.bill.creditCardId,
        description: existing.bill.title,
        amount: Number(existing.bill.amount),
        category: existing.bill.category,
        occurredAt: new Date(),
        installmentsCount: 1,
        idempotencyKey,
        sourceBillId: existing.billId,
      });

      const updated = await prisma.billPayment.update({
        where: { id },
        data: {
          isPaid: true,
          paidAt: new Date(),
          paidAmount: existing.bill.amount,
          paidWithCardTransactionId: purchaseResult.transaction.id,
        },
      });

      invalidateEnsuredMonth(userId);

      return NextResponse.json({
        ...updated,
        paidAmount: updated.paidAmount ? Number(updated.paidAmount) : null,
        paidWithCard: true,
      });
    }

    const updated = await prisma.billPayment.update({
      where: { id },
      data: {
        isPaid: nextIsPaid,
        paidAt: nextIsPaid ? new Date() : null,
        paidAmount: nextIsPaid ? existing.bill.amount : null,
        paidWithCardTransactionId: nextIsPaid ? existing.paidWithCardTransactionId : null,
      },
    });

    invalidateEnsuredMonth(userId);

    return NextResponse.json({
      ...updated,
      paidAmount: updated.paidAmount ? Number(updated.paidAmount) : null,
    });
  } catch (error) {
    if (error instanceof CreditCardError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("Erro em PATCH /api/bill-payments/[id]/toggle:", error);
    return NextResponse.json({ error: "Erro ao alternar pagamento" }, { status: 500 });
  }
}
