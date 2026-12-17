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

    const nextIsPaid = !existing.isPaid;

    const updated = await prisma.billPayment.update({
      where: { id },
      data: {
        isPaid: nextIsPaid,
        paidAt: nextIsPaid ? new Date() : null,
        paidAmount: nextIsPaid ? existing.bill.amount : null,
      },
    });

    return NextResponse.json({
      ...updated,
      paidAmount: updated.paidAmount ? Number(updated.paidAmount) : null,
    });
  } catch (error) {
    console.error("Erro em PATCH /api/bill-payments/[id]/toggle:", error);
    return NextResponse.json({ error: "Erro ao alternar pagamento" }, { status: 500 });
  }
}
