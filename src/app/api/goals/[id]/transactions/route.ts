import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

const txSchema = z.object({
  type: z.enum(["CONTRIBUTION", "WITHDRAWAL", "EXTRAORDINARY", "ADJUSTMENT"]),
  amount: z.coerce.number().positive("Valor deve ser positivo"),
  date: z.string().optional(),
  description: z.string().trim().max(240).nullable().optional(),
  linkedInvestmentId: z.string().nullable().optional(),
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

    const goal = await prisma.financialGoal.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!goal) {
      return NextResponse.json(
        { error: "Meta não encontrada" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const parsed = txSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const date =
      parsed.data.date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.data.date)
        ? new Date(`${parsed.data.date}T12:00:00.000Z`)
        : new Date();

    const created = await prisma.goalTransaction.create({
      data: {
        goalId: id,
        userId,
        type: parsed.data.type,
        amount: parsed.data.amount,
        date,
        description: parsed.data.description ?? null,
        linkedInvestmentId: parsed.data.linkedInvestmentId ?? null,
      },
    });

    return NextResponse.json(
      { ...created, amount: Number(created.amount) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro em POST /api/goals/[id]/transactions:", error);
    return NextResponse.json(
      { error: "Erro ao registrar movimentação" },
      { status: 500 }
    );
  }
}
