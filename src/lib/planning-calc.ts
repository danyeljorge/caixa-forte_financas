function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type ProjectionEventKind =
  | "INCOME"
  | "EXTRA_INCOME"
  | "BILL"
  | "ESTIMATED_VARIABLE"
  | "DEBT_INSTALLMENT"
  | "DEBT_ENDING"
  | "INVESTMENT_DEPOSIT"
  | "GOAL_DEPOSIT"
  | "GOAL_DEADLINE"
  | "SCENARIO_EVENT";

export interface ProjectedEvent {
  id: string;
  kind: ProjectionEventKind;
  title: string;
  category: string;
  amount: number; // positive for inflow, negative for outflow, 0 for milestone
  day: number;
  date: string; // YYYY-MM-DD
  isEstimated: boolean;
  isScenario?: boolean;
}

export interface ProjectedMonth {
  month: string; // YYYY-MM
  initialBalance: number;
  totalIncome: number;
  totalBillsAndExpenses: number;
  totalDebtInstallments: number;
  totalPlannedDeposits: number;
  operationalResult: number;
  availableAfterCommitments: number;
  finalBalance: number;
  accumulatedBalance: number;
  additionalDepositCapacity: number;
  incomeCommitmentPercent: number;
  isNegativeRisk: boolean;
  isHighCommitment: boolean;
  events: ProjectedEvent[];
}

export interface FinancialOpportunity {
  id: string;
  type:
    | "INSTALLMENT_ENDING"
    | "EXPENSE_REDUCTION"
    | "HIGH_SURPLUS_MONTH"
    | "EXTRAORDINARY_INCOME"
    | "GOAL_INSUFFICIENT"
    | "BUDGET_CONFLICT"
    | "DEFICIT_RISK";
  title: string;
  description: string;
  month: string;
  amount: number;
  severity: "info" | "positive" | "warning" | "danger";
}

export interface PlanningIncomeInput {
  id: string;
  title: string;
  amount: number;
  expectedDay: number;
  isRecurring: boolean;
  referenceMonth: string | null;
}

export interface PlanningBillInput {
  id: string;
  title: string;
  amount: number;
  dueDay: number;
  category: string;
  isRecurring: boolean;
  referenceMonth: string | null;
  isPaidInStartMonth?: boolean;
}

export interface PlanningExpenseInput {
  id: string;
  title: string;
  amount: number;
  category: string;
  spentAt: Date;
  referenceMonth: string;
}

export interface PlanningInstallmentInput {
  id: string;
  debtId: string;
  creditor: string;
  number: number;
  totalInstallments: number;
  dueDate: Date;
  amount: number;
  isPaid: boolean;
}

export interface PlanningInvestmentInput {
  id: string;
  name: string;
  currentBalance: number;
  monthlyDeposit: number;
}

export interface PlanningGoalInput {
  id: string;
  name: string;
  plannedMonthlyDeposit: number;
  investmentId: string | null;
  status: string;
  targetDate: Date | null;
  remainingAmount: number;
  requiredMonthlyDeposit: number | null;
}

export interface ScenarioEventInput {
  id: string;
  type:
    | "INSTALLMENT_PURCHASE"
    | "CASH_PURCHASE"
    | "INCOME_INCREASE"
    | "INCOME_DECREASE"
    | "TEMPORARY_INCOME_LOSS"
    | "NEW_INCOME"
    | "NEW_RECURRING_EXPENSE"
    | "CANCEL_SUBSCRIPTION"
    | "EARLY_DEBT_PAYOFF"
    | "INCREASE_INVESTMENT"
    | "EMERGENCY_EXPENSE"
    | "BUDGET_CHANGE";
  title: string;
  amount: number;
  startDate: Date;
  endDate: Date | null;
  installmentsQty: number | null;
  frequency: "ONCE" | "MONTHLY";
  interestRate?: number | null;
  category?: string | null;
}

export interface PlanningCardInvoiceInput {
  id: string;
  cardId: string;
  cardName: string;
  referenceMonth: string;
  dueDay: number;
  remainingBalance: number;
  installmentsCount: number;
}

