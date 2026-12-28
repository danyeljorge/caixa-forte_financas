import { prisma } from "@/lib/prisma";
import { getMonthlyDashboardData } from "@/lib/finance";
import { getGoalsOverview } from "@/lib/goals";
import {
  runFinancialProjection,
  shiftYearMonth,
  type ProjectionResult,
} from "@/lib/planning-calc";
import { round2 } from "@/lib/goals-calc";
import { getCurrentDaySP, getCurrentReferenceMonth } from "@/lib/utils";

export async function getPlanningProjection(
  userId: string,
  monthsCount = 12,
  scenarioId?: string | null,
  midMonthOnly = false
) {
  const startMonth = getCurrentReferenceMonth();
  const currentDay = getCurrentDaySP();

  const [
    dashboard,
    goalsOverview,
    settings,
    incomes,
    bills,
    billPaymentsStart,
    expenses,
    installments,
    investments,
    scenarios,
    cardInvoices,
  ] = await Promise.all([
    getMonthlyDashboardData(startMonth, userId),
    getGoalsOverview(userId),
    prisma.financialPlanningSettings.findUnique({ where: { userId } }),
    prisma.income.findMany({ where: { userId } }),
    prisma.monthlyBill.findMany({ where: { userId } }),
    prisma.billPayment.findMany({
      where: { referenceMonth: startMonth, bill: { userId } },
    }),
    prisma.expense.findMany({ where: { userId } }),
    prisma.debtInstallment.findMany({
      where: { debt: { userId }, isPaid: false },
      include: { debt: true },
      orderBy: { dueDate: "asc" },
    }),
    prisma.investment.findMany({ where: { userId } }),
    prisma.financialScenario.findMany({
      where: { userId },
      include: { events: { orderBy: { startDate: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.creditCardInvoice.findMany({
      where: {
        userId,
        status: { notIn: ["PAID", "CANCELLED"] },
        card: { isArchived: false },
      },
      include: {
        card: { select: { name: true, dueDay: true } },
        _count: { select: { installments: true } },
      },
      orderBy: { referenceMonth: "asc" },
    }),
  ]);

  const paidBillIdsStart = new Set(
    billPaymentsStart.filter((bp) => bp.isPaid).map((bp) => bp.billId)
  );

  // Calculate historical monthly variable average from past months (up to 3 prior months)
  const pastMonths = [
    shiftYearMonth(startMonth, -1),
    shiftYearMonth(startMonth, -2),
    shiftYearMonth(startMonth, -3),
  ];
  const pastExpensesByMonth = new Map<string, number>();
  for (const exp of expenses) {
    if (pastMonths.includes(exp.referenceMonth)) {
      pastExpensesByMonth.set(
        exp.referenceMonth,
        (pastExpensesByMonth.get(exp.referenceMonth) ?? 0) + Number(exp.amount)
      );
    }
  }
  const historicalMonthlyVariableAvg =
    pastExpensesByMonth.size > 0
      ? round2(
          Array.from(pastExpensesByMonth.values()).reduce((a, b) => a + b, 0) /
            pastExpensesByMonth.size
        )
      : 0;

  const initialBalanceIsEstimated = settings?.initialBalance === null || settings?.initialBalance === undefined;
  const initialBalance = initialBalanceIsEstimated
    ? 0
    : Number(settings!.initialBalance);

  const minLiquidityReserve = settings
    ? Number(settings.minLiquidityReserve)
    : 0;
  const includeThirteenth = settings?.includeThirteenth ?? false;
  const thirteenthMonth = settings?.thirteenthMonth ?? 12;
  const conservativeFactor = settings ? Number(settings.conservativeFactor) : 0.85;
  const optimisticFactor = settings ? Number(settings.optimisticFactor) : 1.15;

  const baseInput = {
    startMonth,
    monthsCount,
    currentDay,
    midMonthOnly: !initialBalanceIsEstimated && midMonthOnly,
    initialBalance,
    initialBalanceIsEstimated,
    minLiquidityReserve,
    includeThirteenth,
    thirteenthMonth,
    incomes: incomes.map((i) => ({
      id: i.id,
      title: i.title,
      amount: Number(i.amount),
      expectedDay: i.expectedDay,
      isRecurring: i.isRecurring,
      referenceMonth: i.referenceMonth,
    })),
    bills: bills
      .filter((b) => !b.isCardInvoiceBill && b.paymentMethod !== "CREDIT_CARD")
      .map((b) => ({
        id: b.id,
        title: b.title,
        amount: Number(b.amount),
        dueDay: b.dueDay,
        category: b.category,
        isRecurring: b.isRecurring,
        referenceMonth: b.referenceMonth,
        isPaidInStartMonth: paidBillIdsStart.has(b.id),
      })),
    creditCardInvoices: cardInvoices.map((inv) => ({
      id: inv.id,
      cardId: inv.cardId,
      cardName: inv.card.name,
      referenceMonth: inv.referenceMonth,
      dueDay: inv.card.dueDay,
      remainingBalance: Number(inv.remainingBalance),
      installmentsCount: inv._count.installments,
    })),
    scheduledExpenses: expenses.map((e) => ({
      id: e.id,
      title: e.title,
      amount: Number(e.amount),
      category: e.category,
      spentAt: e.spentAt,
      referenceMonth: e.referenceMonth,
    })),
    historicalMonthlyVariableAvg,
    debtInstallments: installments.map((inst) => ({
      id: inst.id,
      debtId: inst.debtId,
      creditor: inst.debt.creditor,
      number: inst.number,
      totalInstallments: inst.debt.installmentsQty ?? inst.number,
      dueDate: inst.dueDate,
      amount: Number(inst.amount),
      isPaid: inst.isPaid,
    })),
    investments: investments.map((inv) => ({
      id: inv.id,
      name: inv.name,
      currentBalance: Number(inv.currentBalance),
      monthlyDeposit: Number(inv.monthlyDeposit),
    })),
    goals: goalsOverview.goals.map((g) => ({
      id: g.id,
      name: g.name,
      plannedMonthlyDeposit: g.plannedMonthlyDeposit,
      investmentId: g.investmentId,
      status: g.status,
      targetDate: g.targetDate ? new Date(g.targetDate) : null,
      remainingAmount: g.metrics.remainingAmount,
      requiredMonthlyDeposit: g.metrics.requiredMonthlyDeposit,
    })),
  };

  const baseProjection = runFinancialProjection(baseInput);

  const selectedScenario = scenarioId
    ? scenarios.find((s) => s.id === scenarioId) ?? null
    : null;

  let simulatedProjection: ProjectionResult | null = null;
  if (selectedScenario) {
    simulatedProjection = runFinancialProjection({
      ...baseInput,
      scenarioEvents: selectedScenario.events.map((ev) => ({
        id: ev.id,
        type: ev.type,
        title: ev.title,
        amount: Number(ev.amount),
        startDate: ev.startDate,
        endDate: ev.endDate,
        installmentsQty: ev.installmentsQty,
        frequency: ev.frequency,
        interestRate: ev.interestRate ? Number(ev.interestRate) : null,
        category: ev.category,
      })),
    });
  }

  // Conservative, Intermediate, Optimistic comparisons
  const conservativeProjection = runFinancialProjection({
    ...baseInput,
    incomeMultiplier: conservativeFactor,
    expenseMultiplier: 1 + (1 - conservativeFactor) * 0.5,
  });
  const optimisticProjection = runFinancialProjection({
    ...baseInput,
    incomeMultiplier: optimisticFactor,
    expenseMultiplier: Math.max(0.7, 1 - (optimisticFactor - 1) * 0.5),
  });

  return {
    currentMonthFreeBalance: round2(dashboard.freeBalance),
    totalInvestedBalance: round2(
      investments.reduce((acc, i) => acc + Number(i.currentBalance), 0)
    ),
    totalReservedInGoals: goalsOverview.summary.totalAccumulated,
    settings: {
      initialBalance: settings?.initialBalance !== null && settings?.initialBalance !== undefined
        ? Number(settings.initialBalance)
        : null,
      minLiquidityReserve,
      includeThirteenth,
      thirteenthMonth,
      conservativeFactor,
      optimisticFactor,
    },
    base: baseProjection,
    simulated: simulatedProjection,
    comparison: {
      current: baseProjection.summary,
      simulated: simulatedProjection?.summary ?? null,
      conservative: conservativeProjection.summary,
      intermediate: baseProjection.summary,
      optimistic: optimisticProjection.summary,
    },
    scenarios: scenarios.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      type: s.type,
      isActive: s.isActive,
      events: s.events.map((ev) => ({
        id: ev.id,
        type: ev.type,
        title: ev.title,
        amount: Number(ev.amount),
        startDate: ev.startDate.toISOString(),
        endDate: ev.endDate ? ev.endDate.toISOString() : null,
        installmentsQty: ev.installmentsQty,
        frequency: ev.frequency,
        interestRate: ev.interestRate ? Number(ev.interestRate) : null,
        category: ev.category,
      })),
    })),
  };
}
