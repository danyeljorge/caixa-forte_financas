import {
  CreditCard,
  CreditCardInvoice,
  CreditCardInvoiceStatus,
  CreditCardTransactionType,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { invalidateEnsuredMonth } from "@/lib/finance";
import {
  applyExcessCreditToAmount,
  calculateCardMetrics,
  CardMetrics,
  getInvoiceDatesForMonth,
  resolveInvoiceCycle,
  round2,
  shiftYearMonth,
  splitInstallmentsExact,
  toCents,
  fromCents,
} from "@/lib/credit-card-calc";
import { formatReferenceMonth, getCurrentReferenceMonth } from "@/lib/utils";
import { getBankPreset } from "@/lib/card-brands";

export class CreditCardError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "CARD_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function ensureInvoiceForMonth(
  tx: DbClient,
  card: Pick<CreditCard, "id" | "userId" | "closingDay" | "dueDay">,
  referenceMonth: string
): Promise<CreditCardInvoice> {
  const existing = await tx.creditCardInvoice.findUnique({
    where: {
      cardId_referenceMonth: {
        cardId: card.id,
        referenceMonth,
      },
    },
  });
  if (existing) return existing;

  const dates = getInvoiceDatesForMonth(referenceMonth, card.closingDay, card.dueDay);
  const now = new Date();
  let initialStatus: CreditCardInvoiceStatus = "OPEN";
  if (now > dates.dueDate) initialStatus = "OVERDUE";
  else if (now > dates.closingDate) initialStatus = "CLOSED";

  return tx.creditCardInvoice.create({
    data: {
      cardId: card.id,
      userId: card.userId,
      referenceMonth,
      cycleStartDate: dates.cycleStartDate,
      closingDate: dates.closingDate,
      dueDate: dates.dueDate,
      status: initialStatus,
    },
  });
}

export async function synchronizeInvoicePayable(
  tx: DbClient,
  invoice: CreditCardInvoice,
  card: Pick<CreditCard, "id" | "userId" | "name">
): Promise<CreditCardInvoice> {
  const totalNetCharges = round2(
    Number(invoice.paymentsTotal) + Number(invoice.remainingBalance)
  );
  const dueDay = invoice.dueDate.getUTCDate();
  const title = `Fatura ${card.name} — ${formatReferenceMonth(invoice.referenceMonth)}`;
  const isPaid = invoice.status === "PAID";
  const paidAmount =
    Number(invoice.paymentsTotal) > 0 ? round2(Number(invoice.paymentsTotal)) : null;

  if (invoice.linkedBillId) {
    await tx.monthlyBill.update({
      where: { id: invoice.linkedBillId },
      data: {
        title,
        amount: Math.max(0, totalNetCharges),
        dueDay,
        category: "Cartão de Crédito",
        isRecurring: false,
        referenceMonth: invoice.referenceMonth,
        creditCardId: card.id,
        isCardInvoiceBill: true,
      },
    });

    await tx.billPayment.upsert({
      where: {
        billId_referenceMonth: {
          billId: invoice.linkedBillId,
          referenceMonth: invoice.referenceMonth,
        },
      },
      update: {
        isPaid,
        paidAt: isPaid ? new Date() : null,
        paidAmount,
      },
      create: {
        billId: invoice.linkedBillId,
        referenceMonth: invoice.referenceMonth,
        isPaid,
        paidAt: isPaid ? new Date() : null,
        paidAmount,
      },
    });

    return invoice;
  }

  // Só cria conta a pagar vinculada se houver algum lançamento ou saldo na fatura
  if (totalNetCharges <= 0 && Number(invoice.remainingBalance) <= 0) {
    return invoice;
  }

  const bill = await tx.monthlyBill.create({
    data: {
      userId: card.userId,
      title,
      amount: totalNetCharges,
      dueDay,
      category: "Cartão de Crédito",
      isRecurring: false,
      referenceMonth: invoice.referenceMonth,
      paymentMethod: "PIX",
      creditCardId: card.id,
      isCardInvoiceBill: true,
    },
  });

  await tx.billPayment.create({
    data: {
      billId: bill.id,
      referenceMonth: invoice.referenceMonth,
      isPaid,
      paidAt: isPaid ? new Date() : null,
      paidAmount,
    },
  });

  return tx.creditCardInvoice.update({
    where: { id: invoice.id },
    data: { linkedBillId: bill.id },
  });
}

