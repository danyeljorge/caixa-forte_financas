import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

const updateDebtSchema = z.object({
  creditor: z.string().min(1).max(120).optional(),
  description: z.string().max(240).nullable().optional(),
  originalAmount: z.coerce.number().positive().optional(),
  agreedAmount: z.coerce.number().positive().nullable().optional(),
  markAsPaidOff: z.boolean().optional(),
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
    const existing = await prisma.debt.findFirst({
      where: { id, userId },
      select: { id: true, agreementType: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Dívida não encontrada" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateDebtSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const { markAsPaidOff, agreedAmount, ...fields } = parsed.data;
    const agreementUpdate =
      agreedAmount !== undefined && existing.agreementType !== "INSTALLMENTS"
        ? {
            agreedAmount,
            agreementType: agreedAmount !== null ? ("CASH" as const) : null,
          }
        : {};

    const updated = await prisma.$transaction(async (tx) => {
      if (markAsPaidOff === true) {
        const now = new Date();
        await tx.debtInstallment.updateMany({
          where: { debtId: id, isPaid: false },
          data: { isPaid: true, paidAt: now },
        });
        return tx.debt.update({
          where: { id },
          data: {
            ...fields,
            ...agreementUpdate,
            status: "PAID_OFF",
            paidOffAt: now,
          },
        });
      }

      return tx.debt.update({
        where: { id },
        data: {
          ...fields,
          ...agreementUpdate,
        },
      });
    });

    return NextResponse.json({
      ...updated,
      originalAmount: Number(updated.originalAmount),
      agreedAmount: updated.agreedAmount ? Number(updated.agreedAmount) : null,
      installmentVal: updated.installmentVal ? Number(updated.installmentVal) : null,
    });
  } catch (error) {
    console.error("Erro em PATCH /api/debts/[id]:", error);
    return NextResponse.json({ error: "Erro ao atualizar dívida" }, { status: 500 });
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
    const deleted = await prisma.debt.deleteMany({
      where: { id, userId },
    });
    if (deleted.count === 0) {
      return NextResponse.json({ error: "Dívida não encontrada" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em DELETE /api/debts/[id]:", error);
    return NextResponse.json({ error: "Erro ao excluir dívida" }, { status: 500 });
  }
}
