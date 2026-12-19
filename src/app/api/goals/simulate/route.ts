import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { calculateGoalMetrics } from "@/lib/goals-calc";
import { requireUserId } from "@/lib/session";

const simSchema = z.object({
  targetAmount: z.coerce.number().positive(),
  initialAmount: z.coerce.number().min(0),
  plannedMonthlyDeposit: z.coerce.number().min(0),
  targetDate: z.string().nullable().optional(),
  useInvestmentReturn: z.boolean().default(false),
  annualReturnRatePercent: z.coerce.number().min(-90).max(200).default(0),
});

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = simSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const targetDate =
      d.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(d.targetDate)
        ? new Date(`${d.targetDate}T12:00:00.000Z`)
        : null;

    const metrics = calculateGoalMetrics({
      targetAmount: d.targetAmount,
      initialAmount: d.initialAmount,
      startDate: new Date(),
      targetDate,
      plannedMonthlyDeposit: d.plannedMonthlyDeposit,
      status: "IN_PROGRESS",
      useInvestmentReturn: d.useInvestmentReturn,
      annualReturnRatePercent: d.annualReturnRatePercent,
      allocatedInvestmentAmount: 0,
      transactions: [],
    });

    return NextResponse.json(metrics);
  } catch (error) {
    console.error("Erro em POST /api/goals/simulate:", error);
    return NextResponse.json(
      { error: "Erro ao simular meta" },
      { status: 500 }
    );
  }
}