export async function recalculateInvoiceTotalsAndStatus(
  tx: DbClient,
  invoiceId: string
): Promise<CreditCardInvoice> {
  const invoice = await tx.creditCardInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      card: true,
      transactions: {
        where: { isReversed: false },
      },
      installments: {
        include: {
          transaction: {
            select: { isReversed: true },
          },
        },
      },
      paymentAllocations: {
        include: {
          paymentTransaction: {
            select: { isReversed: true },
          },
        },
      },
    },
  });

  if (!invoice) {
    throw new CreditCardError("Fatura não encontrada.", 404, "INVOICE_NOT_FOUND");
  }

  let purchasesCents = 0;
  let feesCents = 0;
  let refundsCents = 0;
  let creditsAppliedCents = 0;

  for (const t of invoice.transactions) {
    const amtCents = toCents(Number(t.amount));
    if (
      (t.type === "PURCHASE" && !t.isInstallment) ||
      t.type === "INITIAL_BALANCE"
    ) {
      purchasesCents += amtCents;
    } else if (
      t.type === "INTEREST" ||
      t.type === "FINE" ||
      t.type === "FEE" ||
      t.type === "IOF" ||
      t.type === "ANNUAL_FEE" ||
      (t.type === "ADJUSTMENT" && t.direction === "DEBIT")
    ) {
      feesCents += amtCents;
    } else if (
      t.type === "REFUND" ||
      t.type === "PARTIAL_REFUND" ||
      t.type === "CANCELLATION" ||
      (t.type === "ADJUSTMENT" && t.direction === "CREDIT")
    ) {
      refundsCents += amtCents;
    } else if (t.type === "EXCESS_CREDIT_APPLIED") {
      creditsAppliedCents += amtCents;
    }
  }

  let installmentsCents = 0;
  for (const inst of invoice.installments) {
    if (!inst.transaction.isReversed) {
      installmentsCents += toCents(Number(inst.amount));
    }
  }

  let paymentsCents = 0;
  for (const alloc of invoice.paymentAllocations) {
    if (!alloc.paymentTransaction.isReversed) {
      paymentsCents += toCents(Number(alloc.allocatedAmount));
    }
  }

  const grossChargesCents = purchasesCents + installmentsCents + feesCents;
  const netChargesCents = Math.max(
    0,
    grossChargesCents - refundsCents - creditsAppliedCents
  );
  const remainingCents = Math.max(0, netChargesCents - paymentsCents);

  const now = new Date();
  let nextStatus: CreditCardInvoiceStatus = invoice.status;
  if (invoice.status !== "CANCELLED") {
    if (remainingCents === 0 && (grossChargesCents > 0 || paymentsCents > 0 || creditsAppliedCents > 0)) {
      nextStatus = "PAID";
    } else if (paymentsCents > 0 && remainingCents > 0) {
      nextStatus = "PARTIALLY_PAID";
    } else if (now > invoice.dueDate && remainingCents > 0) {
      nextStatus = "OVERDUE";
    } else if (now > invoice.closingDate) {
      nextStatus = "CLOSED";
    } else {
      nextStatus = "OPEN";
    }
  }

  const updated = await tx.creditCardInvoice.update({
    where: { id: invoice.id },
    data: {
      purchasesTotal: fromCents(purchasesCents),
      installmentsTotal: fromCents(installmentsCents),
      feesTotal: fromCents(feesCents),
      refundsTotal: fromCents(refundsCents),
      creditsAppliedTotal: fromCents(creditsAppliedCents),
      paymentsTotal: fromCents(paymentsCents),
      remainingBalance: fromCents(remainingCents),
      status: nextStatus,
    },
  });

  return synchronizeInvoicePayable(tx, updated, invoice.card);
}

export async function getCardMetrics(
  db: DbClient,
  card: CreditCard
): Promise<CardMetrics> {
  const invoices = await db.creditCardInvoice.findMany({
    where: {
      cardId: card.id,
      status: { not: "CANCELLED" },
    },
    orderBy: { referenceMonth: "asc" },
  });

  const currentRef = getCurrentReferenceMonth();
  const currentCycleRef = resolveInvoiceCycle(
    new Date(),
    card.closingDay,
    card.dueDay
  ).referenceMonth;

  let committedCents = 0;
  let currentInvoiceCents = 0;
  let closedInvoicesCents = 0;
  let futureInvoicesCents = 0;

  for (const inv of invoices) {
    const remCents = toCents(Number(inv.remainingBalance));
    if (remCents <= 0) continue;
    committedCents += remCents;

    if (inv.status === "CLOSED" || inv.status === "OVERDUE") {
      closedInvoicesCents += remCents;
    } else if (inv.referenceMonth === currentCycleRef || inv.referenceMonth === currentRef) {
      currentInvoiceCents += remCents;
    } else if (inv.referenceMonth > currentCycleRef) {
      futureInvoicesCents += remCents;
    } else {
      closedInvoicesCents += remCents;
    }
  }

  return calculateCardMetrics({
    totalLimit: Number(card.totalLimit),
    committedAmount: fromCents(committedCents),
    excessCreditBalance: Number(card.excessCreditBalance),
    excessCreditAsLimit: card.excessCreditAsLimit,
    currentInvoiceRemaining: fromCents(currentInvoiceCents),
    closedInvoicesRemaining: fromCents(closedInvoicesCents),
    futureInvoicesRemaining: fromCents(futureInvoicesCents),
  });
}

