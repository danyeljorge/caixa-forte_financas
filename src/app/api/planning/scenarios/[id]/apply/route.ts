import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { invalidateEnsuredMonth } from "@/lib/finance";
import { requireUserId } from "@/lib/session";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    const { id } = await context.params;

    const scenario = await prisma.financialScenario.findFirst({
      where: { id, userId },
      include: { events: true },
    });
    if (!scenario) {
      return NextResponse.json(
        { error: "Cenário não encontrado" },
        { status: 404 }
      );
    }

    await prisma.$transaction(async (tx) => {
      for (const ev of scenario.events) {
        const refMonth = ev.startDate.toISOString().slice(0, 7);
        const day = ev.startDate.getUTCDate();
        const amt = Number(ev.amount);

        if (ev.type === "NEW_INCOME" || ev.type === "INCOME_INCREASE") {
          await tx.income.create({
            data: {
              userId,
              title: ev.title,
              amount: amt,
              expectedDay: day,
              isRecurring: ev.frequency === "MONTHLY",
              referenceMonth: ev.frequency === "ONCE" ? refMonth : null,
            },
          });
        } else if (
          ev.type === "CASH_PURCHASE" ||
          ev.type === "EMERGENCY_EXPENSE"
        ) {
          await tx.expense.create({
            data: {
              userId,
              title: ev.title,
              amount: amt,
              category: ev.category || "Outros",
              spentAt: ev.startDate,
              referenceMonth: refMonth,
            },
          });
        } else if (
          ev.type === "NEW_RECURRING_EXPENSE" ||
          ev.type === "BUDGET_CHANGE"
        ) {
          await tx.monthlyBill.create({
            data: {
              userId,
              title: ev.title,
              amount: amt,
              dueDay: day,
              category: ev.category || "Outros",
              isRecurring: ev.frequency === "MONTHLY",
              referenceMonth: ev.frequency === "ONCE" ? refMonth : null,
            },
          });
        }
      }
    });

    invalidateEnsuredMonth(userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em POST /api/planning/scenarios/[id]/apply:", error);
    return NextResponse.json(
      { error: "Erro ao aplicar cenário" },
      { status: 500 }
    );
  }
}
