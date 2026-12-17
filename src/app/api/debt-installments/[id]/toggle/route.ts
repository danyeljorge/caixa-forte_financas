import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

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

    const existing = await prisma.debtInstallment.findFirst({
      where: {
        id,
        debt: { userId },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Parcela não encontrada" }, { status: 404 });
    }

    const nextIsPaid = !existing.isPaid;

    const result = await prisma.$transaction(async (tx) => {
      const updatedInstallment = await tx.debtInstallment.update({
        where: { id },
        data: {
          isPaid: nextIsPaid,
          paidAt: nextIsPaid ? new Date() : null,
        },
      });

      const remainingUnpaid = await tx.debtInstallment.count({
        where: {
          debtId: existing.debtId,
          isPaid: false,
        },
      });

      if (remainingUnpaid === 0) {
        await tx.debt.update({
          where: { id: existing.debtId },
          data: { status: "PAID_OFF", paidOffAt: new Date() },
        });
      } else {
        await tx.debt.updateMany({
          where: { id: existing.debtId, status: "PAID_OFF" },
          data: { status: "NEGOTIATED", paidOffAt: null },
        });
      }

      return updatedInstallment;
    });

    return NextResponse.json({
      ...result,
      amount: Number(result.amount),
    });
  } catch (error) {
    console.error("Erro em PATCH /api/debt-installments/[id]/toggle:", error);
    return NextResponse.json({ error: "Erro ao atualizar parcela" }, { status: 500 });
  }
}
