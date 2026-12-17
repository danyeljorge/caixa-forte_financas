import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

const incomeSchema = z.object({
  title: z.string().min(1, "Título obrigatório").max(120),
  amount: z.coerce.number().positive("Valor deve ser positivo"),
  expectedDay: z.coerce.number().int().min(1).max(31),
  isRecurring: z.boolean().default(true),
  referenceMonth: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
});

export async function GET() {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const incomes = await prisma.income.findMany({
      where: { userId },
      orderBy: [{ expectedDay: "asc" }, { createdAt: "desc" }],
    });
    return NextResponse.json(
      incomes.map((i) => ({ ...i, amount: Number(i.amount) }))
    );
  } catch (error) {
    console.error("Erro em GET /api/incomes:", error);
    return NextResponse.json({ error: "Erro ao buscar receitas" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = incomeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const created = await prisma.income.create({
      data: {
        userId,
        title: parsed.data.title,
        amount: parsed.data.amount,
        expectedDay: parsed.data.expectedDay,
        isRecurring: parsed.data.isRecurring,
        referenceMonth: parsed.data.isRecurring ? null : parsed.data.referenceMonth ?? null,
      },
    });

    return NextResponse.json(
      { ...created, amount: Number(created.amount) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro em POST /api/incomes:", error);
    return NextResponse.json({ error: "Erro ao criar receita" }, { status: 500 });
  }
}
