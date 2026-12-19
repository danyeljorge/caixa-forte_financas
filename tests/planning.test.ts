import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { runFinancialProjection } from "../src/lib/planning-calc.ts";

describe("Módulo de Planejamento — Motor de Projeção e Cenários", () => {
  const baseInput = {
    startMonth: "2026-06",
    monthsCount: 6,
    initialBalance: 1000,
    initialBalanceIsEstimated: false,
    incomes: [
      {
        id: "inc-1",
        title: "Salário",
        amount: 4000,
        expectedDay: 5,
        isRecurring: true,
        referenceMonth: null,
      },
      {
        id: "inc-extra",
        title: "Bônus",
        amount: 1500,
        expectedDay: 20,
        isRecurring: false,
        referenceMonth: "2026-06",
      },
    ],
    bills: [
      {
        id: "b-1",
        title: "Aluguel",
        amount: 1500,
        dueDay: 10,
        category: "Moradia",
        isRecurring: true,
        referenceMonth: null,
        isPaidInStartMonth: false,
      },
    ],
    scheduledExpenses: [],
    debtInstallments: [
      {
        id: "d-1",
        debtId: "debt-1",
        creditor: "Banco X",
        number: 1,
        totalInstallments: 2,
        dueDate: new Date("2026-06-15T12:00:00.000Z"),
        amount: 300,
        isPaid: false,
      },
      {
        id: "d-2",
        debtId: "debt-1",
        creditor: "Banco X",
        number: 2,
        totalInstallments: 2,
        dueDate: new Date("2026-07-15T12:00:00.000Z"),
        amount: 300,
        isPaid: false,
      },
    ],
    investments: [
      {
        id: "inv-1",
        name: "Tesouro Selic",
        currentBalance: 5000,
        monthlyDeposit: 400,
      },
    ],
    goals: [
      {
        id: "g-1",
        name: "Reserva",
        plannedMonthlyDeposit: 400,
        investmentId: "inv-1", // linked to inv-1 -> must NOT duplicate 400
        status: "IN_PROGRESS",
        targetDate: null,
        remainingAmount: 5000,
        requiredMonthlyDeposit: null,
      },
    ],
  };

  it("1. Receita extraordinária não é replicada e não duplica aporte entre meta e investimento", () => {
    const res = runFinancialProjection(baseInput);
    assert.equal(res.months[0].totalIncome, 5500);
    assert.equal(res.months[1].totalIncome, 4000);
    assert.equal(res.months[0].totalPlannedDeposits, 400);
  });

  it("2. Identifica encerramento de parcelamento e liberação de caixa", () => {
    const res = runFinancialProjection(baseInput);
    assert.equal(res.months[1].totalDebtInstallments, 300);
    assert.equal(res.months[2].totalDebtInstallments, 0);
    const endingOpp = res.opportunities.find((o) => o.type === "INSTALLMENT_ENDING");
    assert.ok(endingOpp);
    assert.equal(endingOpp.month, "2026-08");
    assert.equal(endingOpp.amount, 300);
  });

  it("3. Usuário sem receitas e com despesas gera saldo negativo e alerta de déficit", () => {
    const res = runFinancialProjection({
      ...baseInput,
      initialBalance: 0,
      incomes: [],
      investments: [],
      goals: [],
    });
    assert.ok(res.summary.negativeRiskMonthsCount > 0);
    assert.ok(res.opportunities.some((o) => o.type === "DEFICIT_RISK"));
  });

  it("4. Usuário sem despesas acumula saldo positivo", () => {
    const res = runFinancialProjection({
      ...baseInput,
      bills: [],
      debtInstallments: [],
      investments: [],
      goals: [],
    });
    assert.equal(res.summary.negativeRiskMonthsCount, 0);
    assert.ok(res.summary.endBalance > baseInput.initialBalance);
  });

  it("5. Projeção iniciada no meio do mês ignora contas já pagas e receitas passadas", () => {
    const res = runFinancialProjection({
      ...baseInput,
      midMonthOnly: true,
      currentDay: 12,
      bills: [
        {
          ...baseInput.bills[0],
          isPaidInStartMonth: true,
        },
      ],
    });
    // Salário day 5 < 12 is ignored, Bônus day 20 >= 12 is included
    assert.equal(res.months[0].totalIncome, 1500);
    // Aluguel already paid in start month is ignored
    assert.equal(res.months[0].totalBillsAndExpenses, 0);
  });

  it("6. Simulação de nova compra parcelada e perda de renda sem alterar dados reais", () => {
    const base = runFinancialProjection(baseInput);
    const sim = runFinancialProjection({
      ...baseInput,
      scenarioEvents: [
        {
          id: "ev-1",
          type: "INSTALLMENT_PURCHASE",
          title: "Notebook",
          amount: 500,
          startDate: new Date("2026-06-10T12:00:00.000Z"),
          endDate: null,
          installmentsQty: 3,
          frequency: "MONTHLY",
        },
        {
          id: "ev-2",
          type: "TEMPORARY_INCOME_LOSS",
          title: "Redução temporária",
          amount: 1000,
          startDate: new Date("2026-07-01T12:00:00.000Z"),
          endDate: new Date("2026-08-31T12:00:00.000Z"),
          installmentsQty: null,
          frequency: "MONTHLY",
        },
      ],
    });

    assert.equal(sim.months[0].totalBillsAndExpenses, base.months[0].totalBillsAndExpenses + 500);
    assert.equal(sim.months[1].totalIncome, base.months[1].totalIncome - 1000);
    assert.equal(sim.months[3].totalBillsAndExpenses, base.months[3].totalBillsAndExpenses);
    // Base input remains untouched
    assert.equal(base.months[0].totalBillsAndExpenses, 1500);
  });
});