export interface ProjectionEngineInput {
  startMonth: string; // YYYY-MM
  monthsCount: number;
  currentDay?: number; // used when midMonthOnly is true
  midMonthOnly?: boolean;
  initialBalance: number;
  initialBalanceIsEstimated: boolean;
  minLiquidityReserve?: number;
  includeThirteenth?: boolean;
  thirteenthMonth?: number;
  incomeMultiplier?: number;
  expenseMultiplier?: number;
  incomes: PlanningIncomeInput[];
  bills: PlanningBillInput[];
  creditCardInvoices?: PlanningCardInvoiceInput[];
  scheduledExpenses: PlanningExpenseInput[];
  historicalMonthlyVariableAvg?: number;
  debtInstallments: PlanningInstallmentInput[];
  investments: PlanningInvestmentInput[];
  goals: PlanningGoalInput[];
  scenarioEvents?: ScenarioEventInput[];
}

export interface ProjectionSummary {
  startMonth: string;
  monthsCount: number;
  initialBalance: number;
  initialBalanceIsEstimated: boolean;
  endBalance: number;
  avgMonthlyAvailable: number;
  totalProjectedIncome: number;
  totalProjectedExpenses: number;
  totalProjectedDebts: number;
  totalPlannedDeposits: number;
  negativeRiskMonthsCount: number;
}

export interface ProjectionResult {
  summary: ProjectionSummary;
  months: ProjectedMonth[];
  opportunities: FinancialOpportunity[];
}

