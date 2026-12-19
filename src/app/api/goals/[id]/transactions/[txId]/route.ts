import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

const updateTxSchema = z.object({
  type: z
    .enum(["CONTRIBUTION", "WITHDRAWAL", "EXTRAORDINARY", "ADJUSTMENT"])
    .optional(),
  amount: z.coerce.number().positive().optional(),
  date: z.string().optional(),
  description: z.string().trim().max(240).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; txId: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    const { id, txId } = await context.params;

    const existing = await prisma.goalTransaction.findFirst({
      where: { id: txId, goalId: id, userId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Movimentação não encontrada" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const parsed = updateTxSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const date =
      parsed.data.date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.data.date)
        ? new Date(`${parsed.data.date}T12:00:00.000Z`)
        : undefined;

    const updated = await prisma.goalTransaction.update({
      where: { id: txId },
      data: {
        type: parsed.data.type,
        amount: parsed.data.amount,
        date,
        description: parsed.data.description,
      },
    });

    return NextResponse.json({ ...updated, amount: Number(updated.amount) });
  } catch (error) {
    console.error("Erro em PATCH /api/goals/[id]/transactions/[txId]:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar movimentação" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; txId: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    const { id, txId } = await context.params;

    const deleted = await prisma.goalTransaction.deleteMany({
      where: { id: txId, goalId: id, userId },
    });
    if (deleted.count === 0) {
      return NextResponse.json(
        { error: "Movimentação não encontrada" },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em DELETE /api/goals/[id]/transactions/[txId]:", error);
    return NextResponse.json(
      { error: "Erro ao excluir movimentação" },
      { status: 500 }
    );
  }
}
