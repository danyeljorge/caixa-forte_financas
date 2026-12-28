import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/session";
import {
  createCreditCard,
  CreditCardError,
  getCreditCardsOverview,
} from "@/lib/credit-cards";

const createCardSchema = z.object({
  name: z.string().min(1, "Nome ou apelido obrigatório").max(80),
  bankCode: z.string().min(1).max(30).default("other"),
  institution: z.string().max(80).optional(),
  brand: z.string().max(40).nullable().optional(),
  totalLimit: z.coerce.number().positive("Limite total deve ser positivo"),
  initialUsedLimit: z.coerce.number().min(0).default(0),
  initialOpenInvoiceAmount: z.coerce.number().min(0).default(0),
  initialExcessCredit: z.coerce.number().min(0).default(0),
  closingDay: z.coerce.number().int().min(1).max(31),
  dueDay: z.coerce.number().int().min(1).max(31),
  color: z.string().max(20).optional(),
  excessCreditAsLimit: z.boolean().default(true),
  isActive: z.boolean().default(true),
  notes: z.string().max(500).nullable().optional(),
  linkExistingBillId: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const overview = await getCreditCardsOverview(userId);

    return NextResponse.json({
      ...overview,
    });
  } catch (error) {
    console.error("Erro em GET /api/credit-cards:", error);
    return NextResponse.json(
      { error: "Erro ao buscar cartões de crédito" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createCardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const created = await createCreditCard({
      userId,
      ...parsed.data,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof CreditCardError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("Erro em POST /api/credit-cards:", error);
    return NextResponse.json(
      { error: "Erro ao cadastrar cartão de crédito" },
      { status: 500 }
    );
  }
}
