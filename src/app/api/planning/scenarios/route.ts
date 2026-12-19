import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

const eventSchema = z.object({
  type: z.enum([
    "INSTALLMENT_PURCHASE",
    "CASH_PURCHASE",
    "INCOME_INCREASE",
    "INCOME_DECREASE",
    "TEMPORARY_INCOME_LOSS",
    "NEW_INCOME",
    "NEW_RECURRING_EXPENSE",
    "CANCEL_SUBSCRIPTION",
    "EARLY_DEBT_PAYOFF",
    "INCREASE_INVESTMENT",
    "EMERGENCY_EXPENSE",
    "BUDGET_CHANGE",
  ]),
  title: z.string().trim().min(1).max(120),
  amount: z.coerce.number().positive(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  installmentsQty: z.coerce.number().int().min(1).max(120).nullable().optional(),
  frequency: z.enum(["ONCE", "MONTHLY"]).default("MONTHLY"),
  interestRate: z.coerce.number().min(0).max(100).nullable().optional(),
  category: z.string().trim().max(60).nullable().optional(),
});

const scenarioSchema = z.object({
  name: z.string().trim().min(1, "Nome do cenário obrigatório").max(120),
  description: z.string().trim().max(400).nullable().optional(),
  type: z
    .enum(["CUSTOM", "CONSERVATIVE", "INTERMEDIATE", "OPTIMISTIC"])
    .default("CUSTOM"),
  events: z.array(eventSchema).min(1, "Adicione pelo menos um evento ao cenário"),
});

export async function GET() {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    const scenarios = await prisma.financialScenario.findMany({
      where: { userId },
      include: { events: { orderBy: { startDate: "asc" } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(scenarios);
  } catch (error) {
    console.error("Erro em GET /api/planning/scenarios:", error);
    return NextResponse.json(
      { error: "Erro ao buscar cenários" },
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
    const parsed = scenarioSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const created = await prisma.financialScenario.create({
      data: {
        userId,
        name: d.name,
        description: d.description ?? null,
        type: d.type,
        events: {
          create: d.events.map((ev) => ({
            type: ev.type,
            title: ev.title,
            amount: ev.amount,
            startDate: new Date(`${ev.startDate}T12:00:00.000Z`),
            endDate: ev.endDate
              ? new Date(`${ev.endDate}T12:00:00.000Z`)
              : null,
            installmentsQty: ev.installmentsQty ?? null,
            frequency: ev.frequency,
            interestRate: ev.interestRate ?? null,
            category: ev.category ?? null,
          })),
        },
      },
      include: { events: true },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("Erro em POST /api/planning/scenarios:", error);
    return NextResponse.json(
      { error: "Erro ao criar cenário" },
      { status: 500 }
    );
  }
}
