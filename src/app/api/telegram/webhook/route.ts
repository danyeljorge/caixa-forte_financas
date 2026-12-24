import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  AdvisorServiceError,
  runFinancialAdvisor,
} from "@/lib/advisor-service";
import {
  sendTelegramChatAction,
  sendTelegramMessage,
} from "@/lib/telegram";

export const maxDuration = 60;

interface TelegramUpdate {
  message?: {
    message_id: number;
    text?: string;
    chat: {
      id: number | string;
      type?: string;
    };
    from?: {
      first_name?: string;
      username?: string;
    };
  };
}

const HELP_MESSAGE = `🤖 *Consultor IA — Caixa Forte*

Você pode conversar comigo normalmente para consultar, cadastrar, editar ou deletar informações em qualquer módulo!

*Exemplos:*
• "Gastei 45 reais no almoço hoje"
• "Cadastra uma receita extra de 500 de freela"
• "Quais contas estão pendentes este mês?"
• "Marca a conta de internet como paga"
• "Cria uma meta de Viagem de R$ 5.000"
• "Apaga o gasto de almoço de hoje"

*Comandos:*
/vincular CODIGO — vincula sua conta Caixa Forte
/desvincular — remove o vínculo desta conversa
/limpar — limpa o histórico recente no Telegram
/ajuda — mostra esta mensagem`;

export async function POST(req: NextRequest) {
  let chatIdForError: string | null = null;
  try {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
    if (expectedSecret) {
      const receivedSecret = req.headers.get("x-telegram-bot-api-secret-token");
      if (receivedSecret !== expectedSecret) {
        return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
      }
    }

    const update = (await req.json().catch(() => null)) as TelegramUpdate | null;
    const message = update?.message;
    if (!message || !message.chat?.id) {
      return NextResponse.json({ ok: true });
    }

    const chatId = String(message.chat.id);
    chatIdForError = chatId;
    const text = message.text?.trim();

    if (!text) {
      await sendTelegramMessage(
        chatId,
        "Por enquanto só consigo processar mensagens de texto. Envie sua pergunta ou comando por escrito!"
      );
      return NextResponse.json({ ok: true });
    }

    if (text === "/start" || text === "/ajuda" || text === "/help") {
      await sendTelegramMessage(chatId, HELP_MESSAGE);
      return NextResponse.json({ ok: true });
    }

    if (text.toLowerCase().startsWith("/vincular")) {
      const code = text.split(/\s+/)[1]?.trim().toUpperCase();
      if (!code) {
        await sendTelegramMessage(
          chatId,
          "Use: `/vincular CODIGO` (gere o código na tela do Consultor IA no app Caixa Forte)."
        );
        return NextResponse.json({ ok: true });
      }

      const user = await prisma.user.findFirst({
        where: {
          telegramLinkCode: code,
          telegramLinkExpiresAt: { gt: new Date() },
        },
        select: { id: true, name: true },
      });

      if (!user) {
        await sendTelegramMessage(
          chatId,
          "Código inválido ou expirado. Gere um novo código na tela do Consultor IA no app."
        );
        return NextResponse.json({ ok: true });
      }

      // Garante que este chatId não esteja vinculado a outro usuário antigo
      await prisma.user.updateMany({
        where: { telegramChatId: chatId, id: { not: user.id } },
        data: { telegramChatId: null },
      });

      await prisma.user.update({
        where: { id: user.id },
        data: {
          telegramChatId: chatId,
          telegramLinkCode: null,
          telegramLinkExpiresAt: null,
        },
      });

      await sendTelegramMessage(
        chatId,
        `✅ Conta vinculada com sucesso, *${user.name}*!\nAgora você pode gerenciar seus gastos, contas, receitas, dívidas, investimentos e metas direto por aqui.`
      );
      return NextResponse.json({ ok: true });
    }

    const user = await prisma.user.findUnique({
      where: { telegramChatId: chatId },
      select: { id: true, name: true },
    });

    if (!user) {
      await sendTelegramMessage(
        chatId,
        "Sua conta ainda não está vinculada.\n\nAcesse o app *Caixa Forte → Consultor IA → Telegram*, gere seu código de 6 dígitos e envie aqui:\n`/vincular SEU_CODIGO`"
      );
      return NextResponse.json({ ok: true });
    }

    if (text === "/desvincular") {
      await prisma.user.update({
        where: { id: user.id },
        data: { telegramChatId: null },
      });
      await sendTelegramMessage(
        chatId,
        "Vínculo removido com sucesso. Para reconectar, gere um novo código no app."
      );
      return NextResponse.json({ ok: true });
    }

    if (text === "/limpar") {
      await prisma.advisorMessage.deleteMany({
        where: { userId: user.id, channel: "TELEGRAM" },
      });
      await sendTelegramMessage(
        chatId,
        "🧹 Histórico de conversa do Telegram limpo!"
      );
      return NextResponse.json({ ok: true });
    }

    await sendTelegramChatAction(chatId, "typing");

    const recentHistory = await prisma.advisorMessage.findMany({
      where: { userId: user.id, channel: "TELEGRAM" },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    const history = recentHistory.reverse().map((m) => ({
      role: (m.role === "assistant" ? "assistant" : "user") as
        | "user"
        | "assistant",
      content: m.content.slice(0, 3500),
    }));

    const result = await runFinancialAdvisor({
      userId: user.id,
      prompt: text.slice(0, 1000),
      history,
      channel: "TELEGRAM",
    });

    await prisma.advisorMessage.createMany({
      data: [
        {
          userId: user.id,
          channel: "TELEGRAM",
          role: "user",
          content: text.slice(0, 4000),
        },
        {
          userId: user.id,
          channel: "TELEGRAM",
          role: "assistant",
          content: result.answer.slice(0, 4000),
        },
      ],
    });

    await sendTelegramMessage(chatId, result.answer);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em POST /api/telegram/webhook:", error);

    if (chatIdForError) {
      const msg =
        error instanceof AdvisorServiceError
          ? error.message
          : "Desculpe, ocorreu um erro ao processar sua solicitação.";
      await sendTelegramMessage(chatIdForError, `⚠️ ${msg}`).catch(() => null);
    }

    return NextResponse.json({ ok: true });
  }
}
