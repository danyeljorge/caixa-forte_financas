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
  createGoal: z.boolean().optional(),
  goalCategory: z.string().max(80).optional(),
  goalTargetAmount: z.coerce.number().positive().optional(),
  goalTargetDate: z.string().nullable().optional(),
  goalPriority: z.enum(["ESSENTIAL", "HIGH", "MEDIUM", "LOW"]).optional(),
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

    const {
      createGoal,
      goalCategory,
      goalTargetAmount,
      goalTargetDate,
      goalPriority,
      ...invData
    } = parsed.data;

    const createLinkedGoal = async (
      tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
      invId: string
    ) => {
      if (!createGoal) return;
      const targetAmt =
        goalTargetAmount ??
        Math.max(
          invData.currentBalance + invData.monthlyDeposit * invData.targetMonths,
          invData.currentBalance || 1000
        );
      const goal = await tx.financialGoal.create({
        data: {
          userId,
          name: invData.name,
          category: goalCategory || "Objetivo personalizado",
          targetAmount: targetAmt,
          initialAmount: 0,
          targetDate:
            goalTargetDate && /^\d{4}-\d{2}-\d{2}$/.test(goalTargetDate)
              ? new Date(`${goalTargetDate}T12:00:00.000Z`)
              : null,
          plannedMonthlyDeposit: invData.monthlyDeposit,
          priority: goalPriority || "MEDIUM",
          investmentId: invId,
          useInvestmentReturn: true,
        },
      });
      await tx.goalAllocation.create({
        data: {
          userId,
          goalId: goal.id,
          investmentId: invId,
          allocatedAmount: invData.currentBalance,
        },
      });
    };

    if (invData.currentBalance > 0) {
      const balanceCheck = await checkAccountBalanceForInvestment(
        userId,
        invData.currentBalance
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
            ...invData,
          },
        });
        await recordInvestmentOutflow(
          tx,
          userId,
          invData.name,
          invData.currentBalance,
          balanceCheck.referenceMonth
        );
        await createLinkedGoal(tx, inv.id);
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

    const created = await prisma.$transaction(async (tx) => {
      const inv = await tx.investment.create({
        data: {
          userId,
          ...invData,
        },
      });
      await createLinkedGoal(tx, inv.id);
      return inv;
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
