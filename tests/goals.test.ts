import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateGoalMetrics,
  distributeBudgetAcrossGoals,
} from "../src/lib/goals-calc.ts";

describe("Módulo de Metas — Cálculos Determinísticos", () => {
  const now = new Date("2026-06-01T12:00:00.000Z");

  it("1. Meta sem aporte e sem prazo: retorna prazo indefinido e sem data fictícia", () => {
    const res = calculateGoalMetrics({
      targetAmount: 10000,
      initialAmount: 500,
      startDate: new Date("2026-05-01T12:00:00.000Z"),
      targetDate: null,
      plannedMonthlyDeposit: 0,
      status: "IN_PROGRESS",
      useInvestmentReturn: false,
      annualReturnRatePercent: 0,
      allocatedInvestmentAmount: 0,
      transactions: [],
      now,
    });

    assert.equal(res.accumulatedAmount, 500);
    assert.equal(res.remainingAmount, 9500);
    assert.equal(res.estimatedCompletionMonths, null);
    assert.equal(res.estimatedCompletionDate, null);
    assert.equal(res.requiredMonthlyDeposit, null);
    assert.equal(res.classification, "INDEFINITE_TERM");
  });

  it("2. Meta vencida: classifica como OVERDUE e exige o restante imediato", () => {
    const res = calculateGoalMetrics({
      targetAmount: 5000,
      initialAmount: 2000,
      startDate: new Date("2025-01-01T12:00:00.000Z"),
      targetDate: new Date("2026-05-01T12:00:00.000Z"),
      plannedMonthlyDeposit: 300,
      status: "IN_PROGRESS",
      useInvestmentReturn: false,
      annualReturnRatePercent: 0,
      allocatedInvestmentAmount: 0,
      transactions: [],
      now,
    });

    assert.equal(res.classification, "OVERDUE");
    assert.equal(res.monthsRemaining, 0);
    assert.equal(res.requiredMonthlyDeposit, 3000);
  });

  it("3. Meta concluída: classifica como COMPLETED e restante zero", () => {
    const res = calculateGoalMetrics({
      targetAmount: 10000,
      initialAmount: 10000,
      startDate: new Date("2026-01-01T12:00:00.000Z"),
      targetDate: new Date("2027-01-01T12:00:00.000Z"),
      plannedMonthlyDeposit: 0,
      status: "IN_PROGRESS",
      useInvestmentReturn: false,
      annualReturnRatePercent: 0,
      allocatedInvestmentAmount: 0,
      transactions: [],
      now,
    });

    assert.equal(res.classification, "COMPLETED");
    assert.equal(res.remainingAmount, 0);
    assert.equal(res.completionPercent, 100);
    assert.equal(res.requiredMonthlyDeposit, 0);
  });

  it("4. Meta com retirada: reduz acumulado e aumenta valor restante", () => {
    const res = calculateGoalMetrics({
      targetAmount: 10000,
      initialAmount: 2000,
      startDate: new Date("2026-05-01T12:00:00.000Z"),
      targetDate: new Date("2027-06-01T12:00:00.000Z"),
      plannedMonthlyDeposit: 800,
      status: "IN_PROGRESS",
      useInvestmentReturn: false,
      annualReturnRatePercent: 0,
      allocatedInvestmentAmount: 0,
      transactions: [
        {
          type: "CONTRIBUTION",
          amount: 1000,
          date: new Date("2026-05-15T12:00:00.000Z"),
        },
        {
          type: "WITHDRAWAL",
          amount: 500,
          date: new Date("2026-05-25T12:00:00.000Z"),
        },
      ],
      now,
    });

    assert.equal(res.accumulatedAmount, 2500);
    assert.equal(res.remainingAmount, 7500);
    assert.equal(res.completionPercent, 25);
  });

  it("5. Meta vinculada a investimento: não duplica transações vinculadas e aplica juros compostos", () => {
    const res = calculateGoalMetrics({
      targetAmount: 12000,
      initialAmount: 0,
      startDate: new Date("2026-05-01T12:00:00.000Z"),
      targetDate: new Date("2027-06-01T12:00:00.000Z"),
      plannedMonthlyDeposit: 800,
      status: "IN_PROGRESS",
      useInvestmentReturn: true,
      annualReturnRatePercent: 12,
      allocatedInvestmentAmount: 3000,
      transactions: [
        {
          type: "CONTRIBUTION",
          amount: 3000,
          date: new Date("2026-05-20T12:00:00.000Z"),
          linkedInvestmentId: "inv-1", // must NOT be counted twice
        },
      ],
      now,
    });

    assert.equal(res.accumulatedAmount, 3000);
    assert.equal(res.remainingAmount, 9000);
    assert.ok(res.requiredMonthlyDeposit !== null && res.requiredMonthlyDeposit < 750);
  });

  it("6. Meta de R$ 10.000 em 12 meses com R$ 2.000 acumulados calcula aporte necessário exato", () => {
    const res = calculateGoalMetrics({
      targetAmount: 10000,
      initialAmount: 2000,
      startDate: new Date("2026-06-01T12:00:00.000Z"),
      targetDate: new Date("2027-06-01T12:00:00.000Z"),
      plannedMonthlyDeposit: 500,
      status: "IN_PROGRESS",
      useInvestmentReturn: false,
      annualReturnRatePercent: 0,
      allocatedInvestmentAmount: 0,
      transactions: [],
      now,
    });

    assert.equal(res.monthsRemaining, 12);
    assert.equal(res.requiredMonthlyDeposit, 666.67);
    assert.equal(res.classification, "INSUFFICIENT_CONTRIBUTION");
  });

  it("7. Distribuição de orçamento: detecta conflito quando aportes superam capacidade", () => {
    const dist = distributeBudgetAcrossGoals(
      [
        {
          id: "g1",
          name: "Reserva de emergência",
          priority: "ESSENTIAL",
          plannedMonthlyDeposit: 300,
          requiredMonthlyDeposit: 300,
          remainingAmount: 5000,
        },
        {
          id: "g2",
          name: "Aposentadoria",
          priority: "HIGH",
          plannedMonthlyDeposit: 200,
          requiredMonthlyDeposit: 200,
          remainingAmount: 50000,
        },
        {
          id: "g3",
          name: "Viagem",
          priority: "LOW",
          plannedMonthlyDeposit: 250,
          requiredMonthlyDeposit: 250,
          remainingAmount: 3000,
        },
      ],
      600,
      0
    );

    assert.equal(dist.totalPlanned, 750);
    assert.equal(dist.deficit, 150);
    assert.equal(dist.hasConflict, true);
    const travel = dist.allocations.find((a) => a.id === "g3");
    assert.equal(travel?.suggested, 100);
  });
});
