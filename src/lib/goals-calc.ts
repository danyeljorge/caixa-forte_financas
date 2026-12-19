export const GOAL_CATEGORIES = [
  "Reserva de emergência",
  "Aposentadoria",
  "Independência financeira",
  "Compra de imóvel",
  "Compra de veículo",
  "Viagens",
  "Educação",
  "Equipamentos e tecnologia",
  "Casamento",
  "Empreendedorismo",
  "Quitação de dívidas",
  "Objetivo personalizado",
] as const;

export type GoalPriorityType = "ESSENTIAL" | "HIGH" | "MEDIUM" | "LOW";
export type GoalStatusType =
  | "IN_PROGRESS"
  | "PAUSED"
  | "COMPLETED"
  | "CANCELLED"
  | "ARCHIVED";

export type GoalClassification =
  | "COMPLETED"
  | "OVERDUE"
  | "INDEFINITE_TERM"
  | "NO_RECENT_CONTRIBUTION"
  | "INSUFFICIENT_CONTRIBUTION"
  | "AHEAD"
  | "ON_TRACK";

export const GOAL_PRIORITY_WEIGHT: Record<GoalPriorityType, number> = {
  ESSENTIAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export const GOAL_CLASSIFICATION_LABEL: Record<GoalClassification, string> = {
  COMPLETED: "Concluída",
  OVERDUE: "Atrasada",
  INDEFINITE_TERM: "Prazo indefinido",
  NO_RECENT_CONTRIBUTION: "Sem aporte recente",
  INSUFFICIENT_CONTRIBUTION: "Aporte insuficiente",
  AHEAD: "Adiantada",
  ON_TRACK: "No prazo",
};

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function annualToMonthlyRate(annualRatePercent: number): number {
  const base = 1 + annualRatePercent / 100;
  if (base <= 0) return -0.99;
  return Math.pow(base, 1 / 12) - 1;
}

export function monthsBetween(from: Date, to: Date): number {
  const years = to.getUTCFullYear() - from.getUTCFullYear();
  const months = to.getUTCMonth() - from.getUTCMonth();
  const days = to.getUTCDate() - from.getUTCDate();
  const total = years * 12 + months + (days >= 15 ? 1 : days <= -15 ? -1 : 0);
  return Math.max(0, total);
}

export function addMonthsDate(base: Date, months: number): Date {
  const d = new Date(
    Date.UTC(
      base.getUTCFullYear(),
      base.getUTCMonth() + months,
      Math.min(base.getUTCDate(), 28),
      12,
      0,
      0
    )
  );
  return d;
}

export interface GoalTxInput {
  type: "CONTRIBUTION" | "WITHDRAWAL" | "EXTRAORDINARY" | "ADJUSTMENT";
  amount: number;
  date: Date;
  linkedInvestmentId?: string | null;
}

export interface GoalCalculationInput {
  targetAmount: number;
  initialAmount: number;
  startDate: Date;
  targetDate: Date | null;
  plannedMonthlyDeposit: number;
  status: GoalStatusType;
  useInvestmentReturn: boolean;
  annualReturnRatePercent: number;
  allocatedInvestmentAmount: number;
  transactions: GoalTxInput[];
  now?: Date;
}

export interface GoalCalculationResult {
  accumulatedAmount: number;
  manualContributedAmount: number;
  allocatedInvestmentAmount: number;
  remainingAmount: number;
  completionPercent: number;
  monthsRemaining: number | null;
  requiredMonthlyDeposit: number | null;
  estimatedCompletionMonths: number | null;
  estimatedCompletionDate: string | null;
  expectedProgressAmount: number;
  expectedProgressPercent: number;
  plannedVsRealizedDiff: number;
  monthlyReturnRate: number;
  projectedReturnGain: number;
  classification: GoalClassification;
  classificationLabel: string;
}

export function calculateGoalMetrics(
  input: GoalCalculationInput
): GoalCalculationResult {
  const now = input.now ?? new Date();
  const targetAmount = Math.max(0, round2(input.targetAmount));
  const initialAmount = Math.max(0, round2(input.initialAmount));
  const allocatedInvestmentAmount = Math.max(
    0,
    round2(input.allocatedInvestmentAmount)
  );
  const plannedMonthlyDeposit = Math.max(
    0,
    round2(input.plannedMonthlyDeposit)
  );

  let manualNet = 0;
  let lastContributionDate: Date | null = null;

  for (const tx of input.transactions) {
    if (tx.type === "CONTRIBUTION" || tx.type === "EXTRAORDINARY") {
      if (!lastContributionDate || tx.date > lastContributionDate) {
        lastContributionDate = tx.date;
      }
    }
    if (tx.linkedInvestmentId) {
      // Avoid double-counting: investment balance is already tracked via allocatedInvestmentAmount
      continue;
    }
    if (tx.type === "WITHDRAWAL") {
      manualNet -= tx.amount;
    } else {
      manualNet += tx.amount;
    }
  }

  const manualContributedAmount = round2(Math.max(0, initialAmount + manualNet));
  const accumulatedAmount = round2(
    Math.max(0, manualContributedAmount + allocatedInvestmentAmount)
  );
  const remainingAmount = round2(Math.max(0, targetAmount - accumulatedAmount));
  const completionPercent =
    targetAmount > 0
      ? Math.min(100, round2((accumulatedAmount / targetAmount) * 100))
      : 0;

  const monthlyReturnRate = input.useInvestmentReturn
    ? annualToMonthlyRate(input.annualReturnRatePercent)
    : 0;

  const isOverdue =
    input.targetDate !== null &&
    input.targetDate.getTime() < now.getTime() &&
    remainingAmount > 0;

  const monthsRemaining =
    input.targetDate === null
      ? null
      : input.targetDate.getTime() <= now.getTime()
      ? 0
      : Math.max(1, monthsBetween(now, input.targetDate));

  let requiredMonthlyDeposit: number | null = null;
  if (remainingAmount <= 0) {
    requiredMonthlyDeposit = 0;
  } else if (monthsRemaining === null) {
    requiredMonthlyDeposit = null;
  } else if (monthsRemaining === 0) {
    requiredMonthlyDeposit = remainingAmount;
  } else if (!input.useInvestmentReturn || Math.abs(monthlyReturnRate) < 1e-9) {
    requiredMonthlyDeposit = round2(remainingAmount / monthsRemaining);
  } else {
    const r = monthlyReturnRate;
    const n = monthsRemaining;
    const fvInitial = accumulatedAmount * Math.pow(1 + r, n);
    const gap = targetAmount - fvInitial;
    if (gap <= 0) {
      requiredMonthlyDeposit = 0;
    } else {
      const denom = Math.pow(1 + r, n) - 1;
      requiredMonthlyDeposit =
        Math.abs(denom) < 1e-9
          ? round2(gap / n)
          : round2(Math.max(0, (gap * r) / denom));
    }
  }

  let estimatedCompletionMonths: number | null = null;
  let estimatedCompletionDate: string | null = null;
  let projectedReturnGain = 0;

  if (remainingAmount <= 0) {
    estimatedCompletionMonths = 0;
    estimatedCompletionDate = now.toISOString();
  } else if (
    plannedMonthlyDeposit > 0 ||
    (input.useInvestmentReturn && monthlyReturnRate > 0 && accumulatedAmount > 0)
  ) {
    let simBalance = accumulatedAmount;
    let totalDeposited = accumulatedAmount;
    const maxMonths = 600;
    for (let m = 1; m <= maxMonths; m++) {
      simBalance = simBalance * (1 + monthlyReturnRate) + plannedMonthlyDeposit;
      totalDeposited += plannedMonthlyDeposit;
      if (simBalance >= targetAmount) {
        estimatedCompletionMonths = m;
        estimatedCompletionDate = addMonthsDate(now, m).toISOString();
        projectedReturnGain = round2(Math.max(0, simBalance - totalDeposited));
        break;
      }
    }
  }

  const monthsElapsed = Math.max(0, monthsBetween(input.startDate, now));
  const expectedProgressAmount = round2(
    Math.min(targetAmount, initialAmount + plannedMonthlyDeposit * monthsElapsed)
  );
  const expectedProgressPercent =
    targetAmount > 0
      ? Math.min(100, round2((expectedProgressAmount / targetAmount) * 100))
      : 0;
  const plannedVsRealizedDiff = round2(accumulatedAmount - expectedProgressAmount);

  const daysSinceLastTx = lastContributionDate
    ? (now.getTime() - lastContributionDate.getTime()) / (1000 * 60 * 60 * 24)
    : null;

  let classification: GoalClassification = "ON_TRACK";
  if (input.status === "COMPLETED" || remainingAmount <= 0) {
    classification = "COMPLETED";
  } else if (isOverdue) {
    classification = "OVERDUE";
  } else if (
    input.targetDate === null &&
    plannedMonthlyDeposit <= 0 &&
    !(input.useInvestmentReturn && monthlyReturnRate > 0 && accumulatedAmount > 0)
  ) {
    classification = "INDEFINITE_TERM";
  } else if (
    input.status === "IN_PROGRESS" &&
    ((daysSinceLastTx !== null && daysSinceLastTx > 45) ||
      (daysSinceLastTx === null && monthsElapsed >= 1 && manualNet <= 0))
  ) {
    classification = "NO_RECENT_CONTRIBUTION";
  } else if (
    requiredMonthlyDeposit !== null &&
    plannedMonthlyDeposit + 0.01 < requiredMonthlyDeposit
  ) {
    classification = "INSUFFICIENT_CONTRIBUTION";
  } else if (
    plannedVsRealizedDiff > Math.max(1, targetAmount * 0.02) ||
    (estimatedCompletionMonths !== null &&
      monthsRemaining !== null &&
      estimatedCompletionMonths < monthsRemaining)
  ) {
    classification = "AHEAD";
  }

  return {
    accumulatedAmount,
    manualContributedAmount,
    allocatedInvestmentAmount,
    remainingAmount,
    completionPercent,
    monthsRemaining,
    requiredMonthlyDeposit,
    estimatedCompletionMonths,
    estimatedCompletionDate,
    expectedProgressAmount,
    expectedProgressPercent,
    plannedVsRealizedDiff,
    monthlyReturnRate: round2(monthlyReturnRate * 100),
    projectedReturnGain,
    classification,
    classificationLabel: GOAL_CLASSIFICATION_LABEL[classification],
  };
}

export interface BudgetDistributionItem {
  id: string;
  name: string;
  priority: GoalPriorityType;
  plannedMonthlyDeposit: number;
  requiredMonthlyDeposit: number | null;
  remainingAmount: number;
}

export interface BudgetDistributionResult {
  availableCapacity: number;
  minLiquidityReserve: number;
  effectiveCapacity: number;
  totalPlanned: number;
  deficit: number;
  hasConflict: boolean;
  allocations: Array<{
    id: string;
    name: string;
    priority: GoalPriorityType;
    planned: number;
    suggested: number;
    delta: number;
  }>;
}

export function distributeBudgetAcrossGoals(
  goals: BudgetDistributionItem[],
  availableCapacity: number,
  minLiquidityReserve = 0
): BudgetDistributionResult {
  const effectiveCapacity = round2(Math.max(0, availableCapacity - minLiquidityReserve));
  const totalPlanned = round2(
    goals.reduce((acc, g) => acc + Math.max(0, g.plannedMonthlyDeposit), 0)
  );
  const deficit = round2(Math.max(0, totalPlanned - effectiveCapacity));
  const hasConflict = deficit > 0.01;

  const sorted = [...goals].sort((a, b) => {
    const pw = GOAL_PRIORITY_WEIGHT[b.priority] - GOAL_PRIORITY_WEIGHT[a.priority];
    if (pw !== 0) return pw;
    return a.remainingAmount - b.remainingAmount;
  });

  let remainingBudget = effectiveCapacity;
  const allocations = sorted.map((g) => {
    const planned = Math.max(0, round2(g.plannedMonthlyDeposit));
    const suggested = hasConflict
      ? round2(Math.min(planned, remainingBudget))
      : planned;
    remainingBudget = round2(Math.max(0, remainingBudget - suggested));
    return {
      id: g.id,
      name: g.name,
      priority: g.priority,
      planned,
      suggested,
      delta: round2(suggested - planned),
    };
  });

  return {
    availableCapacity: round2(availableCapacity),
    minLiquidityReserve: round2(minLiquidityReserve),
    effectiveCapacity,
    totalPlanned,
    deficit,
    hasConflict,
    allocations,
  };
}
