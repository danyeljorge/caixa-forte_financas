import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getGoalsOverview } from "@/lib/goals";
import { requireUserId } from "@/lib/session";

const updateGoalSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  category: z.string().trim().min(1).max(80).optional(),
  targetAmount: z.coerce.number().positive().optional(),
  initialAmount: z.coerce.number().min(0).optional(),
  targetDate: z.string().nullable().optional(),
  plannedMonthlyDeposit: z.coerce.number().min(0).optional(),
  priority: z.enum(["ESSENTIAL", "HIGH", "MEDIUM", "LOW"]).optional(),
  icon: z.string().trim().max(40).optional(),
  color: z.string().trim().max(20).optional(),
  status: z
    .enum(["IN_PROGRESS", "PAUSED", "COMPLETED", "CANCELLED", "ARCHIVED"])
    .optional(),
  investmentId: z.string().nullable().optional(),
  useInvestmentReturn: z.boolean().optional(),
  emergencyMonths: z.coerce.number().int().min(1).max(36).nullable().optional(),
  essentialMonthlyCost: z.coerce.number().min(0).nullable().optional(),
});

function parseDateSafe(val?: string | null): Date | null {
  if (!val) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    return new Date(`${val}T12:00:00.000Z`);
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    const { id } = await context.params;
    const overview = await getGoalsOverview(userId);
    const goal = overview.goals.find((g) => g.id === id);
    if (!goal) {
      return NextResponse.json(
        { error: "Meta não encontrada" },
        { status: 404 }
      );
    }
    return NextResponse.json({
      goal,
      investments: overview.investments,
      budgetDistribution: overview.budgetDistribution,
    });
  } catch (error) {
    console.error("Erro em GET /api/goals/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao carregar meta" },
      { status: 500 }
    );
  }
}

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

    const existing = await prisma.financialGoal.findFirst({
      where: { id, userId },
      select: { id: true, investmentId: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Meta não encontrada" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const parsed = updateGoalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.investmentId) {
      const inv = await prisma.investment.findFirst({
        where: { id: data.investmentId, userId },
        select: { id: true },
      });
      if (!inv) {
        return NextResponse.json(
          { error: "Investimento não encontrado" },
          { status: 404 }
        );
      }
    }

    const updated = await prisma.financialGoal.update({
      where: { id },
      data: {
        name: data.name,
        description: data.description,
        category: data.category,
        targetAmount: data.targetAmount,
        initialAmount: data.initialAmount,
        targetDate:
          data.targetDate !== undefined ? parseDateSafe(data.targetDate) : undefined,
        plannedMonthlyDeposit: data.plannedMonthlyDeposit,
        priority: data.priority,
        icon: data.icon,
        color: data.color,
        status: data.status,
        investmentId: data.investmentId,
        useInvestmentReturn: data.useInvestmentReturn,
        emergencyMonths: data.emergencyMonths,
        essentialMonthlyCost: data.essentialMonthlyCost,
      },
    });

    return NextResponse.json({
      ...updated,
      targetAmount: Number(updated.targetAmount),
    });
  } catch (error) {
    console.error("Erro em PATCH /api/goals/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar meta" },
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
    const deleted = await prisma.financialGoal.deleteMany({
      where: { id, userId },
    });
    if (deleted.count === 0) {
      return NextResponse.json(
        { error: "Meta não encontrada" },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em DELETE /api/goals/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao excluir meta" },
      { status: 500 }
    );
  }
}
