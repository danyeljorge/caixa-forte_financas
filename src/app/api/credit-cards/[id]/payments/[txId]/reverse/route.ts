import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/session";
import { CreditCardError, reverseCardPayment } from "@/lib/credit-cards";

const reverseSchema = z.object({
  reason: z.string().max(300).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; txId: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { id: cardId, txId } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = reverseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    }

    const result = await reverseCardPayment(userId, txId, parsed.data.reason, cardId);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CreditCardError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("Erro em POST /api/credit-cards/[id]/payments/[txId]/reverse:", error);
    return NextResponse.json(
      { error: "Erro ao reverter pagamento" },
      { status: 500 }
    );
  }
}
