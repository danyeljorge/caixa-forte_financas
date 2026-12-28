import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureMonthBillPayments, invalidateEnsuredMonth } from "@/lib/finance";
import { requireUserId } from "@/lib/session";
import { getCurrentReferenceMonth } from "@/lib/utils";

const billSchema = z.object({
  title: z.string().min(1, "Título obrigatório").max(120),
  amount: z.coerce.number().positive("Valor deve ser positivo"),
  dueDay: z.coerce.number().int().min(1).max(31),
  category: z.string().min(1, "Categoria obrigatória").max(60),
  isRecurring: z.boolean().default(true),
  recurrenceCount: z.coerce.number().int().min(1).max(120).nullable().optional(),
  referenceMonth: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
  paymentMethod: z
    .enum(["CASH", "PIX", "DEBIT", "CREDIT_CARD", "BOLETO", "TRANSFER", "OTHER"])
    .default("PIX"),
  creditCardId: z.string().nullable().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const month = req.nextUrl.searchParams.get("month") || getCurrentReferenceMonth();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json({ error: "Mês inválido" }, { status: 400 });
    }

    await ensureMonthBillPayments(month, userId);

    const bills = await prisma.monthlyBill.findMany({
      where: {
        userId,
        OR: [{ isRecurring: true }, { referenceMonth: month }],
      },
      include: {
        creditCard: { select: { id: true, name: true, bankCode: true, color: true } },
        cardInvoice: { select: { id: true, cardId: true, remainingBalance: true, paymentsTotal: true, status: true } },
        payments: {
          where: { referenceMonth: month },
          take: 1,
        },
      },
      orderBy: [{ dueDay: "asc" }, { createdAt: "desc" }],
    });

    const formatted = bills.map((bill) => {
      const payment = bill.payments[0] ?? null;
      return {
        id: bill.id,
        title: bill.title,
        amount: Number(bill.amount),
        dueDay: bill.dueDay,
        category: bill.category,
        isRecurring: bill.isRecurring,
        referenceMonth: bill.referenceMonth,
        recurrenceCount: bill.recurrenceCount,
        recurrenceNumber: bill.recurrenceNumber,
        paymentMethod: bill.paymentMethod,
        creditCardId: bill.creditCardId,
        creditCard: bill.creditCard,
        isCardInvoiceBill: bill.isCardInvoiceBill,
        cardInvoice: bill.cardInvoice
          ? {
              id: bill.cardInvoice.id,
              cardId: bill.cardInvoice.cardId,
              remainingBalance: Number(bill.cardInvoice.remainingBalance),
              paymentsTotal: Number(bill.cardInvoice.paymentsTotal),
              status: bill.cardInvoice.status,
            }
          : null,
        payment: payment
          ? {
              id: payment.id,
              isPaid: payment.isPaid,
              paidAt: payment.paidAt,
              paidAmount: payment.paidAmount ? Number(payment.paidAmount) : null,
              paidWithCardTransactionId: payment.paidWithCardTransactionId,
              referenceMonth: payment.referenceMonth,
            }
          : null,
      };
    });

    return NextResponse.json(formatted);
  } catch (error) {
    console.error("Erro em GET /api/bills:", error);
    return NextResponse.json({ error: "Erro ao buscar contas" }, { status: 500 });
  }
}

function shiftReferenceMonth(referenceMonth: string, delta: number) {
  const [year, month] = referenceMonth.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = billSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const targetMonth = parsed.data.referenceMonth || getCurrentReferenceMonth();

    const finiteRecurrence =
      parsed.data.isRecurring && parsed.data.recurrenceCount
        ? parsed.data.recurrenceCount
        : null;
    const created = await prisma.$transaction(async (tx) => {
      const bills = [];
      const occurrenceCount = finiteRecurrence ?? 1;

      for (let index = 0; index < occurrenceCount; index += 1) {
        const occurrenceMonth = finiteRecurrence
          ? shiftReferenceMonth(targetMonth, index)
          : targetMonth;
        const bill = await tx.monthlyBill.create({
          data: {
            userId,
            title: parsed.data.title,
            amount: parsed.data.amount,
            dueDay: parsed.data.dueDay,
            category: parsed.data.category,
            isRecurring: finiteRecurrence ? false : parsed.data.isRecurring,
            referenceMonth: finiteRecurrence || !parsed.data.isRecurring ? occurrenceMonth : null,
            recurrenceCount: finiteRecurrence,
            recurrenceNumber: finiteRecurrence ? index + 1 : null,
            paymentMethod: parsed.data.paymentMethod,
            creditCardId:
              parsed.data.paymentMethod === "CREDIT_CARD"
                ? parsed.data.creditCardId || null
                : null,
          },
        });
        await tx.billPayment.create({
          data: {
            billId: bill.id,
            referenceMonth: occurrenceMonth,
            isPaid: false,
          },
        });
        bills.push(bill);
      }

      return bills[0];
    });

    invalidateEnsuredMonth(userId);

    return NextResponse.json(
      { ...created, amount: Number(created.amount) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro em POST /api/bills:", error);
    return NextResponse.json({ error: "Erro ao criar conta" }, { status: 500 });
  }
}
