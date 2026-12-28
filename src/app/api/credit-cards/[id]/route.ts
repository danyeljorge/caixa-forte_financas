import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";
import { getCardMetrics } from "@/lib/credit-cards";
import { getBankPreset } from "@/lib/card-brands";

const updateCardSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  bankCode: z.string().min(1).max(30).optional(),
  institution: z.string().min(1).max(80).optional(),
  brand: z.string().max(40).nullable().optional(),
  totalLimit: z.coerce.number().positive().optional(),
  closingDay: z.coerce.number().int().min(1).max(31).optional(),
  dueDay: z.coerce.number().int().min(1).max(31).optional(),
  color: z.string().max(20).optional(),
  excessCreditAsLimit: z.boolean().optional(),
  isActive: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  notes: z.string().max(500).nullable().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id } = await context.params;
    const card = await prisma.creditCard.findFirst({
      where: { id, userId },
      include: {
        invoices: {
          orderBy: { referenceMonth: "asc" },
          include: {
            installments: {
              include: {
                transaction: {
                  select: {
                    id: true,
                    description: true,
                    category: true,
                    occurredAt: true,
                    isReversed: true,
                  },
                },
              },
              orderBy: { installmentNumber: "asc" },
            },
          },
        },
        transactions: {
          orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
          include: {
            installments: {
              orderBy: { installmentNumber: "asc" },
            },
            allocations: true,
          },
        },
      },
    });

    if (!card) {
      return NextResponse.json({ error: "Cartão não encontrado" }, { status: 404 });
    }

    const metrics = await getCardMetrics(prisma, card);

    return NextResponse.json({
      card: {
        id: card.id,
        name: card.name,
        bankCode: card.bankCode,
        institution: card.institution,
        brand: card.brand,
        totalLimit: Number(card.totalLimit),
        initialUsedLimit: Number(card.initialUsedLimit),
        closingDay: card.closingDay,
        dueDay: card.dueDay,
        color: card.color,
        excessCreditAsLimit: card.excessCreditAsLimit,
        excessCreditBalance: Number(card.excessCreditBalance),
        isActive: card.isActive,
        isArchived: card.isArchived,
        notes: card.notes,
        createdAt: card.createdAt.toISOString(),
      },
      metrics,
      invoices: card.invoices.map((inv) => ({
        id: inv.id,
        referenceMonth: inv.referenceMonth,
        cycleStartDate: inv.cycleStartDate.toISOString(),
        closingDate: inv.closingDate.toISOString(),
        dueDate: inv.dueDate.toISOString(),
        purchasesTotal: Number(inv.purchasesTotal),
        installmentsTotal: Number(inv.installmentsTotal),
        feesTotal: Number(inv.feesTotal),
        refundsTotal: Number(inv.refundsTotal),
        creditsAppliedTotal: Number(inv.creditsAppliedTotal),
        paymentsTotal: Number(inv.paymentsTotal),
        remainingBalance: Number(inv.remainingBalance),
        status: inv.status,
        linkedBillId: inv.linkedBillId,
        installments: inv.installments
          .filter((inst) => !inst.transaction.isReversed)
          .map((inst) => ({
            id: inst.id,
            transactionId: inst.transactionId,
            description: inst.transaction.description,
            category: inst.transaction.category,
            installmentNumber: inst.installmentNumber,
            totalInstallments: inst.totalInstallments,
            amount: Number(inst.amount),
            occurredAt: inst.transaction.occurredAt.toISOString(),
          })),
      })),
      transactions: card.transactions.map((t) => ({
        id: t.id,
        invoiceId: t.invoiceId,
        type: t.type,
        direction: t.direction,
        description: t.description,
        category: t.category,
        amount: Number(t.amount),
        occurredAt: t.occurredAt.toISOString(),
        isInstallment: t.isInstallment,
        installmentsCount: t.installmentsCount,
        notes: t.notes,
        isReversed: t.isReversed,
        parentTransactionId: t.parentTransactionId,
        installments: t.installments.map((inst) => ({
          id: inst.id,
          installmentNumber: inst.installmentNumber,
          totalInstallments: inst.totalInstallments,
          referenceMonth: inst.referenceMonth,
          amount: Number(inst.amount),
          invoiceId: inst.invoiceId,
        })),
      })),
    });
  } catch (error) {
    console.error("Erro em GET /api/credit-cards/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao buscar detalhes do cartão" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id } = await context.params;
    const existing = await prisma.creditCard.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Cartão não encontrado" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateCardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const data = { ...parsed.data };
    if (data.bankCode && !data.institution) {
      data.institution = getBankPreset(data.bankCode).name;
    }

    const updated = await prisma.creditCard.update({
      where: { id },
      data,
    });
    const metrics = await getCardMetrics(prisma, updated);

    return NextResponse.json({
      card: {
        ...updated,
        totalLimit: Number(updated.totalLimit),
        initialUsedLimit: Number(updated.initialUsedLimit),
        excessCreditBalance: Number(updated.excessCreditBalance),
      },
      metrics,
    });
  } catch (error) {
    console.error("Erro em PATCH /api/credit-cards/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar cartão" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id } = await context.params;
    const card = await prisma.creditCard.findFirst({
      where: { id, userId },
      include: {
        _count: { select: { transactions: true, invoices: true } },
      },
    });
    if (!card) {
      return NextResponse.json({ error: "Cartão não encontrado" }, { status: 404 });
    }

    if (card._count.transactions > 0 || card._count.invoices > 0) {
      await prisma.creditCard.update({
        where: { id },
        data: { isArchived: true, isActive: false },
      });
      return NextResponse.json({ ok: true, archived: true });
    }

    await prisma.creditCard.delete({ where: { id } });
    return NextResponse.json({ ok: true, archived: false });
  } catch (error) {
    console.error("Erro em DELETE /api/credit-cards/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao arquivar cartão" },
      { status: 500 }
    );
  }
}