export interface CreateCreditCardInput {
  userId: string;
  name: string;
  bankCode: string;
  institution?: string;
  brand?: string | null;
  totalLimit: number;
  initialUsedLimit?: number;
  initialOpenInvoiceAmount?: number;
  initialExcessCredit?: number;
  closingDay: number;
  dueDay: number;
  color?: string;
  excessCreditAsLimit?: boolean;
  isActive?: boolean;
  notes?: string | null;
  linkExistingBillId?: string | null;
}

export async function createCreditCard(input: CreateCreditCardInput) {
  const preset = getBankPreset(input.bankCode);
  const institution = input.institution?.trim() || preset.name;
  const color = input.color?.trim() || preset.primaryColor;
  const initialOpenAmount = round2(input.initialOpenInvoiceAmount ?? 0);
  const initialUsedLimit = round2(input.initialUsedLimit ?? initialOpenAmount);
  const initialExcessCredit = round2(input.initialExcessCredit ?? 0);

  const result = await prisma.$transaction(async (tx) => {
    const card = await tx.creditCard.create({
      data: {
        userId: input.userId,
        name: input.name.trim(),
        bankCode: preset.code,
        institution,
        brand: input.brand?.trim() || null,
        totalLimit: input.totalLimit,
        initialUsedLimit,
        closingDay: input.closingDay,
        dueDay: input.dueDay,
        color,
        excessCreditAsLimit: input.excessCreditAsLimit ?? true,
        excessCreditBalance: initialExcessCredit,
        isActive: input.isActive ?? true,
        notes: input.notes?.trim() || null,
      },
    });

    const currentCycle = resolveInvoiceCycle(
      new Date(),
      card.closingDay,
      card.dueDay
    );

    const initialAmountForInvoice =
      initialOpenAmount > 0 ? initialOpenAmount : initialUsedLimit;

    if (initialAmountForInvoice > 0 || input.linkExistingBillId) {
      let invoice = await ensureInvoiceForMonth(
        tx,
        card,
        currentCycle.referenceMonth
      );

      if (input.linkExistingBillId) {
        const existingBill = await tx.monthlyBill.findFirst({
          where: { id: input.linkExistingBillId, userId: input.userId },
        });
        if (existingBill) {
          invoice = await tx.creditCardInvoice.update({
            where: { id: invoice.id },
            data: { linkedBillId: existingBill.id },
          });
          const billAmount =
            initialAmountForInvoice > 0
              ? initialAmountForInvoice
              : Number(existingBill.amount);
          await tx.creditCardTransaction.create({
            data: {
              cardId: card.id,
              userId: input.userId,
              invoiceId: invoice.id,
              type: "INITIAL_BALANCE",
              direction: "DEBIT",
              description: `Saldo inicial vinculado (${existingBill.title})`,
              category: "Cartão de Crédito",
              amount: billAmount,
              occurredAt: new Date(),
            },
          });
          await recalculateInvoiceTotalsAndStatus(tx, invoice.id);
        }
      } else if (initialAmountForInvoice > 0) {
        await tx.creditCardTransaction.create({
          data: {
            cardId: card.id,
            userId: input.userId,
            invoiceId: invoice.id,
            type: "INITIAL_BALANCE",
            direction: "DEBIT",
            description: "Saldo inicial em aberto",
            category: "Cartão de Crédito",
            amount: initialAmountForInvoice,
            occurredAt: new Date(),
          },
        });
        await recalculateInvoiceTotalsAndStatus(tx, invoice.id);
      }

      // Se o limite utilizado inicial informado for maior que a fatura atual em aberto,
      // registra o restante na próxima fatura como saldo comprometido inicial.
      const diff = round2(initialUsedLimit - initialAmountForInvoice);
      if (diff > 0) {
        const nextMonth = shiftYearMonth(currentCycle.referenceMonth, 1);
        const nextInv = await ensureInvoiceForMonth(tx, card, nextMonth);
        await tx.creditCardTransaction.create({
          data: {
            cardId: card.id,
            userId: input.userId,
            invoiceId: nextInv.id,
            type: "INITIAL_BALANCE",
            direction: "DEBIT",
            description: "Saldo inicial parcelado / faturas futuras",
            category: "Cartão de Crédito",
            amount: diff,
            occurredAt: new Date(),
          },
        });
        await recalculateInvoiceTotalsAndStatus(tx, nextInv.id);
      }
    }

    const metrics = await getCardMetrics(tx, card);
    return { card, metrics };
  });

  invalidateEnsuredMonth(input.userId);
  return result;
}

