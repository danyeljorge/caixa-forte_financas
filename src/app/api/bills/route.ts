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
  referenceMonth: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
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
        payment: payment
          ? {
              id: payment.id,
              isPaid: payment.isPaid,
              paidAt: payment.paidAt,
              paidAmount: payment.paidAmount ? Number(payment.paidAmount) : null,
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

    const created = await prisma.monthlyBill.create({
      data: {
        userId,
        title: parsed.data.title,
        amount: parsed.data.amount,
        dueDay: parsed.data.dueDay,
        category: parsed.data.category,
        isRecurring: parsed.data.isRecurring,
        referenceMonth: parsed.data.isRecurring ? null : targetMonth,
      },
    });

    await prisma.billPayment.create({
      data: {
        billId: created.id,
        referenceMonth: targetMonth,
        isPaid: false,
      },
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
