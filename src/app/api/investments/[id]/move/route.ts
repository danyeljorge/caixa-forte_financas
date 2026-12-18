import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  checkAccountBalanceForInvestment,
  invalidateEnsuredMonth,
  recordInvestmentInflow,
  recordInvestmentOutflow,
} from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

const moveSchema = z.object({
  type: z.enum(["DEPOSIT", "WITHDRAW"]),
  amount: z.coerce.number().positive("Valor deve ser maior que zero"),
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
    const existing = await prisma.investment.findFirst({
      where: { id, userId },
      select: { id: true, name: true, currentBalance: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Investimento não encontrado" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const parsed = moveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const { type, amount } = parsed.data;

    if (type === "DEPOSIT") {
      const balanceCheck = await checkAccountBalanceForInvestment(userId, amount);
      if (!balanceCheck.ok) {
        return NextResponse.json(
          {
            error: "Sem saldo na conta",
            availableBalance: balanceCheck.freeBalance,
          },
          { status: 400 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const inv = await tx.investment.update({
          where: { id },
          data: {
            currentBalance: { increment: amount },
          },
        });
        await recordInvestmentOutflow(
          tx,
          userId,
          existing.name,
          amount,
          balanceCheck.referenceMonth
        );
        return inv;
      });

      invalidateEnsuredMonth(userId);

      return NextResponse.json({
        ...updated,
        currentBalance: Number(updated.currentBalance),
        monthlyDeposit: Number(updated.monthlyDeposit),
        expectedAnnualRate: Number(updated.expectedAnnualRate),
      });
    }

    // WITHDRAW
    const currentBalance = Number(existing.currentBalance);
    if (Math.round((amount - currentBalance) * 100) > 0) {
      return NextResponse.json(
        { error: "Valor maior que o saldo do investimento" },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const inv = await tx.investment.update({
        where: { id },
        data: {
          currentBalance: { decrement: amount },
        },
      });
      await recordInvestmentInflow(tx, userId, existing.name, amount);
      return inv;
    });

    return NextResponse.json({
      ...updated,
      currentBalance: Number(updated.currentBalance),
      monthlyDeposit: Number(updated.monthlyDeposit),
      expectedAnnualRate: Number(updated.expectedAnnualRate),
    });
  } catch (error) {
    console.error("Erro em POST /api/investments/[id]/move:", error);
    return NextResponse.json(
      { error: "Erro ao movimentar investimento" },
      { status: 500 }
    );
  }
}
