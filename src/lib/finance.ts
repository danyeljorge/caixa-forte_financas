import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCreditCardsOverview } from "@/lib/credit-cards";
import {
  buildDueDateForMonth,
  getCurrentDaySP,
  getCurrentReferenceMonth,
  getMonthDateRange,
} from "@/lib/utils";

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
  billId?: string;
  kind: "BILL" | "DEBT_INSTALLMENT" | "EXPENSE";
  title: string;
  subtitle: string;
  amount: number;
  paidAmount?: number | null;
  remainingAmount?: number;
  dueDate: string;
  dueDay: number;
  isPaid: boolean;
  paidAt: string | null;
  isCardInvoice?: boolean;
  creditCardId?: string | null;
  invoiceId?: string | null;
  paymentMethod?: string;
  paidWithCard?: boolean;
  isCreditCardPurchase?: boolean;
  creditCardName?: string | null;
}

export interface MonthlyFlowPoint {
  month: string;
  label: string;
  income: number;
  expenses: number;
  freeBalance: number;
}

const SHORT_MONTH_LABELS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

function buildPreviousMonths(referenceMonth: string, count: number): string[] {
  const [y, m] = referenceMonth.split("-").map(Number);
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    result.push(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
    );
  }
  return result;
}

export async function getMonthlyFlowHistory(
  referenceMonth: string,
  userId: string,
  monthsCount = 5
): Promise<MonthlyFlowPoint[]> {
  const months = buildPreviousMonths(referenceMonth, monthsCount);
  const firstRange = getMonthDateRange(months[0]);
  const lastRange = getMonthDateRange(months[months.length - 1]);

  const [incomes, bills, billPayments, installments, expenses] =
    await Promise.all([
      prisma.income.findMany({
        where: {
          userId,
          OR: [{ isRecurring: true }, { referenceMonth: { in: months } }],
        },
        select: { amount: true, isRecurring: true, referenceMonth: true },
      }),
      prisma.monthlyBill.findMany({
        where: {
          userId,
          OR: [{ isRecurring: true }, { referenceMonth: { in: months } }],
        },
        select: { id: true, amount: true, isRecurring: true, referenceMonth: true },
      }),
      prisma.billPayment.findMany({
        where: {
          referenceMonth: { in: months },
          bill: { userId },
        },
        select: {
          billId: true,
          referenceMonth: true,
          paidAmount: true,
          paidWithCardTransactionId: true,
          bill: { select: { amount: true, isCardInvoiceBill: true } },
        },
      }),
      prisma.debtInstallment.findMany({
        where: {
          debt: { userId },
          dueDate: { gte: firstRange.start, lte: lastRange.end },
        },
        select: { amount: true, dueDate: true },
      }),
      prisma.expense.findMany({
        where: {
          userId,
          referenceMonth: { in: months },
        },
        select: { amount: true, referenceMonth: true },
      }),
    ]);

  const paymentsByMonth = new Map<string, Map<string, number>>();
  for (const bp of billPayments) {
    let map = paymentsByMonth.get(bp.referenceMonth);
    if (!map) {
      map = new Map();
      paymentsByMonth.set(bp.referenceMonth, map);
    }
    const val = bp.paidWithCardTransactionId
      ? 0
      : Number(bp.bill.isCardInvoiceBill ? bp.bill.amount : (bp.paidAmount ?? bp.bill.amount));
    map.set(bp.billId, val);
  }

  return months.map((m) => {
    const [, mm] = m.split("-").map(Number);
    const label = SHORT_MONTH_LABELS[(mm - 1) % 12] ?? m;

    const monthIncome = incomes.reduce((acc, inc) => {
      if (inc.isRecurring || inc.referenceMonth === m) {
        return acc + Number(inc.amount);
      }
      return acc;
    }, 0);

    const monthPayments = paymentsByMonth.get(m);
    const monthBills = bills.reduce((acc, b) => {
      if (monthPayments?.has(b.id)) {
        return acc + (monthPayments.get(b.id) ?? 0);
      }
      if (b.isRecurring || b.referenceMonth === m) {
        return acc + Number(b.amount);
      }
      return acc;
    }, 0);

    const { start, end } = getMonthDateRange(m);
    const monthInstallments = installments.reduce((acc, inst) => {
      if (inst.dueDate >= start && inst.dueDate <= end) {
        return acc + Number(inst.amount);
      }
      return acc;
    }, 0);

    const monthExpenses = expenses.reduce((acc, exp) => {
      if (exp.referenceMonth === m) {
        return acc + Number(exp.amount);
      }
      return acc;
    }, 0);

    const totalOut = monthBills + monthInstallments + monthExpenses;
    return {
      month: m,
      label,
      income: monthIncome,
      expenses: totalOut,
      freeBalance: monthIncome - totalOut,
    };
  });
}

