import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  checkAccountBalanceForInvestment,
  invalidateEnsuredMonth,
  recordInvestmentOutflow,
} from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

const investmentSchema = z.object({
  name: z.string().min(1, "Nome obrigatório").max(120),
  type: z.string().min(1, "Tipo obrigatório").max(60),
  institution: z.string().min(1, "Instituição obrigatória").max(80),
  currentBalance: z.coerce.number().min(0),
  monthlyDeposit: z.coerce.number().min(0),
  expectedAnnualRate: z.coerce.number().min(0).max(200),
  targetMonths: z.coerce.number().int().min(1).max(600).default(12),
});

export async function GET() {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const investments = await prisma.investment.findMany({
      where: { userId },
      orderBy: [{ institution: "asc" }, { currentBalance: "desc" }],
    });

    return NextResponse.json(
      investments.map((inv) => ({
        ...inv,
        currentBalance: Number(inv.currentBalance),
        monthlyDeposit: Number(inv.monthlyDeposit),
        expectedAnnualRate: Number(inv.expectedAnnualRate),
      }))
    );
  } catch (error) {
    console.error("Erro em GET /api/investments:", error);
    return NextResponse.json({ error: "Erro ao buscar investimentos" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = investmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    if (parsed.data.currentBalance > 0) {
      const balanceCheck = await checkAccountBalanceForInvestment(
        userId,
        parsed.data.currentBalance
      );
      if (!balanceCheck.ok) {
        return NextResponse.json(
          {
            error: "Sem saldo na conta",
            availableBalance: balanceCheck.freeBalance,
          },
          { status: 400 }
        );
      }

      const created = await prisma.$transaction(async (tx) => {
        const inv = await tx.investment.create({
          data: {
            userId,
            ...parsed.data,
          },
        });
        await recordInvestmentOutflow(
          tx,
          userId,
          parsed.data.name,
          parsed.data.currentBalance,
          balanceCheck.referenceMonth
        );
        return inv;
      });

      invalidateEnsuredMonth(userId);

      return NextResponse.json(
        {
          ...created,
          currentBalance: Number(created.currentBalance),
          monthlyDeposit: Number(created.monthlyDeposit),
          expectedAnnualRate: Number(created.expectedAnnualRate),
        },
        { status: 201 }
      );
    }

    const created = await prisma.investment.create({
      data: {
        userId,
        ...parsed.data,
      },
    });

    return NextResponse.json(
      {
        ...created,
        currentBalance: Number(created.currentBalance),
        monthlyDeposit: Number(created.monthlyDeposit),
        expectedAnnualRate: Number(created.expectedAnnualRate),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro em POST /api/investments:", error);
    return NextResponse.json({ error: "Erro ao criar investimento" }, { status: 500 });
  }
}
