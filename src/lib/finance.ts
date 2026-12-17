import { prisma } from "@/lib/prisma";
import { buildDueDateForMonth, getMonthDateRange } from "@/lib/utils";

const ensuredMonthKeys = new Set<string>();

export function invalidateEnsuredMonth(userId: string) {
  for (const key of ensuredMonthKeys) {
    if (key.startsWith(`${userId}:`)) {
      ensuredMonthKeys.delete(key);
    }
  }
}

export async function ensureMonthBillPayments(
  referenceMonth: string,
  userId: string
) {
  const cacheKey = `${userId}:${referenceMonth}`;
  if (ensuredMonthKeys.has(cacheKey)) return;

  const bills = await prisma.monthlyBill.findMany({
    where: {
      userId,
      OR: [{ isRecurring: true }, { referenceMonth }],
    },
    select: { id: true },
  });

  if (bills.length > 0) {
    await prisma.billPayment.createMany({
      data: bills.map((bill) => ({
        billId: bill.id,
        referenceMonth,
        isPaid: false,
      })),
      skipDuplicates: true,
    });
  }

  ensuredMonthKeys.add(cacheKey);
}

export interface DashboardObligationItem {
  id: string;
  kind: "BILL" | "DEBT_INSTALLMENT";
  title: string;
  subtitle: string;
  amount: number;
  dueDate: string;
  dueDay: number;
  isPaid: boolean;
  paidAt: string | null;
}

export async function getMonthlyDashboardData(
  referenceMonth: string,
  userId: string
) {
  await ensureMonthBillPayments(referenceMonth, userId);

  const { start, end } = getMonthDateRange(referenceMonth);

  const [incomes, billPayments, installments, debts, investments] =
    await Promise.all([
      prisma.income.findMany({
        where: {
          userId,
          OR: [{ isRecurring: true }, { referenceMonth }],
        },
        orderBy: { expectedDay: "asc" },
      }),
      prisma.billPayment.findMany({
        where: {
          referenceMonth,
          bill: { userId },
        },
        include: { bill: true },
        orderBy: { bill: { dueDay: "asc" } },
      }),
      prisma.debtInstallment.findMany({
        where: {
          debt: { userId },
          dueDate: {
            gte: start,
            lte: end,
          },
        },
        include: { debt: true },
        orderBy: { dueDate: "asc" },
      }),
      prisma.debt.findMany({
        where: { userId },
        include: { installments: true },
      }),
      prisma.investment.findMany({
        where: { userId },
      }),
    ]);

  const totalIncome = incomes.reduce((acc, inc) => acc + Number(inc.amount), 0);

  const billItems: DashboardObligationItem[] = billPayments.map((bp) => {
    const amount = Number(bp.paidAmount ?? bp.bill.amount);
    const dueDate = buildDueDateForMonth(referenceMonth, bp.bill.dueDay);
    return {
      id: bp.id,
      kind: "BILL",
      title: bp.bill.title,
      subtitle: bp.bill.category,
      amount,
      dueDate: dueDate.toISOString(),
      dueDay: bp.bill.dueDay,
      isPaid: bp.isPaid,
      paidAt: bp.paidAt ? bp.paidAt.toISOString() : null,
    };
  });

  const installmentItems: DashboardObligationItem[] = installments.map((inst) => ({
    id: inst.id,
    kind: "DEBT_INSTALLMENT",
    title: `${inst.debt.creditor} (${inst.number}/${inst.debt.installmentsQty ?? "?"})`,
    subtitle: "Acordo Serasa / Dívida",
    amount: Number(inst.amount),
    dueDate: inst.dueDate.toISOString(),
    dueDay: inst.dueDate.getUTCDate(),
    isPaid: inst.isPaid,
    paidAt: inst.paidAt ? inst.paidAt.toISOString() : null,
  }));

  const obligations = [...billItems, ...installmentItems].sort((a, b) => {
    if (a.isPaid !== b.isPaid) return a.isPaid ? 1 : -1;
    return a.dueDay - b.dueDay;
  });

  const totalObligations = obligations.reduce((acc, item) => acc + item.amount, 0);
  const totalPaid = obligations
    .filter((item) => item.isPaid)
    .reduce((acc, item) => acc + item.amount, 0);
  const freeBalance = totalIncome - totalObligations;

  const activeDebts = debts.filter((d) => d.status !== "PAID_OFF");
  const totalDebtRemaining = activeDebts.reduce((acc, d) => {
    if (d.installments.length > 0) {
      return (
        acc +
        d.installments
          .filter((i) => !i.isPaid)
          .reduce((s, i) => s + Number(i.amount), 0)
      );
    }
    return acc + Number(d.agreedAmount ?? d.originalAmount);
  }, 0);
  const totalDebtAgreedOrOriginal = debts.reduce(
    (acc, d) => acc + Number(d.agreedAmount ?? d.originalAmount),
    0
  );
  const debtPaidPercent =
    totalDebtAgreedOrOriginal > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              ((totalDebtAgreedOrOriginal - totalDebtRemaining) /
                totalDebtAgreedOrOriginal) *
                100
            )
          )
        )
      : 0;

  const totalInvestmentsBalance = investments.reduce(
    (acc, inv) => acc + Number(inv.currentBalance),
    0
  );
  const totalMonthlyDeposit = investments.reduce(
    (acc, inv) => acc + Number(inv.monthlyDeposit),
    0
  );

  return {
    referenceMonth,
    totalIncome,
    totalObligations,
    totalPaid,
    freeBalance,
    pendingCount: obligations.filter((item) => !item.isPaid).length,
    obligations,
    debtsSummary: {
      activeCount: activeDebts.length,
      remainingAmount: totalDebtRemaining,
      paidPercent: debtPaidPercent,
    },
    investmentsSummary: {
      totalBalance: totalInvestmentsBalance,
      monthlyDeposit: totalMonthlyDeposit,
      assetsCount: investments.length,
    },
  };
}
