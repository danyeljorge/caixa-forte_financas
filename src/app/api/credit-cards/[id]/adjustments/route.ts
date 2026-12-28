import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/session";
import { CreditCardError, registerCardAdjustment } from "@/lib/credit-cards";
import { parseExpenseDateInput } from "@/lib/utils";

const adjustmentSchema = z.object({
  type: z.enum([
    "REFUND",
    "PARTIAL_REFUND",
    "CANCELLATION",
    "ADJUSTMENT",
    "INTEREST",
    "FINE",
    "FEE",
    "IOF",
    "ANNUAL_FEE",
  ]),
  description: z.string().min(1, "Descrição obrigatória").max(160),
  amount: z.coerce.number().positive("Valor deve ser positivo"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  invoiceId: z.string().nullable().optional(),
  parentTransactionId: z.string().nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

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
    const parsed = adjustmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const { spentAt } = parseExpenseDateInput(parsed.data.date);

    const result = await registerCardAdjustment({
      userId,
      cardId: id,
      type: parsed.data.type,
      description: parsed.data.description,
      amount: parsed.data.amount,
      occurredAt: spentAt,
      invoiceId: parsed.data.invoiceId,
      parentTransactionId: parsed.data.parentTransactionId,
      notes: parsed.data.notes,
    });

    return NextResponse.json(
      {
        ...result,
        transaction: {
          ...result.transaction,
          amount: Number(result.transaction.amount),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof CreditCardError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("Erro em POST /api/credit-cards/[id]/adjustments:", error);
    return NextResponse.json(
      { error: "Erro ao registrar ajuste ou estorno" },
      { status: 500 }
    );
  }
}
