import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ensureMonthBillPayments } from "@/lib/finance";
import { sendWhatsAppMessage } from "@/lib/evolution";
import { formatCurrency, formatDateBR, getCurrentReferenceMonth } from "@/lib/utils";

function getSaoPauloTodayParts() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  return { year, month, day };
}

async function processUserReminders(
  user: { id: string; name: string; whatsappNumber: string | null },
  isManualTest: boolean
) {
  const referenceMonth = getCurrentReferenceMonth();
  await ensureMonthBillPayments(referenceMonth, user.id);

  const { year, month, day } = getSaoPauloTodayParts();
  const todayStartUTC = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  const twoDaysLaterEndUTC = new Date(
    Date.UTC(year, month - 1, day + 2, 23, 59, 59, 999)
  );

  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const targetDays = [day, day + 1, day + 2].filter((d) => d <= lastDayOfMonth);

  const [dueBills, dueInstallments] = await Promise.all([
    prisma.billPayment.findMany({
      where: {
        referenceMonth,
        isPaid: false,
        bill: {
          userId: user.id,
          dueDay: { in: targetDays },
        },
      },
      include: { bill: true },
      orderBy: { bill: { dueDay: "asc" } },
    }),
    prisma.debtInstallment.findMany({
      where: {
        isPaid: false,
        debt: { userId: user.id },
        dueDate: {
          gte: todayStartUTC,
          lte: twoDaysLaterEndUTC,
        },
      },
      include: { debt: true },
      orderBy: { dueDate: "asc" },
    }),
  ]);

  const totalItems = dueBills.length + dueInstallments.length;

  if (totalItems === 0 && !isManualTest) {
    return { sent: false, itemsCount: 0 };
  }

  const lines: string[] = [
    `🛡️ *CAIXA FORTE — Lembrete Financeiro*`,
    `👤 Olá, ${user.name}!`,
    `📅 Referência: ${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`,
    "",
  ];

  if (totalItems === 0) {
    lines.push(
      "✅ *Tudo em dia!* Nenhuma conta ou parcela vence hoje ou nos próximos 2 dias."
    );
  } else {
    let totalDue = 0;

    if (dueBills.length > 0) {
      lines.push("📄 *Contas do Mês a Vencer:*");
      for (const bp of dueBills) {
        const val = Number(bp.bill.amount);
        totalDue += val;
        const tag = bp.bill.dueDay === day ? "HOJE" : `Dia ${bp.bill.dueDay}`;
        lines.push(`• ${bp.bill.title} (${tag}): *${formatCurrency(val)}*`);
      }
      lines.push("");
    }

    if (dueInstallments.length > 0) {
      lines.push("🤝 *Parcelas de Acordos a Vencer:*");
      for (const inst of dueInstallments) {
        const val = Number(inst.amount);
        totalDue += val;
        lines.push(
          `• ${inst.debt.creditor} (${inst.number}/${inst.debt.installmentsQty ?? "?"}) - ${formatDateBR(
            inst.dueDate
          )}: *${formatCurrency(val)}*`
        );
      }
      lines.push("");
    }

    lines.push(`💰 *Total previsto (próx. 48h):* ${formatCurrency(totalDue)}`);
  }

  const evolution = await sendWhatsAppMessage(
    lines.join("\n"),
    user.whatsappNumber
  );

  return { sent: true, itemsCount: totalItems, evolution };
}

export async function GET(req: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.get("authorization");
    const hasValidCronHeader = Boolean(
      cronSecret && authHeader === `Bearer ${cronSecret}`
    );

    const isManualTest = req.nextUrl.searchParams.get("test") === "true";

    if (!hasValidCronHeader) {
      const session = await auth();
      if (!session?.user?.id) {
        return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
      }

      const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { id: true, name: true, whatsappNumber: true },
      });
      if (!user) {
        return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
      }

      const result = await processUserReminders(user, isManualTest);
      return NextResponse.json({ ok: true, ...result });
    }

    // Execução via Cron para todos os usuários cadastrados
    const users = await prisma.user.findMany({
      select: { id: true, name: true, whatsappNumber: true },
    });

    const results = [];
    for (const user of users) {
      if (!user.whatsappNumber && !process.env.MY_WHATSAPP_NUMBER) continue;
      const res = await processUserReminders(user, false);
      results.push({ userId: user.id, ...res });
    }

    return NextResponse.json({
      ok: true,
      processedUsers: results.length,
      results,
    });
  } catch (error) {
    console.error("Erro em GET /api/cron/reminders:", error);
    const message =
      error instanceof Error ? error.message : "Erro ao enviar lembretes";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
