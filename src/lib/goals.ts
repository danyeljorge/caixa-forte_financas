import { prisma } from "@/lib/prisma";
import { getMonthlyDashboardData } from "@/lib/finance";
import { getCurrentReferenceMonth } from "@/lib/utils";
import {
  calculateGoalMetrics,
  distributeBudgetAcrossGoals,
  round2,
  type GoalCalculationResult,
  type GoalPriorityType,
  type GoalStatusType,
} from "@/lib/goals-calc";

export const LIQUID_INVESTMENT_TYPES = new Set([
  "CDI / CDB",
  "Tesouro Selic",
  "Reserva / Caixinha",
  "LCI / LCA",
]);

export const ESSENTIAL_BILL_CATEGORIES = new Set([
  "Moradia",
  "Energia / Água",
  "Internet / Celular",
  "Alimentação",
  "Saúde",
  "Transporte",
]);

export interface EnrichedGoal {
  id: string;
  name: string;
  description: string | null;
  category: string;
  targetAmount: number;
  initialAmount: number;
  startDate: string;
  targetDate: string | null;
  plannedMonthlyDeposit: number;
  priority: GoalPriorityType;
  icon: string;
  color: string;
  status: GoalStatusType;
  investmentId: string | null;
  investmentName: string | null;
  investmentType: string | null;
  investmentCurrentBalance: number | null;
  investmentAnnualRate: number | null;
  useInvestmentReturn: boolean;
  emergencyMonths: number | null;
  essentialMonthlyCost: number | null;
  metrics: GoalCalculationResult;
  transactions: Array<{
    id: string;
    type: "CONTRIBUTION" | "WITHDRAWAL" | "EXTRAORDINARY" | "ADJUSTMENT";
    amount: number;
    date: string;
    description: string | null;
    linkedInvestmentId: string | null;
  }>;
}

