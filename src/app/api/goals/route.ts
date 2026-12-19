import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getGoalsOverview } from "@/lib/goals";
import { requireUserId } from "@/lib/session";

const createGoalSchema = z.object({
  name: z.string().trim().min(1, "Nome da meta obrigatório").max(120),
  description: z.string().trim().max(500).nullable().optional(),
  category: z.string().trim().min(1, "Categoria obrigatória").max(80),
  targetAmount: z.coerce.number().positive("Valor desejado deve ser positivo"),
  initialAmount: z.coerce.number().min(0).default(0),
  startDate: z.string().optional(),
  targetDate: z.string().nullable().optional(),
  plannedMonthlyDeposit: z.coerce.number().min(0).default(0),
  priority: z.enum(["ESSENTIAL", "HIGH", "MEDIUM", "LOW"]).default("MEDIUM"),
  icon: z.string().trim().max(40).default("Target"),
  color: z.string().trim().max(20).default("#0E7C5B"),
  investmentId: z.string().nullable().optional(),
  useInvestmentReturn: z.boolean().default(false),
  allocatedAmount: z.coerce.number().min(0).optional(),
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

export async function GET() {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    const overview = await getGoalsOverview(userId);
    return NextResponse.json(overview);
  } catch (error) {
    console.error("Erro em GET /api/goals:", error);
    return NextResponse.json(
      { error: "Erro ao carregar metas" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createGoalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let validInvestmentId: string | null = null;
    let maxAllocatable = 0;

    if (data.investmentId) {
      const inv = await prisma.investment.findFirst({
        where: { id: data.investmentId, userId },
        include: { allocations: true },
      });
      if (!inv) {
        return NextResponse.json(
          { error: "Investimento vinculado não encontrado" },
          { status: 404 }
        );
      }
      validInvestmentId = inv.id;
      const alreadyAllocated = inv.allocations.reduce(
        (acc, a) => acc + Number(a.allocatedAmount),
        0
      );
      maxAllocatable = Math.max(0, Number(inv.currentBalance) - alreadyAllocated);
    }

    const created = await prisma.$transaction(async (tx) => {
      const goal = await tx.financialGoal.create({
        data: {
          userId,
          name: data.name,
          description: data.description ?? null,
          category: data.category,
          targetAmount: data.targetAmount,
          initialAmount: data.initialAmount,
          startDate: parseDateSafe(data.startDate) ?? new Date(),
          targetDate: parseDateSafe(data.targetDate),
          plannedMonthlyDeposit: data.plannedMonthlyDeposit,
          priority: data.priority,
          icon: data.icon,
          color: data.color,
          investmentId: validInvestmentId,
          useInvestmentReturn: data.useInvestmentReturn,
          emergencyMonths: data.emergencyMonths ?? null,
          essentialMonthlyCost: data.essentialMonthlyCost ?? null,
        },
      });

      if (validInvestmentId) {
        const allocAmt =
          data.allocatedAmount !== undefined
            ? Math.min(data.allocatedAmount, maxAllocatable)
            : maxAllocatable;
        await tx.goalAllocation.create({
          data: {
            userId,
            goalId: goal.id,
            investmentId: validInvestmentId,
            allocatedAmount: allocAmt,
          },
        });
      }

      return goal;
    });

    return NextResponse.json(
      { ...created, targetAmount: Number(created.targetAmount) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro em POST /api/goals:", error);
    return NextResponse.json(
      { error: "Erro ao criar meta" },
      { status: 500 }
    );
  }
}
