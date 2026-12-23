import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";
import { addMonthsUTC } from "@/lib/utils";

const createDebtSchema = z.object({
  creditor: z.string().min(1, "Credor obrigatório").max(120),
  description: z.string().max(240).optional().nullable(),
  originalAmount: z.coerce.number().positive("Valor original deve ser positivo"),
  agreedAmount: z.coerce.number().positive("Valor à vista deve ser positivo").optional().nullable(),
  paymentMode: z.enum(["OPEN", "INSTALLMENTS", "PAID_OFF"]).default("OPEN"),
  markAsPaid: z.boolean().optional().default(false),
  installmentVal: z.coerce.number().positive().optional(),
  installmentsQty: z.coerce.number().int().min(1).max(120).optional(),
  firstDueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (YYYY-MM-DD)")
    .optional(),
});

export async function GET() {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const debts = await prisma.debt.findMany({
      where: { userId },
      include: {
        installments: {
          orderBy: { number: "asc" },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });

    return NextResponse.json(
      debts.map((debt) => ({
        ...debt,
        originalAmount: Number(debt.originalAmount),
        agreedAmount: debt.agreedAmount ? Number(debt.agreedAmount) : null,
        installmentVal: debt.installmentVal ? Number(debt.installmentVal) : null,
        installments: debt.installments.map((inst) => ({
          ...inst,
          amount: Number(inst.amount),
        })),
      }))
    );
  } catch (error) {
    console.error("Erro em GET /api/debts:", error);
    return NextResponse.json({ error: "Erro ao buscar dívidas" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createDebtSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const {
      creditor,
      description,
      originalAmount,
      agreedAmount,
      paymentMode,
      markAsPaid,
      installmentVal,
      installmentsQty,
      firstDueDate,
    } = parsed.data;

    if (paymentMode === "INSTALLMENTS") {
      if (!installmentVal || !installmentsQty || !firstDueDate) {
        return NextResponse.json(
          { error: "Informe valor da parcela, quantidade e 1º vencimento." },
          { status: 400 }
        );
      }

      const totalAgreed = Number((installmentVal * installmentsQty).toFixed(2));
      const now = new Date();
      const created = await prisma.$transaction(async (tx) => {
        const debt = await tx.debt.create({
          data: {
            userId,
            creditor,
            description: description ?? null,
            originalAmount,
            status: markAsPaid ? "PAID_OFF" : "NEGOTIATED",
            agreementType: "INSTALLMENTS",
            agreedAmount: totalAgreed,
            installmentsQty,
            installmentVal,
            paidOffAt: markAsPaid ? now : null,
          },
        });

        await tx.debtInstallment.createMany({
          data: Array.from({ length: installmentsQty }, (_, idx) => ({
            debtId: debt.id,
            number: idx + 1,
            dueDate: addMonthsUTC(firstDueDate, idx),
            amount: installmentVal,
            isPaid: markAsPaid,
            paidAt: markAsPaid ? now : null,
          })),
        });

        return tx.debt.findUniqueOrThrow({
          where: { id: debt.id },
          include: { installments: { orderBy: { number: "asc" } } },
        });
      });

      return NextResponse.json(
        {
          ...created,
          originalAmount: Number(created.originalAmount),
          agreedAmount: created.agreedAmount ? Number(created.agreedAmount) : null,
          installmentVal: created.installmentVal ? Number(created.installmentVal) : null,
          installments: created.installments.map((inst) => ({
            ...inst,
            amount: Number(inst.amount),
          })),
        },
        { status: 201 }
      );
    }

    const isPaidOff = paymentMode === "PAID_OFF" || markAsPaid;
    const cashAgreedAmount =
      agreedAmount != null
        ? agreedAmount
        : isPaidOff
          ? originalAmount
          : null;

    const created = await prisma.debt.create({
      data: {
        userId,
        creditor,
        description: description ?? null,
        originalAmount,
        status: isPaidOff ? "PAID_OFF" : "OPEN",
        agreementType: cashAgreedAmount !== null ? "CASH" : null,
        agreedAmount: cashAgreedAmount,
        paidOffAt: isPaidOff ? new Date() : null,
      },
      include: { installments: true },
    });

    return NextResponse.json(
      {
        ...created,
        originalAmount: Number(created.originalAmount),
        agreedAmount: created.agreedAmount ? Number(created.agreedAmount) : null,
        installmentVal: null,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro em POST /api/debts:", error);
    return NextResponse.json({ error: "Erro ao criar dívida" }, { status: 500 });
  }
}
