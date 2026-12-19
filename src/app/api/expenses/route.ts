import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";
import { getCurrentReferenceMonth, parseExpenseDateInput } from "@/lib/utils";

const expenseSchema = z.object({
  title: z.string().trim().min(1, "Descrição obrigatória").max(120),
  amount: z.coerce.number().positive("Valor deve ser positivo"),
  category: z.string().trim().min(1, "Categoria obrigatória").max(60),
  spentAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use YYYY-MM-DD)")
    .optional(),
});

export async function GET(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const month =
      req.nextUrl.searchParams.get("month") || getCurrentReferenceMonth();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json({ error: "Mês inválido" }, { status: 400 });
    }

    const expenses = await prisma.expense.findMany({
      where: { userId, referenceMonth: month },
      orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json(
      expenses.map((exp) => ({
        ...exp,
        amount: Number(exp.amount),
      }))
    );
  } catch (error) {
    console.error("Erro em GET /api/expenses:", error);
    return NextResponse.json(
      { error: "Erro ao buscar gastos" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = expenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const { spentAt, referenceMonth } = parseExpenseDateInput(
      parsed.data.spentAt
    );

    const created = await prisma.expense.create({
      data: {
        userId,
        title: parsed.data.title,
        amount: parsed.data.amount,
        category: parsed.data.category,
        spentAt,
        referenceMonth,
      },
    });

    return NextResponse.json(
      { ...created, amount: Number(created.amount) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro em POST /api/expenses:", error);
    return NextResponse.json(
      { error: "Erro ao registrar gasto" },
      { status: 500 }
    );
  }
}