export async function getGoalsOverview(userId: string) {
  const currentMonth = getCurrentReferenceMonth();

  const [goals, allocations, investments, dashboard, bills, settings] =
    await Promise.all([
      prisma.financialGoal.findMany({
        where: { userId },
        include: {
          investment: true,
          transactions: {
            orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          },
          allocations: true,
        },
        orderBy: [{ createdAt: "desc" }],
      }),
      prisma.goalAllocation.findMany({
        where: { userId },
      }),
      prisma.investment.findMany({
        where: { userId },
        orderBy: { name: "asc" },
      }),
      getMonthlyDashboardData(currentMonth, userId),
      prisma.monthlyBill.findMany({
        where: { userId, isRecurring: true },
        select: { id: true, title: true, amount: true, category: true },
      }),
      prisma.financialPlanningSettings.findUnique({
        where: { userId },
      }),
    ]);

  // Sum allocations per investment to enforce non-duplication
  const allocatedByInvestment = new Map<string, number>();
  for (const alloc of allocations) {
    allocatedByInvestment.set(
      alloc.investmentId,
      round2(
        (allocatedByInvestment.get(alloc.investmentId) ?? 0) +
          Number(alloc.allocatedAmount)
      )
    );
  }

  const enrichedGoals: EnrichedGoal[] = goals.map((g) => {
    const allocRecord = g.investmentId
      ? g.allocations.find((a) => a.investmentId === g.investmentId)
      : null;

    // If GoalAllocation exists, use allocatedAmount (capped at investment balance).
    // If Goal is linked to an investment without explicit GoalAllocation, use investment balance minus other allocations.
    let allocatedInvestmentAmount = 0;
    if (g.investment) {
      const invBal = Number(g.investment.currentBalance);
      if (allocRecord) {
        allocatedInvestmentAmount = Math.min(
          invBal,
          Number(allocRecord.allocatedAmount)
        );
      } else {
        const otherAllocated = allocatedByInvestment.get(g.investment.id) ?? 0;
        allocatedInvestmentAmount = Math.max(0, round2(invBal - otherAllocated));
      }
    }

    const annualRate = g.investment ? Number(g.investment.expectedAnnualRate) : 0;

    const metrics = calculateGoalMetrics({
      targetAmount: Number(g.targetAmount),
      initialAmount: Number(g.initialAmount),
      startDate: g.startDate,
      targetDate: g.targetDate,
      plannedMonthlyDeposit: Number(g.plannedMonthlyDeposit),
      status: g.status,
      useInvestmentReturn: g.useInvestmentReturn,
      annualReturnRatePercent: annualRate,
      allocatedInvestmentAmount,
      transactions: g.transactions.map((t) => ({
        type: t.type,
        amount: Number(t.amount),
        date: t.date,
        linkedInvestmentId: t.linkedInvestmentId,
      })),
    });

    return {
      id: g.id,
      name: g.name,
      description: g.description,
      category: g.category,
      targetAmount: Number(g.targetAmount),
      initialAmount: Number(g.initialAmount),
      startDate: g.startDate.toISOString(),
      targetDate: g.targetDate ? g.targetDate.toISOString() : null,
      plannedMonthlyDeposit: Number(g.plannedMonthlyDeposit),
      priority: g.priority,
      icon: g.icon,
      color: g.color,
      status: g.status,
      investmentId: g.investmentId,
      investmentName: g.investment?.name ?? null,
      investmentType: g.investment?.type ?? null,
      investmentCurrentBalance: g.investment
        ? Number(g.investment.currentBalance)
        : null,
      investmentAnnualRate: g.investment
        ? Number(g.investment.expectedAnnualRate)
        : null,
      useInvestmentReturn: g.useInvestmentReturn,
      emergencyMonths: g.emergencyMonths,
      essentialMonthlyCost: g.essentialMonthlyCost
        ? Number(g.essentialMonthlyCost)
        : null,
      metrics,
      transactions: g.transactions.map((t) => ({
        id: t.id,
        type: t.type,
        amount: Number(t.amount),
        date: t.date.toISOString(),
        description: t.description,
        linkedInvestmentId: t.linkedInvestmentId,
      })),
    };
  });

  const activeGoals = enrichedGoals.filter((g) => g.status === "IN_PROGRESS");
  const completedGoals = enrichedGoals.filter(
    (g) => g.status === "COMPLETED" || g.metrics.classification === "COMPLETED"
  );

  const summary = {
    totalTarget: round2(
      activeGoals.reduce((acc, g) => acc + g.targetAmount, 0)
    ),
    totalAccumulated: round2(
      activeGoals.reduce((acc, g) => acc + g.metrics.accumulatedAmount, 0)
    ),
    totalRemaining: round2(
      activeGoals.reduce((acc, g) => acc + g.metrics.remainingAmount, 0)
    ),
    totalPlannedMonthly: round2(
      activeGoals.reduce((acc, g) => acc + g.plannedMonthlyDeposit, 0)
    ),
    activeCount: activeGoals.length,
    completedCount: completedGoals.length,
  };

  // Monthly capacity = freeBalance + planned deposits already counted? No, freeBalance is income - bills - debts - expenses
  const availableCapacity = Math.max(0, round2(dashboard.freeBalance));
  const minLiquidityReserve = settings
    ? Number(settings.minLiquidityReserve)
    : 0;

  const budgetDistribution = distributeBudgetAcrossGoals(
    activeGoals.map((g) => ({
      id: g.id,
      name: g.name,
      priority: g.priority,
      plannedMonthlyDeposit: g.plannedMonthlyDeposit,
      requiredMonthlyDeposit: g.metrics.requiredMonthlyDeposit,
      remainingAmount: g.metrics.remainingAmount,
    })),
    availableCapacity,
    minLiquidityReserve
  );

  // Essential monthly expenses for Emergency Reserve helper
  const essentialBills = bills.map((b) => ({
    id: b.id,
    title: b.title,
    amount: Number(b.amount),
    category: b.category,
    isDefaultEssential: ESSENTIAL_BILL_CATEGORIES.has(b.category),
  }));
  const defaultEssentialMonthlyCost = round2(
    essentialBills
      .filter((b) => b.isDefaultEssential)
      .reduce((acc, b) => acc + b.amount, 0)
  );
  const liquidInvestmentsBalance = round2(
    investments
      .filter((inv) => LIQUID_INVESTMENT_TYPES.has(inv.type))
      .reduce((acc, inv) => acc + Number(inv.currentBalance), 0)
  );

  return {
    summary,
    goals: enrichedGoals,
    budgetDistribution,
    emergencyContext: {
      defaultEssentialMonthlyCost,
      essentialBills,
      liquidInvestmentsBalance,
    },
    investments: investments.map((inv) => ({
      id: inv.id,
      name: inv.name,
      type: inv.type,
      institution: inv.institution,
      currentBalance: Number(inv.currentBalance),
      monthlyDeposit: Number(inv.monthlyDeposit),
      expectedAnnualRate: Number(inv.expectedAnnualRate),
      allocatedElsewhere: allocatedByInvestment.get(inv.id) ?? 0,
    })),
  };
}