export interface RegisterPurchaseInput {
  userId: string;
  cardId: string;
  description: string;
  amount: number;
  category: string;
  occurredAt: Date;
  installmentsCount?: number;
  overrideReferenceMonth?: string | null;
  allowOverLimit?: boolean;
  notes?: string | null;
  idempotencyKey?: string | null;
  sourceBillId?: string | null;
}

export async function registerCardPurchase(input: RegisterPurchaseInput) {
  const installmentsCount = input.installmentsCount ?? 1;
  if (installmentsCount < 1 || installmentsCount > 60) {
    throw new CreditCardError("Quantidade de parcelas deve ser entre 1 e 60.");
  }
  if (input.amount <= 0) {
    throw new CreditCardError("Valor da compra deve ser positivo.");
  }

  const result = await prisma.$transaction(async (tx) => {
    if (input.idempotencyKey) {
      const existingTx = await tx.creditCardTransaction.findUnique({
        where: {
          userId_idempotencyKey: {
            userId: input.userId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (existingTx) {
        const card = await tx.creditCard.findUniqueOrThrow({
          where: { id: existingTx.cardId },
        });
        const metrics = await getCardMetrics(tx, card);
        return { transaction: existingTx, card, metrics, deduplicated: true };
      }
    }

    const card = await tx.creditCard.findFirst({
      where: { id: input.cardId, userId: input.userId },
    });
    if (!card) {
      throw new CreditCardError("Cartão não encontrado.", 404, "CARD_NOT_FOUND");
    }
    if (!card.isActive || card.isArchived) {
      throw new CreditCardError("Cartão inativo ou arquivado.", 400, "CARD_INACTIVE");
    }

    const metricsBefore = await getCardMetrics(tx, card);
    if (
      toCents(input.amount) > toCents(metricsBefore.availableLimit) &&
      !input.allowOverLimit
    ) {
      throw new CreditCardError(
        `Compra excede o limite disponível (${metricsBefore.availableLimit.toFixed(2)}).`,
        400,
        "OVER_LIMIT"
      );
    }

    const baseCycle = input.overrideReferenceMonth
      ? getInvoiceDatesForMonth(
          input.overrideReferenceMonth,
          card.closingDay,
          card.dueDay
        )
      : resolveInvoiceCycle(input.occurredAt, card.closingDay, card.dueDay);

    const firstInvoice = await ensureInvoiceForMonth(
      tx,
      card,
      baseCycle.referenceMonth
    );

    const isInstallment = installmentsCount > 1;
    const transaction = await tx.creditCardTransaction.create({
      data: {
        cardId: card.id,
        userId: input.userId,
        invoiceId: isInstallment ? null : firstInvoice.id,
        type: "PURCHASE",
        direction: "DEBIT",
        description: input.description.trim(),
        category: input.category,
        amount: round2(input.amount),
        occurredAt: input.occurredAt,
        isInstallment,
        installmentsCount,
        notes: input.notes?.trim() || null,
        idempotencyKey: input.idempotencyKey || null,
        sourceBillId: input.sourceBillId || null,
      },
    });

    const affectedInvoiceIds = new Set<string>();

    if (!isInstallment) {
      affectedInvoiceIds.add(firstInvoice.id);

      // Aplica crédito excedente disponível automaticamente à compra à vista
      const currentExcess = Number(card.excessCreditBalance);
      if (currentExcess > 0) {
        const applied = applyExcessCreditToAmount(input.amount, currentExcess);
        if (applied.creditUsed > 0) {
          await tx.creditCardTransaction.create({
            data: {
              cardId: card.id,
              userId: input.userId,
              invoiceId: firstInvoice.id,
              type: "EXCESS_CREDIT_APPLIED",
              direction: "CREDIT",
              description: `Crédito excedente aplicado em: ${input.description.trim()}`,
              category: "Crédito Excedente",
              amount: applied.creditUsed,
              occurredAt: input.occurredAt,
              parentTransactionId: transaction.id,
            },
          });
          await tx.creditCard.update({
            where: { id: card.id },
            data: { excessCreditBalance: applied.remainingExcessCredit },
          });
        }
      }
    } else {
      const parts = splitInstallmentsExact(input.amount, installmentsCount);
      for (let i = 0; i < parts.length; i++) {
        const refMonth = shiftYearMonth(baseCycle.referenceMonth, i);
        const inv = await ensureInvoiceForMonth(tx, card, refMonth);
        affectedInvoiceIds.add(inv.id);

        await tx.creditCardInstallment.create({
          data: {
            transactionId: transaction.id,
            cardId: card.id,
            userId: input.userId,
            invoiceId: inv.id,
            installmentNumber: i + 1,
            totalInstallments: installmentsCount,
            referenceMonth: refMonth,
            amount: parts[i],
          },
        });
      }

      // Para compra parcelada, aplica crédito excedente apenas na 1ª parcela (nunca antecipa parcelas futuras)
      const currentExcess = Number(card.excessCreditBalance);
      if (currentExcess > 0) {
        const applied = applyExcessCreditToAmount(parts[0], currentExcess);
        if (applied.creditUsed > 0) {
          await tx.creditCardTransaction.create({
            data: {
              cardId: card.id,
              userId: input.userId,
              invoiceId: firstInvoice.id,
              type: "EXCESS_CREDIT_APPLIED",
              direction: "CREDIT",
              description: `Crédito excedente aplicado (1/${installmentsCount}): ${input.description.trim()}`,
              category: "Crédito Excedente",
              amount: applied.creditUsed,
              occurredAt: input.occurredAt,
              parentTransactionId: transaction.id,
            },
          });
          await tx.creditCard.update({
            where: { id: card.id },
            data: { excessCreditBalance: applied.remainingExcessCredit },
          });
        }
      }
    }

    for (const invId of affectedInvoiceIds) {
      await recalculateInvoiceTotalsAndStatus(tx, invId);
    }

    const updatedCard = await tx.creditCard.findUniqueOrThrow({
      where: { id: card.id },
    });
    const metrics = await getCardMetrics(tx, updatedCard);

    return {
      transaction,
      card: updatedCard,
      metrics,
      deduplicated: false,
    };
  });

  invalidateEnsuredMonth(input.userId);
  return result;
}

export type CardPaymentType = "TOTAL" | "PARTIAL" | "ADVANCE" | "CUSTOM";

export interface RegisterPaymentInput {
  userId: string;
  cardId: string;
  invoiceId?: string | null;
  amount: number;
  paidAt: Date;
  paymentType: CardPaymentType;
  notes?: string | null;
  idempotencyKey?: string | null;
}

export async function registerCardPayment(input: RegisterPaymentInput) {
  if (input.amount <= 0) {
    throw new CreditCardError("Valor do pagamento deve ser positivo.");
  }

  const result = await prisma.$transaction(async (tx) => {
    if (input.idempotencyKey) {
      const existingTx = await tx.creditCardTransaction.findUnique({
        where: {
          userId_idempotencyKey: {
            userId: input.userId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (existingTx) {
        const card = await tx.creditCard.findUniqueOrThrow({
          where: { id: existingTx.cardId },
        });
        const metrics = await getCardMetrics(tx, card);
        return { transaction: existingTx, card, metrics, deduplicated: true };
      }
    }

    const card = await tx.creditCard.findFirst({
      where: { id: input.cardId, userId: input.userId },
    });
    if (!card) {
      throw new CreditCardError("Cartão não encontrado.", 404, "CARD_NOT_FOUND");
    }

    const unpaidInvoices = await tx.creditCardInvoice.findMany({
      where: {
        cardId: card.id,
        status: { in: ["OVERDUE", "CLOSED", "PARTIALLY_PAID", "OPEN"] },
      },
      orderBy: { referenceMonth: "asc" },
    });

    // Ordena priorizando vencida -> fechada -> parcialmente paga -> aberta
    const statusPriority: Record<string, number> = {
      OVERDUE: 0,
      CLOSED: 1,
      PARTIALLY_PAID: 2,
      OPEN: 3,
    };

    const sortedInvoices = [...unpaidInvoices].sort((a, b) => {
      if (input.invoiceId) {
        if (a.id === input.invoiceId) return -1;
        if (b.id === input.invoiceId) return 1;
      }
      const pDiff = (statusPriority[a.status] ?? 9) - (statusPriority[b.status] ?? 9);
      if (pDiff !== 0) return pDiff;
      return a.referenceMonth.localeCompare(b.referenceMonth);
    });

    // Quando uma fatura é informada explicitamente, o pagamento não deve
    // consumir silenciosamente faturas de outros meses. O excedente fica como
    // crédito excedente do cartão.
    const invoicesToAllocate = input.invoiceId
      ? sortedInvoices.filter((invoice) => invoice.id === input.invoiceId)
      : sortedInvoices;

    const primaryInvoice = invoicesToAllocate[0] ?? null;

    if (input.invoiceId && !primaryInvoice) {
      throw new CreditCardError("Fatura não encontrada para este cartão.", 404, "INVOICE_NOT_FOUND");
    }

    const paymentTypeLabel: Record<CardPaymentType, string> = {
      TOTAL: "Pagamento total da fatura",
      PARTIAL: "Pagamento parcial da fatura",
      ADVANCE: "Pagamento antecipado",
      CUSTOM: "Pagamento de fatura",
    };

    const paymentTx = await tx.creditCardTransaction.create({
      data: {
        cardId: card.id,
        userId: input.userId,
        invoiceId: primaryInvoice?.id ?? null,
        type: "PAYMENT",
        direction: "CREDIT",
        description: primaryInvoice
          ? `${paymentTypeLabel[input.paymentType]} (${formatReferenceMonth(primaryInvoice.referenceMonth)})`
          : paymentTypeLabel[input.paymentType],
        category: "Pagamento de Fatura",
        amount: round2(input.amount),
        occurredAt: input.paidAt,
        notes: input.notes?.trim() || null,
        idempotencyKey: input.idempotencyKey || null,
      },
    });

    let remainingCents = toCents(input.amount);
    const affectedInvoiceIds: string[] = [];

    for (const inv of invoicesToAllocate) {
      if (remainingCents <= 0) break;
      const invRemCents = toCents(Number(inv.remainingBalance));
      if (invRemCents <= 0) continue;

      // Se o usuário escolheu uma fatura específica, só aloca nessa fatura e o excedente vira crédito
      // (a menos que existam outras faturas vencidas/fechadas? Não: se for pagamento superior ao saldo devedor total ou da fatura selecionada sem outras faturas abertas/fechadas, excedente vai para excessCreditBalance)
      const allocCents = Math.min(remainingCents, invRemCents);
      if (allocCents > 0) {
        await tx.creditCardPaymentAllocation.create({
          data: {
            paymentTransactionId: paymentTx.id,
            invoiceId: inv.id,
            userId: input.userId,
            allocatedAmount: fromCents(allocCents),
            excessCreditAmount: 0,
          },
        });
        remainingCents -= allocCents;
        affectedInvoiceIds.push(inv.id);
      }
    }

    if (remainingCents > 0) {
      const excessAmount = fromCents(remainingCents);
      await tx.creditCardPaymentAllocation.create({
        data: {
          paymentTransactionId: paymentTx.id,
          invoiceId: primaryInvoice?.id ?? null,
          userId: input.userId,
          allocatedAmount: 0,
          excessCreditAmount: excessAmount,
        },
      });
      await tx.creditCard.update({
        where: { id: card.id },
        data: {
          excessCreditBalance: round2(
            Number(card.excessCreditBalance) + excessAmount
          ),
        },
      });
    }

    for (const invId of affectedInvoiceIds) {
      await recalculateInvoiceTotalsAndStatus(tx, invId);
    }

    const updatedCard = await tx.creditCard.findUniqueOrThrow({
      where: { id: card.id },
    });
    const metrics = await getCardMetrics(tx, updatedCard);

    return {
      transaction: paymentTx,
      card: updatedCard,
      metrics,
      deduplicated: false,
    };
  });

  invalidateEnsuredMonth(input.userId);
  return result;
}

export async function reverseCardPayment(
  userId: string,
  paymentTransactionId: string,
  reason?: string,
  expectedCardId?: string
) {
  const result = await prisma.$transaction(async (tx) => {
    const paymentTx = await tx.creditCardTransaction.findFirst({
      where: {
        id: paymentTransactionId,
        userId,
        type: "PAYMENT",
        ...(expectedCardId ? { cardId: expectedCardId } : {}),
      },
      include: {
        allocations: true,
        card: true,
      },
    });

    if (!paymentTx) {
      throw new CreditCardError("Pagamento não encontrado.", 404, "PAYMENT_NOT_FOUND");
    }
    if (paymentTx.isReversed) {
      throw new CreditCardError("Este pagamento já foi revertido.", 400, "ALREADY_REVERSED");
    }

    await tx.creditCardTransaction.update({
      where: { id: paymentTx.id },
      data: { isReversed: true },
    });

    await tx.creditCardTransaction.create({
      data: {
        cardId: paymentTx.cardId,
        userId,
        invoiceId: paymentTx.invoiceId,
        type: "PAYMENT_REVERSAL",
        direction: "DEBIT",
        description: `Estorno/Reversão de pagamento: ${paymentTx.description}`,
        category: "Ajuste",
        amount: paymentTx.amount,
        occurredAt: new Date(),
        notes: reason?.trim() || null,
        parentTransactionId: paymentTx.id,
      },
    });

    let excessToRevertCents = 0;
    const affectedInvoiceIds = new Set<string>();
    for (const alloc of paymentTx.allocations) {
      if (alloc.invoiceId) affectedInvoiceIds.add(alloc.invoiceId);
      excessToRevertCents += toCents(Number(alloc.excessCreditAmount));
    }

    if (excessToRevertCents > 0) {
      const currentExcessCents = toCents(Number(paymentTx.card.excessCreditBalance));
      const nextExcessCents = Math.max(0, currentExcessCents - excessToRevertCents);
      await tx.creditCard.update({
        where: { id: paymentTx.cardId },
        data: { excessCreditBalance: fromCents(nextExcessCents) },
      });
    }

    for (const invId of affectedInvoiceIds) {
      await recalculateInvoiceTotalsAndStatus(tx, invId);
    }

    const updatedCard = await tx.creditCard.findUniqueOrThrow({
      where: { id: paymentTx.cardId },
    });
    const metrics = await getCardMetrics(tx, updatedCard);
    return { card: updatedCard, metrics };
  });

  invalidateEnsuredMonth(userId);
  return result;
}

/** Reverte uma compra criada ao marcar uma conta comum como paga com cartão. */
export async function reverseCardPurchase(userId: string, purchaseTransactionId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const purchase = await tx.creditCardTransaction.findFirst({
      where: { id: purchaseTransactionId, userId, type: "PURCHASE" },
      include: {
        card: true,
        installments: { select: { invoiceId: true } },
        invoice: { select: { id: true } },
        allocations: { select: { invoiceId: true } },
      },
    });

    if (!purchase) {
      throw new CreditCardError("Compra do cartão não encontrada.", 404, "PURCHASE_NOT_FOUND");
    }
    if (purchase.isReversed) {
      return { card: purchase.card, alreadyReversed: true };
    }

    await tx.creditCardTransaction.update({
      where: { id: purchase.id },
      data: { isReversed: true, idempotencyKey: null },
    });

    const creditApplications = await tx.creditCardTransaction.findMany({
      where: {
        parentTransactionId: purchase.id,
        type: "EXCESS_CREDIT_APPLIED",
        isReversed: false,
      },
      select: { id: true, amount: true, invoiceId: true },
    });
    if (creditApplications.length > 0) {
      await tx.creditCardTransaction.updateMany({
        where: { id: { in: creditApplications.map((item) => item.id) } },
        data: { isReversed: true },
      });
      const restored = creditApplications.reduce((sum, item) => sum + Number(item.amount), 0);
      await tx.creditCard.update({
        where: { id: purchase.cardId },
        data: { excessCreditBalance: round2(Number(purchase.card.excessCreditBalance) + restored) },
      });
    }

    const invoiceIds = new Set<string>();
    if (purchase.invoice?.id) invoiceIds.add(purchase.invoice.id);
    for (const installment of purchase.installments) invoiceIds.add(installment.invoiceId);
    for (const application of creditApplications) {
      if (application.invoiceId) invoiceIds.add(application.invoiceId);
    }
    for (const invoiceId of invoiceIds) {
      await recalculateInvoiceTotalsAndStatus(tx, invoiceId);
    }

    const card = await tx.creditCard.findUniqueOrThrow({ where: { id: purchase.cardId } });
    return { card, alreadyReversed: false };
  });

  invalidateEnsuredMonth(userId);
  return result;
}

export interface RegisterAdjustmentInput {
  userId: string;
  cardId: string;
  type: CreditCardTransactionType;
  description: string;
  amount: number;
  occurredAt: Date;
  invoiceId?: string | null;
  parentTransactionId?: string | null;
  notes?: string | null;
}

export async function registerCardAdjustment(input: RegisterAdjustmentInput) {
  if (input.amount <= 0) {
    throw new CreditCardError("Valor do ajuste deve ser positivo.");
  }

  const creditTypes: CreditCardTransactionType[] = [
    "REFUND",
    "PARTIAL_REFUND",
    "CANCELLATION",
  ];
  const debitTypes: CreditCardTransactionType[] = [
    "INTEREST",
    "FINE",
    "FEE",
    "IOF",
    "ANNUAL_FEE",
    "ADJUSTMENT",
  ];

  const isCredit = creditTypes.includes(input.type);
  const direction = isCredit ? "CREDIT" : "DEBIT";

  if (!isCredit && !debitTypes.includes(input.type)) {
    throw new CreditCardError("Tipo de ajuste inválido.");
  }

  const result = await prisma.$transaction(async (tx) => {
    const card = await tx.creditCard.findFirst({
      where: { id: input.cardId, userId: input.userId },
    });
    if (!card) {
      throw new CreditCardError("Cartão não encontrado.", 404, "CARD_NOT_FOUND");
    }

    let targetInvoice: CreditCardInvoice;
    if (input.invoiceId) {
      const found = await tx.creditCardInvoice.findFirst({
        where: { id: input.invoiceId, cardId: card.id, userId: input.userId },
      });
      if (!found) {
        throw new CreditCardError("Fatura não encontrada.", 404, "INVOICE_NOT_FOUND");
      }
      targetInvoice = found;
    } else {
      const cycle = resolveInvoiceCycle(input.occurredAt, card.closingDay, card.dueDay);
      targetInvoice = await ensureInvoiceForMonth(tx, card, cycle.referenceMonth);
    }

    const txRecord = await tx.creditCardTransaction.create({
      data: {
        cardId: card.id,
        userId: input.userId,
        invoiceId: targetInvoice.id,
        type: input.type,
        direction,
        description: input.description.trim(),
        category: isCredit ? "Estorno" : "Encargos e Tarifas",
        amount: round2(input.amount),
        occurredAt: input.occurredAt,
        parentTransactionId: input.parentTransactionId || null,
        notes: input.notes?.trim() || null,
      },
    });

    await recalculateInvoiceTotalsAndStatus(tx, targetInvoice.id);

    const updatedCard = await tx.creditCard.findUniqueOrThrow({
      where: { id: card.id },
    });
    const metrics = await getCardMetrics(tx, updatedCard);
    return { transaction: txRecord, card: updatedCard, metrics };
  });

  invalidateEnsuredMonth(input.userId);
  return result;
}

export async function getCreditCardsOverview(userId: string) {
  const cards = await prisma.creditCard.findMany({
    where: { userId, isArchived: false },
    include: {
      invoices: {
        where: { status: { not: "CANCELLED" } },
        orderBy: { referenceMonth: "asc" },
      },
    },
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
  });

  const enriched = await Promise.all(
    cards.map(async (card) => {
      const metrics = await getCardMetrics(prisma, card);
      const nextDueInvoice =
        card.invoices.find(
          (i) =>
            Number(i.remainingBalance) > 0 &&
            (i.status === "OVERDUE" || i.status === "CLOSED" || i.status === "PARTIALLY_PAID" || i.status === "OPEN")
        ) ?? null;

      return {
        id: card.id,
        name: card.name,
        bankCode: card.bankCode,
        institution: card.institution,
        brand: card.brand,
        totalLimit: Number(card.totalLimit),
        closingDay: card.closingDay,
        dueDay: card.dueDay,
        color: card.color,
        excessCreditAsLimit: card.excessCreditAsLimit,
        excessCreditBalance: Number(card.excessCreditBalance),
        isActive: card.isActive,
        isArchived: card.isArchived,
        notes: card.notes,
        metrics,
        nextDueInvoice: nextDueInvoice
          ? {
              id: nextDueInvoice.id,
              referenceMonth: nextDueInvoice.referenceMonth,
              dueDate: nextDueInvoice.dueDate.toISOString(),
              closingDate: nextDueInvoice.closingDate.toISOString(),
              remainingBalance: Number(nextDueInvoice.remainingBalance),
              paymentsTotal: Number(nextDueInvoice.paymentsTotal),
              status: nextDueInvoice.status,
              linkedBillId: nextDueInvoice.linkedBillId,
            }
          : null,
      };
    })
  );

  const summary = enriched.reduce(
    (acc, c) => {
      if (c.isActive) {
        acc.activeCount += 1;
        acc.totalLimit += c.metrics.totalLimit;
        acc.totalCommitted += c.metrics.committedAmount;
        acc.totalAvailable += c.metrics.availableLimit;
        acc.totalOpenInvoices +=
          c.metrics.currentInvoiceRemaining + c.metrics.closedInvoicesRemaining;
        acc.totalFutureObligations += c.metrics.futureInvoicesRemaining;
        acc.totalExcessCredit += c.metrics.excessCreditBalance;
      }
      return acc;
    },
    {
      activeCount: 0,
      totalLimit: 0,
      totalCommitted: 0,
      totalAvailable: 0,
      totalOpenInvoices: 0,
      totalFutureObligations: 0,
      totalExcessCredit: 0,
    }
  );

  const utilizationPercent =
    summary.totalLimit > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((summary.totalCommitted / summary.totalLimit) * 1000) / 10)
        )
      : 0;

  const upcomingInvoices = enriched
    .filter((c) => c.nextDueInvoice && c.nextDueInvoice.remainingBalance > 0)
    .map((c) => ({
      cardId: c.id,
      cardName: c.name,
      bankCode: c.bankCode,
      color: c.color,
      ...c.nextDueInvoice!,
    }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return {
    cards: enriched,
    summary: {
      ...summary,
      totalLimit: round2(summary.totalLimit),
      totalCommitted: round2(summary.totalCommitted),
      totalAvailable: round2(summary.totalAvailable),
      totalOpenInvoices: round2(summary.totalOpenInvoices),
      totalFutureObligations: round2(summary.totalFutureObligations),
      totalExcessCredit: round2(summary.totalExcessCredit),
      utilizationPercent,
      nextDueInvoice: upcomingInvoices[0] ?? null,
    },
    upcomingInvoices,
  };
}
