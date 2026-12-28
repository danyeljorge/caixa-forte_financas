import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getMonthlyDashboardData } from "@/lib/finance";
import { getGoalsOverview } from "@/lib/goals";
import { sendTelegramMessage } from "@/lib/telegram";
import { requireUserId } from "@/lib/session";
import { getCurrentReferenceMonth } from "@/lib/utils";

const reportBodySchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = reportBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Mês inválido" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, telegramChatId: true },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Usuário não encontrado" },
        { status: 404 }
      );
    }

    if (!user.telegramChatId) {
      return NextResponse.json(
        {
          error:
            "Telegram não vinculado. Acesse Consultor IA → Telegram para vincular sua conta.",
        },
        { status: 400 }
      );
    }

    const month = parsed.data.month ?? getCurrentReferenceMonth();
    const [dashboard, goalsOverview] = await Promise.all([
      getMonthlyDashboardData(month, userId),
      getGoalsOverview(userId).catch(() => null),
    ]);

    const pendingItems = dashboard.obligations.filter((item) => !item.isPaid);
    const paidItems = dashboard.obligations.filter((item) => item.isPaid);
    const totalPendingAmount = pendingItems.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    const lines: string[] = [
      `📊 *CAIXA FORTE — Relatório Geral (${month})*`,
      `Olá, *${user.name}*! Aqui está o resumo das suas contas:`,
      "",
      `*Resumo do Mês*`,
      `• Receitas: ${formatBRL(dashboard.totalIncome)}`,
      `• Total de Obrigações/Saídas: ${formatBRL(dashboard.totalObligations)}`,
      `• Já Pago: ${formatBRL(dashboard.totalPaid)} (${paidItems.length} ${paidItems.length === 1 ? "item" : "itens"})`,
      `• Pendente: ${formatBRL(totalPendingAmount)} (${pendingItems.length} ${pendingItems.length === 1 ? "item" : "itens"})`,
      `• Gastos Avulsos: ${formatBRL(dashboard.totalExpenses)}`,
      `• *Saldo Livre:* ${formatBRL(dashboard.freeBalance)}`,
    ];

    lines.push("", `*Contas e Parcelas Pendentes (${pendingItems.length})*`);
    if (pendingItems.length === 0) {
      lines.push("• Nenhuma conta ou parcela pendente neste mês 🎉");
    } else {
      for (const item of pendingItems.slice(0, 15)) {
        const tag = item.kind === "DEBT_INSTALLMENT" ? "Parcela" : "Conta";
        lines.push(
          `• Dia ${String(item.dueDay).padStart(2, "0")} — ${item.title} (${tag}): ${formatBRL(item.amount)}`
        );
      }
      if (pendingItems.length > 15) {
        lines.push(`• ... e mais ${pendingItems.length - 15} pendência(s).`);
      }
    }

    if (dashboard.debtsSummary.activeCount > 0) {
      lines.push(
        "",
        `*Dívidas Ativas (${dashboard.debtsSummary.activeCount})*`,
        `• Saldo devedor restante: ${formatBRL(dashboard.debtsSummary.remainingAmount)} (${dashboard.debtsSummary.paidPercent}% quitado)`
      );
    }

    if (dashboard.creditCardsSummary && dashboard.creditCardsSummary.activeCount > 0) {
      const cc = dashboard.creditCardsSummary;
      lines.push(
        "",
        `*Cartões de Crédito (${cc.activeCount})*`,
        `• Faturas em aberto: ${formatBRL(cc.totalOpenInvoices)}`,
        `• Limite disponível: ${formatBRL(cc.totalAvailable)} (${cc.utilizationPercent}% utilizado)`
      );
      if (cc.nextDueInvoice) {
        const tag = cc.nextDueInvoice.status === "OVERDUE" ? " ⚠️ VENCIDA" : "";
        lines.push(
          `• Próximo vencimento: ${cc.nextDueInvoice.cardName} — ${formatBRL(cc.nextDueInvoice.remainingBalance)}${tag}`
        );
      }
    }

    if (dashboard.investmentsSummary.assetsCount > 0) {
      lines.push(
        "",
        `*Investimentos (${dashboard.investmentsSummary.assetsCount})*`,
        `• Patrimônio investido: ${formatBRL(dashboard.investmentsSummary.totalBalance)}`
      );
    }

    if (goalsOverview) {
      const activeGoals = goalsOverview.goals.filter(
        (g) => g.status === "IN_PROGRESS"
      );
      if (activeGoals.length > 0) {
        lines.push(
          "",
          `*Metas em Andamento (${activeGoals.length})*`,
          `• Total acumulado: ${formatBRL(goalsOverview.summary.totalAccumulated)} de ${formatBRL(goalsOverview.summary.totalTarget)}`
        );
      }
    }

    const sent = await sendTelegramMessage(
      user.telegramChatId,
      lines.join("\n")
    );

    if (!sent) {
      return NextResponse.json(
        {
          error:
            "Não foi possível enviar no Telegram. Verifique se TELEGRAM_BOT_TOKEN está configurado no servidor.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      month,
      pendingCount: pendingItems.length,
    });
  } catch (error) {
    console.error("Erro em POST /api/telegram/report:", error);
    return NextResponse.json(
      { error: "Erro ao gerar e enviar relatório no Telegram." },
      { status: 500 }
    );
  }
}
