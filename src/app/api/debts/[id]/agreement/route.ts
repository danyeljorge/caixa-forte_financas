import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";
import { addMonthsUTC } from "@/lib/utils";

const cashAgreementSchema = z.object({
  agreementType: z.literal("CASH"),
  agreedAmount: z.coerce.number().positive("Valor negociado deve ser positivo"),
  markAsPaid: z.boolean().default(false),
});

const installmentsAgreementSchema = z.object({
  agreementType: z.literal("INSTALLMENTS"),
  installmentVal: z.coerce.number().positive("Valor da parcela deve ser positivo"),
  installmentsQty: z.coerce.number().int().min(1).max(120),
  firstDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (YYYY-MM-DD)"),
});

const agreementSchema = z.discriminatedUnion("agreementType", [
  cashAgreementSchema,
  installmentsAgreementSchema,
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id } = await context.params;
    const body = await req.json();
    const parsed = agreementSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const existing = await prisma.debt.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Dívida não encontrada" }, { status: 404 });
    }

    const data = parsed.data;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.debtInstallment.deleteMany({ where: { debtId: id } });

      if (data.agreementType === "CASH") {
        return tx.debt.update({
          where: { id },
          data: {
            agreementType: "CASH",
            agreedAmount: data.agreedAmount,
            installmentsQty: null,
            installmentVal: null,
            status: data.markAsPaid ? "PAID_OFF" : "NEGOTIATED",
            paidOffAt: data.markAsPaid ? new Date() : null,
          },
          include: { installments: true },
        });
      }

      const totalAgreed = Number((data.installmentVal * data.installmentsQty).toFixed(2));
      const installmentsData = Array.from({ length: data.installmentsQty }, (_, idx) => ({
        debtId: id,
        number: idx + 1,
        dueDate: addMonthsUTC(data.firstDueDate, idx),
        amount: data.installmentVal,
        isPaid: false,
      }));

      await tx.debtInstallment.createMany({ data: installmentsData });

      return tx.debt.update({
        where: { id },
        data: {
          agreementType: "INSTALLMENTS",
          agreedAmount: totalAgreed,
          installmentsQty: data.installmentsQty,
          installmentVal: data.installmentVal,
          status: "NEGOTIATED",
          paidOffAt: null,
        },
        include: {
          installments: {
            orderBy: { number: "asc" },
          },
        },
      });
    });

    return NextResponse.json({
      ...updated,
      originalAmount: Number(updated.originalAmount),
      agreedAmount: updated.agreedAmount ? Number(updated.agreedAmount) : null,
      installmentVal: updated.installmentVal ? Number(updated.installmentVal) : null,
      installments: updated.installments.map((inst) => ({
        ...inst,
        amount: Number(inst.amount),
      })),
    });
  } catch (error) {
    console.error("Erro em POST /api/debts/[id]/agreement:", error);
    return NextResponse.json({ error: "Erro ao registrar acordo" }, { status: 500 });
  }
}
