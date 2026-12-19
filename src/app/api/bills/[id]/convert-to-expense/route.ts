import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { invalidateEnsuredMonth } from "@/lib/finance";
import { requireUserId } from "@/lib/session";
import { buildDueDateForMonth, getCurrentReferenceMonth } from "@/lib/utils";

const convertSchema = z.object({
  referenceMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id } = await context.params;
    const rawBody = await req.json().catch(() => ({}));
    const parsed = convertSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Mês inválido" }, { status: 400 });
    }

    const requestedMonth =
      parsed.data.referenceMonth || getCurrentReferenceMonth();

    const bill = await prisma.monthlyBill.findFirst({
      where: { id, userId },
      include: {
        payments: {
          where: { referenceMonth: requestedMonth },
          take: 1,
        },
      },
    });

    if (!bill) {
      return NextResponse.json(
        { error: "Conta não encontrada" },
        { status: 404 }
      );
    }

    const targetMonth = bill.referenceMonth || requestedMonth;
    const payment = bill.payments[0] ?? null;
    const amount = Number(payment?.paidAmount ?? bill.amount);
    const spentAt =
      payment?.isPaid && payment.paidAt
        ? payment.paidAt
        : buildDueDateForMonth(targetMonth, bill.dueDay);

    const createdExpense = await prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          userId,
          title: bill.title,
          amount,
          category: bill.category,
          spentAt,
          referenceMonth: targetMonth,
        },
      });

      await tx.monthlyBill.delete({
        where: { id: bill.id },
      });

      return expense;
    });

    invalidateEnsuredMonth(userId);

    return NextResponse.json({
      ok: true,
      expense: {
        ...createdExpense,
        amount: Number(createdExpense.amount),
      },
    });
  } catch (error) {
    console.error("Erro em POST /api/bills/[id]/convert-to-expense:", error);
    return NextResponse.json(
      { error: "Erro ao converter conta em gasto" },
      { status: 500 }
    );
  }
}
