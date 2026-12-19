import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";
import { parseExpenseDateInput } from "@/lib/utils";

const updateExpenseSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  amount: z.coerce.number().positive().optional(),
  category: z.string().trim().min(1).max(60).optional(),
  spentAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use YYYY-MM-DD)")
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id } = await context.params;
    const existing = await prisma.expense.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Gasto não encontrado" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const parsed = updateExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const dateData = parsed.data.spentAt
      ? parseExpenseDateInput(parsed.data.spentAt)
      : {};

    const updated = await prisma.expense.update({
      where: { id },
      data: {
        title: parsed.data.title,
        amount: parsed.data.amount,
        category: parsed.data.category,
        ...dateData,
      },
    });

    return NextResponse.json({ ...updated, amount: Number(updated.amount) });
  } catch (error) {
    console.error("Erro em PATCH /api/expenses/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar gasto" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id } = await context.params;
    const deleted = await prisma.expense.deleteMany({
      where: { id, userId },
    });
    if (deleted.count === 0) {
      return NextResponse.json(
        { error: "Gasto não encontrado" },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em DELETE /api/expenses/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao excluir gasto" },
      { status: 500 }
    );
  }
}
