export interface InvoiceCycleDates {
  referenceMonth: string;
  cycleStartDate: Date;
  closingDate: Date;
  dueDate: Date;
}

export interface CardMetricsInput {
  totalLimit: number;
  committedAmount: number;
  excessCreditBalance: number;
  excessCreditAsLimit: boolean;
  currentInvoiceRemaining: number;
  closedInvoicesRemaining: number;
  futureInvoicesRemaining: number;
}

export interface CardMetrics {
  totalLimit: number;
  committedAmount: number;
  availableLimit: number;
  outstandingBalance: number;
  currentInvoiceRemaining: number;
  closedInvoicesRemaining: number;
  futureInvoicesRemaining: number;
  excessCreditBalance: number;
  utilizationPercent: number;
}

export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function round2(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  return Math.abs(rounded) < 0.005 ? 0 : rounded;
}

/**
 * Divide um valor total em N parcelas exatamente, garantindo que a soma
 * das parcelas seja idêntica ao valor total (sem perda de centavos).
 */
export function splitInstallmentsExact(totalAmount: number, count: number): number[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("Quantidade de parcelas deve ser um inteiro positivo.");
  }
  const totalCents = toCents(totalAmount);
  if (totalCents <= 0) {
    throw new Error("Valor total deve ser positivo.");
  }

  const baseCents = Math.floor(totalCents / count);
  const remainderCents = totalCents - baseCents * count;

  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    const cents = baseCents + (i < remainderCents ? 1 : 0);
    result.push(fromCents(cents));
  }
  return result;
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [yStr, mStr] = yearMonth.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function clampDayForMonth(year: number, month1Based: number, day: number): number {
  const lastDay = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  return Math.min(Math.max(1, day), lastDay);
}

export function buildUTCDate(yearMonth: string, day: number): Date {
  const [yStr, mStr] = yearMonth.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const clamped = clampDayForMonth(y, m, day);
  return new Date(Date.UTC(y, m - 1, clamped, 12, 0, 0, 0));
}

/**
 * Dado o mês de referência (mês do vencimento) e os dias de fechamento/vencimento,
 * calcula as datas exatas de início do ciclo, fechamento e vencimento.
 */
export function getInvoiceDatesForMonth(
  referenceMonth: string,
  closingDay: number,
  dueDay: number
): InvoiceCycleDates {
  const dueDate = buildUTCDate(referenceMonth, dueDay);
  const closingMonth =
    dueDay > closingDay ? referenceMonth : shiftYearMonth(referenceMonth, -1);
  const closingDate = buildUTCDate(closingMonth, closingDay);

  const prevClosingMonth = shiftYearMonth(closingMonth, -1);
  const prevClosingDate = buildUTCDate(prevClosingMonth, closingDay);
  const cycleStartDate = new Date(prevClosingDate.getTime() + 24 * 60 * 60 * 1000);

  return {
    referenceMonth,
    cycleStartDate,
    closingDate,
    dueDate,
  };
}

/**
 * Determina a qual fatura (mês de referência) pertence uma compra realizada em `purchaseDate`.
 * Compras após o dia de fechamento entram no ciclo seguinte.
 */
export function resolveInvoiceCycle(
  purchaseDate: Date,
  closingDay: number,
  dueDay: number
): InvoiceCycleDates {
  const pYear = purchaseDate.getUTCFullYear();
  const pMonth = purchaseDate.getUTCMonth() + 1;
  const pDay = purchaseDate.getUTCDate();
  const pYearMonth = `${pYear}-${String(pMonth).padStart(2, "0")}`;

  const clampedClosingInMonth = clampDayForMonth(pYear, pMonth, closingDay);
  const closingMonth =
    pDay <= clampedClosingInMonth
      ? pYearMonth
      : shiftYearMonth(pYearMonth, 1);

  const referenceMonth =
    dueDay > closingDay ? closingMonth : shiftYearMonth(closingMonth, 1);

  return getInvoiceDatesForMonth(referenceMonth, closingDay, dueDay);
}

/**
 * Calcula os indicadores consolidados de limite e saldo devedor do cartão.
 * Fórmula conceitual:
 * Limite disponível = limite total - limite comprometido + crédito excedente elegível
 */
export function calculateCardMetrics(input: CardMetricsInput): CardMetrics {
  const totalLimitCents = toCents(input.totalLimit);
  const committedCents = Math.max(0, toCents(input.committedAmount));
  const excessCents = Math.max(0, toCents(input.excessCreditBalance));
  const eligibleExcessCents = input.excessCreditAsLimit ? excessCents : 0;

  const availableCents = totalLimitCents - committedCents + eligibleExcessCents;
  const outstandingCents = Math.max(0, committedCents);

  const utilizationPercent =
    totalLimitCents > 0
      ? Math.min(100, Math.max(0, Math.round((committedCents / totalLimitCents) * 1000) / 10))
      : 0;

  return {
    totalLimit: fromCents(totalLimitCents),
    committedAmount: fromCents(committedCents),
    availableLimit: fromCents(availableCents),
    outstandingBalance: fromCents(outstandingCents),
    currentInvoiceRemaining: round2(input.currentInvoiceRemaining),
    closedInvoicesRemaining: round2(input.closedInvoicesRemaining),
    futureInvoicesRemaining: round2(input.futureInvoicesRemaining),
    excessCreditBalance: fromCents(excessCents),
    utilizationPercent,
  };
}

/**
 * Aplica crédito excedente disponível a uma nova compra.
 */
export function applyExcessCreditToAmount(
  purchaseAmount: number,
  excessCreditBalance: number
): {
  creditUsed: number;
  remainingExcessCredit: number;
  netChargeToInvoice: number;
} {
  const purchaseCents = Math.max(0, toCents(purchaseAmount));
  const excessCents = Math.max(0, toCents(excessCreditBalance));

  const creditUsedCents = Math.min(purchaseCents, excessCents);
  const remainingExcessCents = excessCents - creditUsedCents;
  const netChargeCents = purchaseCents - creditUsedCents;

  return {
    creditUsed: fromCents(creditUsedCents),
    remainingExcessCredit: fromCents(remainingExcessCents),
    netChargeToInvoice: fromCents(netChargeCents),
  };
}
