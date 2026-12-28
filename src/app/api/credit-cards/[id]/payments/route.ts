import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/session";
import { CreditCardError, registerCardPayment } from "@/lib/credit-cards";
import { parseExpenseDateInput } from "@/lib/utils";

const paymentSchema = z.object({
  invoiceId: z.string().nullable().optional(),
  amount: z.coerce.number().positive("Valor deve ser positivo"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  paymentType: z
    .enum(["TOTAL", "PARTIAL", "ADVANCE", "CUSTOM"])
    .default("TOTAL"),
  notes: z.string().max(500).nullable().optional(),
  idempotencyKey: z.string().max(120).nullable().optional(),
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
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const { spentAt } = parseExpenseDateInput(parsed.data.date);

    const result = await registerCardPayment({
      userId,
      cardId: id,
      invoiceId: parsed.data.invoiceId,
      amount: parsed.data.amount,
      paidAt: spentAt,
      paymentType: parsed.data.paymentType,
      notes: parsed.data.notes,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    return NextResponse.json(
      {
        ...result,
        transaction: {
          ...result.transaction,
          amount: Number(result.transaction.amount),
        },
      },
      { status: result.deduplicated ? 200 : 201 }
    );
  } catch (error) {
    if (error instanceof CreditCardError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("Erro em POST /api/credit-cards/[id]/payments:", error);
    return NextResponse.json(
      { error: "Erro ao registrar pagamento da fatura" },
      { status: 500 }
    );
  }
}