export function shiftYearMonth(ym: string, offset: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function yearMonthFromDate(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function clampDay(ym: string, day: number): string {
  const [y, m] = ym.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const clamped = Math.min(Math.max(1, day), lastDay);
  return `${ym}-${String(clamped).padStart(2, "0")}`;
}

function compareYearMonth(a: string, b: string): number {
  return a.localeCompare(b);
}

export function runFinancialProjection(
  input: ProjectionEngineInput
): ProjectionResult {
  const monthsCount = Math.max(1, Math.min(60, input.monthsCount));
  const incomeMultiplier = input.incomeMultiplier ?? 1;
  const expenseMultiplier = input.expenseMultiplier ?? 1;
  const currentDay = input.currentDay ?? 1;
  const minLiquidityReserve = input.minLiquidityReserve ?? 0;

  // Deduplicate investment deposits vs goal deposits when a goal is linked to an investment
  const activeGoals = input.goals.filter((g) => g.status === "IN_PROGRESS");
  const linkedInvestmentIds = new Set(
    activeGoals.map((g) => g.investmentId).filter(Boolean) as string[]
  );

  // Track last installment per debt to emit DEBT_ENDING milestone
  const debtLastMonth = new Map<string, { month: string; creditor: string; amount: number }>();
  for (const inst of input.debtInstallments) {
    if (inst.isPaid) continue;
    const instMonth = yearMonthFromDate(inst.dueDate);
    const prev = debtLastMonth.get(inst.debtId);
    if (!prev || compareYearMonth(instMonth, prev.month) > 0) {
      debtLastMonth.set(inst.debtId, {
        month: instMonth,
        creditor: inst.creditor,
        amount: inst.amount,
      });
    }
  }

  const months: ProjectedMonth[] = [];
  let runningBalance = round2(input.initialBalance);

  for (let i = 0; i < monthsCount; i++) {
    const ym = shiftYearMonth(input.startMonth, i);
    const isStartMonth = i === 0;
    const monthNum = Number(ym.split("-")[1]);
    const events: ProjectedEvent[] = [];

    let totalIncome = 0;
    let totalBillsAndExpenses = 0;
    let totalDebtInstallments = 0;
    let totalPlannedDeposits = 0;

    // 1. Incomes
    for (const inc of input.incomes) {
      const applies = inc.isRecurring || inc.referenceMonth === ym;
      if (!applies) continue;
      if (isStartMonth && input.midMonthOnly && inc.expectedDay < currentDay) {
        continue;
      }
      const amt = round2(inc.amount * incomeMultiplier);
      totalIncome += amt;
      events.push({
        id: `inc-${inc.id}-${ym}`,
        kind: inc.isRecurring ? "INCOME" : "EXTRA_INCOME",
        title: inc.title,
        category: inc.isRecurring ? "Receita recorrente" : "Receita extraordinária",
        amount: amt,
        day: inc.expectedDay,
        date: clampDay(ym, inc.expectedDay),
        isEstimated: false,
      });
    }

    // 13th salary if enabled
    if (input.includeThirteenth && monthNum === (input.thirteenthMonth ?? 12)) {
      const recurringTotal = input.incomes
        .filter((inc) => inc.isRecurring)
        .reduce((acc, inc) => acc + inc.amount, 0);
      if (recurringTotal > 0) {
        const thirteenthAmt = round2(recurringTotal * incomeMultiplier);
        totalIncome += thirteenthAmt;
        events.push({
          id: `13th-${ym}`,
          kind: "EXTRA_INCOME",
          title: "13º Salário (estimado)",
          category: "Receita extraordinária",
          amount: thirteenthAmt,
          day: 20,
          date: clampDay(ym, 20),
          isEstimated: true,
        });
      }
    }

    // 2. Bills
    for (const bill of input.bills) {
      const applies = bill.isRecurring || bill.referenceMonth === ym;
      if (!applies) continue;
      if (isStartMonth && input.midMonthOnly && bill.isPaidInStartMonth) {
        continue;
      }
      const amt = round2(bill.amount * expenseMultiplier);
      totalBillsAndExpenses += amt;
      events.push({
        id: `bill-${bill.id}-${ym}`,
        kind: "BILL",
        title: bill.title,
        category: bill.category,
        amount: -amt,
        day: bill.dueDay,
        date: clampDay(ym, bill.dueDay),
        isEstimated: false,
      });
    }

    // 2b. Faturas de Cartão de Crédito (saldo restante)
    if (input.creditCardInvoices && input.creditCardInvoices.length > 0) {
      for (const inv of input.creditCardInvoices) {
        if (inv.referenceMonth !== ym || inv.remainingBalance <= 0) continue;
        const amt = round2(inv.remainingBalance * expenseMultiplier);
        totalBillsAndExpenses += amt;
        events.push({
          id: `cc-inv-${inv.id}-${ym}`,
          kind: "BILL",
          title: `Fatura ${inv.cardName}`,
          category: "Cartão de Crédito",
          amount: -amt,
          day: inv.dueDay,
          date: clampDay(ym, inv.dueDay),
          isEstimated: false,
        });
      }
    }

    // 3. Scheduled one-off expenses
    for (const exp of input.scheduledExpenses) {
      if (exp.referenceMonth !== ym) continue;
      const day = exp.spentAt.getUTCDate();
      if (isStartMonth && input.midMonthOnly && day < currentDay) continue;
      const amt = round2(exp.amount * expenseMultiplier);
      totalBillsAndExpenses += amt;
      events.push({
        id: `exp-${exp.id}`,
        kind: "BILL",
        title: exp.title,
        category: exp.category,
        amount: -amt,
        day,
        date: clampDay(ym, day),
        isEstimated: false,
      });
    }

    // 4. Historical variable expense estimate for future months
    if (
      !isStartMonth &&
      input.historicalMonthlyVariableAvg &&
      input.historicalMonthlyVariableAvg > 0
    ) {
      const estAmt = round2(input.historicalMonthlyVariableAvg * expenseMultiplier);
      totalBillsAndExpenses += estAmt;
      events.push({
        id: `est-var-${ym}`,
        kind: "ESTIMATED_VARIABLE",
        title: "Gastos variáveis estimados (média histórica)",
        category: "Estimativa",
        amount: -estAmt,
        day: 15,
        date: clampDay(ym, 15),
        isEstimated: true,
      });
    }

    // 5. Debt installments
    for (const inst of input.debtInstallments) {
      if (inst.isPaid) continue;
      if (yearMonthFromDate(inst.dueDate) !== ym) continue;
      const day = inst.dueDate.getUTCDate();
      const amt = round2(inst.amount);
      totalDebtInstallments += amt;
      events.push({
        id: `inst-${inst.id}`,
        kind: "DEBT_INSTALLMENT",
        title: `${inst.creditor} (${inst.number}/${inst.totalInstallments})`,
        category: "Dívida / Parcela",
        amount: -amt,
        day,
        date: clampDay(ym, day),
        isEstimated: false,
      });
    }

    // Debt ending milestones
    for (const [debtId, info] of debtLastMonth.entries()) {
      if (info.month === ym) {
        events.push({
          id: `debt-end-${debtId}-${ym}`,
          kind: "DEBT_ENDING",
          title: `Última parcela: ${info.creditor}`,
          category: "Marco financeiro",
          amount: 0,
          day: 28,
          date: clampDay(ym, 28),
          isEstimated: false,
        });
      }
    }

    // 6. Investments (skip those covered by a linked goal to prevent double-counting)
    for (const inv of input.investments) {
      if (inv.monthlyDeposit <= 0) continue;
      if (linkedInvestmentIds.has(inv.id)) continue;
      const amt = round2(inv.monthlyDeposit);
      totalPlannedDeposits += amt;
      events.push({
        id: `inv-${inv.id}-${ym}`,
        kind: "INVESTMENT_DEPOSIT",
        title: `Aporte: ${inv.name}`,
        category: "Investimento",
        amount: -amt,
        day: 10,
        date: clampDay(ym, 10),
        isEstimated: false,
      });
    }

    // 7. Goals planned deposits & deadlines
    for (const goal of activeGoals) {
      if (goal.plannedMonthlyDeposit > 0 && goal.remainingAmount > 0) {
        const amt = round2(goal.plannedMonthlyDeposit);
        totalPlannedDeposits += amt;
        events.push({
          id: `goal-${goal.id}-${ym}`,
          kind: "GOAL_DEPOSIT",
          title: `Meta: ${goal.name}`,
          category: "Meta financeira",
          amount: -amt,
          day: 10,
          date: clampDay(ym, 10),
          isEstimated: false,
        });
      }
      if (goal.targetDate && yearMonthFromDate(goal.targetDate) === ym) {
        events.push({
          id: `goal-end-${goal.id}`,
          kind: "GOAL_DEADLINE",
          title: `Prazo da meta: ${goal.name}`,
          category: "Marco de meta",
          amount: 0,
          day: goal.targetDate.getUTCDate(),
          date: clampDay(ym, goal.targetDate.getUTCDate()),
          isEstimated: false,
        });
      }
    }

    // 8. Scenario hypothetical events
    for (const ev of input.scenarioEvents ?? []) {
      const startYm = yearMonthFromDate(ev.startDate);
      const endYm = ev.endDate ? yearMonthFromDate(ev.endDate) : null;
      if (compareYearMonth(ym, startYm) < 0) continue;

      let applies = false;
      if (ev.type === "INSTALLMENT_PURCHASE") {
        const qty = Math.max(1, ev.installmentsQty ?? 1);
        const lastInstallmentYm = shiftYearMonth(startYm, qty - 1);
        applies = compareYearMonth(ym, lastInstallmentYm) <= 0;
      } else if (ev.frequency === "ONCE") {
        applies = ym === startYm;
      } else {
        applies = endYm === null || compareYearMonth(ym, endYm) <= 0;
      }

      if (!applies) continue;

      const day = ev.startDate.getUTCDate();
      const absAmt = round2(Math.abs(ev.amount));

      if (ev.type === "INCOME_INCREASE" || ev.type === "NEW_INCOME") {
        totalIncome += absAmt;
        events.push({
          id: `scen-${ev.id}-${ym}`,
          kind: "SCENARIO_EVENT",
          title: `[Cenário] ${ev.title}`,
          category: ev.category || "Simulação de receita",
          amount: absAmt,
          day,
          date: clampDay(ym, day),
          isEstimated: true,
          isScenario: true,
        });
      } else if (
        ev.type === "INCOME_DECREASE" ||
        ev.type === "TEMPORARY_INCOME_LOSS"
      ) {
        totalIncome = round2(Math.max(0, totalIncome - absAmt));
        events.push({
          id: `scen-${ev.id}-${ym}`,
          kind: "SCENARIO_EVENT",
          title: `[Cenário] ${ev.title}`,
          category: ev.category || "Redução de renda",
          amount: -absAmt,
          day,
          date: clampDay(ym, day),
          isEstimated: true,
          isScenario: true,
        });
      } else if (ev.type === "CANCEL_SUBSCRIPTION") {
        totalBillsAndExpenses = round2(Math.max(0, totalBillsAndExpenses - absAmt));
        events.push({
          id: `scen-${ev.id}-${ym}`,
          kind: "SCENARIO_EVENT",
          title: `[Cenário] Economia: ${ev.title}`,
          category: ev.category || "Economia simulada",
          amount: absAmt,
          day,
          date: clampDay(ym, day),
          isEstimated: true,
          isScenario: true,
        });
      } else if (ev.type === "INCREASE_INVESTMENT") {
        totalPlannedDeposits += absAmt;
        events.push({
          id: `scen-${ev.id}-${ym}`,
          kind: "SCENARIO_EVENT",
          title: `[Cenário] Aporte: ${ev.title}`,
          category: ev.category || "Simulação de aporte",
          amount: -absAmt,
          day,
          date: clampDay(ym, day),
          isEstimated: true,
          isScenario: true,
        });
      } else {
        // INSTALLMENT_PURCHASE, CASH_PURCHASE, NEW_RECURRING_EXPENSE, EARLY_DEBT_PAYOFF, EMERGENCY_EXPENSE, BUDGET_CHANGE
        totalBillsAndExpenses += absAmt;
        events.push({
          id: `scen-${ev.id}-${ym}`,
          kind: "SCENARIO_EVENT",
          title: `[Cenário] ${ev.title}`,
          category: ev.category || "Despesa simulada",
          amount: -absAmt,
          day,
          date: clampDay(ym, day),
          isEstimated: true,
          isScenario: true,
        });
      }
    }

    totalIncome = round2(totalIncome);
    totalBillsAndExpenses = round2(totalBillsAndExpenses);
    totalDebtInstallments = round2(totalDebtInstallments);
    totalPlannedDeposits = round2(totalPlannedDeposits);

    const operationalResult = round2(
      totalIncome - totalBillsAndExpenses - totalDebtInstallments
    );
    const availableAfterCommitments = round2(
      operationalResult - totalPlannedDeposits
    );
    const finalBalance = round2(runningBalance + availableAfterCommitments);
    const additionalDepositCapacity = round2(
      Math.max(0, finalBalance - minLiquidityReserve)
    );
    const totalOutflows =
      totalBillsAndExpenses + totalDebtInstallments + totalPlannedDeposits;
    const incomeCommitmentPercent =
      totalIncome > 0
        ? Math.min(200, Math.round((totalOutflows / totalIncome) * 100))
        : totalOutflows > 0
        ? 100
        : 0;

    events.sort((a, b) => a.day - b.day);

    months.push({
      month: ym,
      initialBalance: runningBalance,
      totalIncome,
      totalBillsAndExpenses,
      totalDebtInstallments,
      totalPlannedDeposits,
      operationalResult,
      availableAfterCommitments,
      finalBalance,
      accumulatedBalance: finalBalance,
      additionalDepositCapacity,
      incomeCommitmentPercent,
      isNegativeRisk: finalBalance < 0,
      isHighCommitment: incomeCommitmentPercent > 85,
      events,
    });

    runningBalance = finalBalance;
  }

  const totalProjectedIncome = round2(
    months.reduce((acc, m) => acc + m.totalIncome, 0)
  );
  const totalProjectedExpenses = round2(
    months.reduce((acc, m) => acc + m.totalBillsAndExpenses, 0)
  );
  const totalProjectedDebts = round2(
    months.reduce((acc, m) => acc + m.totalDebtInstallments, 0)
  );
  const totalPlannedDeposits = round2(
    months.reduce((acc, m) => acc + m.totalPlannedDeposits, 0)
  );
  const avgMonthlyAvailable = round2(
    months.reduce((acc, m) => acc + m.availableAfterCommitments, 0) /
      months.length
  );
  const negativeRiskMonthsCount = months.filter((m) => m.isNegativeRisk).length;

  const opportunities = detectFinancialOpportunities(
    months,
    debtLastMonth,
    activeGoals
  );

  return {
    summary: {
      startMonth: input.startMonth,
      monthsCount,
      initialBalance: round2(input.initialBalance),
      initialBalanceIsEstimated: input.initialBalanceIsEstimated,
      endBalance: months[months.length - 1]?.finalBalance ?? input.initialBalance,
      avgMonthlyAvailable,
      totalProjectedIncome,
      totalProjectedExpenses,
      totalProjectedDebts,
      totalPlannedDeposits,
      negativeRiskMonthsCount,
    },
    months,
    opportunities,
  };
}

function detectFinancialOpportunities(
  months: ProjectedMonth[],
  debtLastMonth: Map<string, { month: string; creditor: string; amount: number }>,
  activeGoals: PlanningGoalInput[]
): FinancialOpportunity[] {
  const opportunities: FinancialOpportunity[] = [];

  // 1. Installments ending within the projection window
  for (const [debtId, info] of debtLastMonth.entries()) {
    const idx = months.findIndex((m) => m.month === info.month);
    if (idx !== -1 && idx < months.length - 1) {
      const nextMonth = months[idx + 1].month;
      opportunities.push({
        id: `opp-debt-${debtId}`,
        type: "INSTALLMENT_ENDING",
        title: `Liberação após término de ${info.creditor}`,
        description: `A última parcela vence em ${info.month}. A partir de ${nextMonth}, você libera cerca de R$ ${info.amount.toFixed(2)}/mês para redirecionar a metas ou reserva.`,
        month: nextMonth,
        amount: round2(info.amount),
        severity: "positive",
      });
    }
  }

  // 2. Deficit risk months
  const firstNegative = months.find((m) => m.isNegativeRisk);
  if (firstNegative) {
    opportunities.push({
      id: `opp-deficit-${firstNegative.month}`,
      type: "DEFICIT_RISK",
      title: `Risco de saldo negativo em ${firstNegative.month}`,
      description: `A projeção indica saldo final de R$ ${firstNegative.finalBalance.toFixed(2)} neste mês. Revise despesas não essenciais ou ajuste aportes planejados antes desse período.`,
      month: firstNegative.month,
      amount: round2(Math.abs(firstNegative.finalBalance)),
      severity: "danger",
    });
  }

  // 3. Best surplus month
  let bestMonth: ProjectedMonth | null = null;
  for (const m of months) {
    if (
      m.availableAfterCommitments > 0 &&
      (!bestMonth || m.availableAfterCommitments > bestMonth.availableAfterCommitments)
    ) {
      bestMonth = m;
    }
  }
  if (bestMonth) {
    opportunities.push({
      id: `opp-surplus-${bestMonth.month}`,
      type: "HIGH_SURPLUS_MONTH",
      title: `Maior disponibilidade em ${bestMonth.month}`,
      description: `Mês com maior sobra operacional prevista após compromissos (R$ ${bestMonth.availableAfterCommitments.toFixed(2)}). Bom momento para aporte extraordinário.`,
      month: bestMonth.month,
      amount: round2(bestMonth.availableAfterCommitments),
      severity: "info",
    });
  }

  // 4. Goals with insufficient planned deposit
  for (const goal of activeGoals) {
    if (
      goal.requiredMonthlyDeposit !== null &&
      goal.plannedMonthlyDeposit + 0.01 < goal.requiredMonthlyDeposit
    ) {
      const gap = round2(goal.requiredMonthlyDeposit - goal.plannedMonthlyDeposit);
      opportunities.push({
        id: `opp-goal-${goal.id}`,
        type: "GOAL_INSUFFICIENT",
        title: `Aporte insuficiente na meta "${goal.name}"`,
        description: `Faltam R$ ${gap.toFixed(2)}/mês além do planejado para atingir a meta no prazo definido.`,
        month: months[0]?.month ?? "",
        amount: gap,
        severity: "warning",
      });
    }
  }

  return opportunities;
}