export async function getMonthlyDashboardData(
  referenceMonth: string,
  userId: string
) {
  await ensureMonthBillPayments(referenceMonth, userId);

  const { start, end } = getMonthDateRange(referenceMonth);

  const [incomes, billPayments, installments, expenses, cardPurchases, debts, investments, monthlyFlow, creditCardsOverview] =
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
        include: {
          bill: {
            include: {
              cardInvoice: {
                select: {
                  id: true,
                  cardId: true,
                  status: true,
                  remainingBalance: true,
                  paymentsTotal: true,
                },
              },
            },
          },
        },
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
      prisma.expense.findMany({
        where: {
          userId,
          referenceMonth,
        },
        orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }],
      }),
      prisma.creditCardTransaction.findMany({
        where: {
          userId,
          type: "PURCHASE",
          direction: "DEBIT",
          isReversed: false,
          occurredAt: { gte: start, lte: end },
        },
        include: { card: { select: { name: true } } },
        orderBy: { occurredAt: "desc" },
      }),
      prisma.debt.findMany({
        where: { userId },
        include: { installments: true },
      }),
      prisma.investment.findMany({
        where: { userId },
      }),
      getMonthlyFlowHistory(referenceMonth, userId, 5),
      getCreditCardsOverview(userId),
    ]);

  const totalIncome = incomes.reduce((acc, inc) => acc + Number(inc.amount), 0);

  const billItems: DashboardObligationItem[] = billPayments.map((bp) => {
    const isCardInvoice = bp.bill.isCardInvoiceBill;
    const paidWithCard = Boolean(bp.paidWithCardTransactionId);
    const amount = isCardInvoice
      ? Number(bp.bill.amount)
      : Number(bp.paidAmount ?? bp.bill.amount);
    const paidAmount = bp.paidAmount !== null && bp.paidAmount !== undefined ? Number(bp.paidAmount) : null;
    const remainingAmount = isCardInvoice
      ? Number(bp.bill.cardInvoice?.remainingBalance ?? Math.max(0, amount - (paidAmount ?? 0)))
      : bp.isPaid
        ? 0
        : amount;
    const dueDate = buildDueDateForMonth(referenceMonth, bp.bill.dueDay);
    return {
      id: bp.id,
      billId: bp.billId,
      kind: "BILL",
      title: bp.bill.title,
      subtitle: bp.bill.category,
      amount,
      paidAmount,
      remainingAmount,
      dueDate: dueDate.toISOString(),
      dueDay: bp.bill.dueDay,
      isPaid: bp.isPaid,
      paidAt: bp.paidAt ? bp.paidAt.toISOString() : null,
      isCardInvoice,
      creditCardId: bp.bill.cardInvoice?.cardId ?? bp.bill.creditCardId ?? null,
      invoiceId: bp.bill.cardInvoice?.id ?? null,
      paymentMethod: bp.bill.paymentMethod,
      paidWithCard,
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

  const expenseItems: DashboardObligationItem[] = expenses.map((exp) => ({
    id: exp.id,
    kind: "EXPENSE",
    title: exp.title,
    subtitle: exp.category,
    amount: Number(exp.amount),
    dueDate: exp.spentAt.toISOString(),
    dueDay: exp.spentAt.getUTCDate(),
    isPaid: true,
    paidAt: exp.spentAt.toISOString(),
  }));

  const cardPurchaseItems: DashboardObligationItem[] = cardPurchases.map((purchase) => ({
    id: purchase.id,
    kind: "EXPENSE",
    title: purchase.description,
    subtitle: `${purchase.category} • Cartão ${purchase.card.name}`,
    amount: Number(purchase.amount),
    dueDate: purchase.occurredAt.toISOString(),
    dueDay: purchase.occurredAt.getUTCDate(),
    isPaid: true,
    paidAt: purchase.occurredAt.toISOString(),
    isCreditCardPurchase: true,
    creditCardId: purchase.cardId,
    creditCardName: purchase.card.name,
  }));

  const obligations = [...billItems, ...installmentItems, ...expenseItems, ...cardPurchaseItems].sort((a, b) => {
    if (a.isPaid !== b.isPaid) return a.isPaid ? 1 : -1;
    return a.dueDay - b.dueDay;
  });

  const totalExpenses = expenseItems.reduce((acc, item) => acc + item.amount, 0);
  const totalObligations = obligations.reduce(
    (acc, item) =>
      acc + (item.paidWithCard || item.isCreditCardPurchase ? 0 : item.amount),
    0
  );
  const totalPaid = obligations.reduce((acc, item) => {
    if (item.paidWithCard || item.isCreditCardPurchase) return acc;
    if (item.isPaid) return acc + item.amount;
    if (item.isCardInvoice && item.paidAmount) return acc + item.paidAmount;
    return acc;
  }, 0);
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
    totalExpenses,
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
    creditCardsSummary: creditCardsOverview.summary,
    monthlyFlow,
  };
}

export async function checkAccountBalanceForInvestment(
  userId: string,
  amount: number,
  referenceMonth = getCurrentReferenceMonth()
): Promise<{ ok: boolean; freeBalance: number; referenceMonth: string }> {
  const dashboard = await getMonthlyDashboardData(referenceMonth, userId);
  const ok = Math.round((amount - dashboard.freeBalance) * 100) <= 0;
  return {
    ok,
    freeBalance: dashboard.freeBalance,
    referenceMonth,
  };
}

export async function recordInvestmentOutflow(
  tx: Prisma.TransactionClient,
  userId: string,
  investmentName: string,
  amount: number,
  referenceMonth = getCurrentReferenceMonth()
) {
  const bill = await tx.monthlyBill.create({
    data: {
      userId,
      title: `Investimento: ${investmentName}`,
      amount,
      dueDay: getCurrentDaySP(),
      category: "Investimento",
      isRecurring: false,
      referenceMonth,
    },
  });

  await tx.billPayment.create({
    data: {
      billId: bill.id,
      referenceMonth,
      isPaid: true,
      paidAt: new Date(),
      paidAmount: amount,
    },
  });

  return bill;
}

export async function recordInvestmentInflow(
  tx: Prisma.TransactionClient,
  userId: string,
  investmentName: string,
  amount: number,
  referenceMonth = getCurrentReferenceMonth()
) {
  return tx.income.create({
    data: {
      userId,
      title: `Resgate Investimento: ${investmentName}`,
      amount,
      expectedDay: getCurrentDaySP(),
      isRecurring: false,
      referenceMonth,
    },
  });
}
