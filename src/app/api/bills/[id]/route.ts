import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { invalidateEnsuredMonth } from "@/lib/finance";
import { requireUserId } from "@/lib/session";

const updateBillSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  amount: z.coerce.number().positive().optional(),
  dueDay: z.coerce.number().int().min(1).max(31).optional(),
  category: z.string().min(1).max(60).optional(),
  isRecurring: z.boolean().optional(),
  referenceMonth: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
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
    const existing = await prisma.monthlyBill.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateBillSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const updated = await prisma.monthlyBill.update({
      where: { id },
      data: {
        ...parsed.data,
        referenceMonth:
          parsed.data.isRecurring === true ? null : parsed.data.referenceMonth,
      },
    });

    invalidateEnsuredMonth(userId);

    return NextResponse.json({ ...updated, amount: Number(updated.amount) });
  } catch (error) {
    console.error("Erro em PATCH /api/bills/[id]:", error);
    return NextResponse.json({ error: "Erro ao atualizar conta" }, { status: 500 });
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
    const deleted = await prisma.monthlyBill.deleteMany({
      where: { id, userId },
    });
    if (deleted.count === 0) {
      return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em DELETE /api/bills/[id]:", error);
    return NextResponse.json({ error: "Erro ao excluir conta" }, { status: 500 });
  }
}
