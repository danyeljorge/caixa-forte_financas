import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/session";
import { CreditCardError, registerCardPurchase } from "@/lib/credit-cards";
import { parseExpenseDateInput } from "@/lib/utils";

const purchaseSchema = z.object({
  description: z.string().min(1, "Descrição obrigatória").max(160),
  amount: z.coerce.number().positive("Valor deve ser positivo"),
  category: z.string().min(1, "Categoria obrigatória").max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  installmentsCount: z.coerce.number().int().min(1).max(60).default(1),
  overrideReferenceMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .nullable()
    .optional(),
  allowOverLimit: z.boolean().default(false),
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
    const parsed = purchaseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const { spentAt } = parseExpenseDateInput(parsed.data.date);

    const result = await registerCardPurchase({
      userId,
      cardId: id,
      description: parsed.data.description,
      amount: parsed.data.amount,
      category: parsed.data.category,
      occurredAt: spentAt,
      installmentsCount: parsed.data.installmentsCount,
      overrideReferenceMonth: parsed.data.overrideReferenceMonth,
      allowOverLimit: parsed.data.allowOverLimit,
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
    console.error("Erro em POST /api/credit-cards/[id]/purchases:", error);
    return NextResponse.json(
      { error: "Erro ao registrar compra no cartão" },
      { status: 500 }
    );
  }
}
