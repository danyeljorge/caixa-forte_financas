import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

const updateInvestmentSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  type: z.string().min(1).max(60).optional(),
  institution: z.string().min(1).max(80).optional(),
  currentBalance: z.coerce.number().min(0).optional(),
  monthlyDeposit: z.coerce.number().min(0).optional(),
  expectedAnnualRate: z.coerce.number().min(0).max(200).optional(),
  targetMonths: z.coerce.number().int().min(1).max(600).optional(),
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
    const existing = await prisma.investment.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Investimento não encontrado" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const parsed = updateInvestmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const updated = await prisma.investment.update({
      where: { id },
      data: parsed.data,
    });

    return NextResponse.json({
      ...updated,
      currentBalance: Number(updated.currentBalance),
      monthlyDeposit: Number(updated.monthlyDeposit),
      expectedAnnualRate: Number(updated.expectedAnnualRate),
    });
  } catch (error) {
    console.error("Erro em PATCH /api/investments/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar investimento" },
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
    const deleted = await prisma.investment.deleteMany({
      where: { id, userId },
    });
    if (deleted.count === 0) {
      return NextResponse.json(
        { error: "Investimento não encontrado" },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em DELETE /api/investments/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao excluir investimento" },
      { status: 500 }
    );
  }
}
