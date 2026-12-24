import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

function generateLinkCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

export async function GET() {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        telegramChatId: true,
        telegramLinkCode: true,
        telegramLinkExpiresAt: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    const hasValidCode =
      Boolean(user.telegramLinkCode) &&
      Boolean(user.telegramLinkExpiresAt) &&
      user.telegramLinkExpiresAt!.getTime() > Date.now();

    return NextResponse.json({
      linked: Boolean(user.telegramChatId),
      botUsername: process.env.TELEGRAM_BOT_USERNAME || null,
      activeCode: hasValidCode ? user.telegramLinkCode : null,
      expiresAt: hasValidCode ? user.telegramLinkExpiresAt : null,
    });
  } catch (error) {
    console.error("Erro em GET /api/telegram/link:", error);
    return NextResponse.json(
      { error: "Erro ao consultar vínculo do Telegram" },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const code = generateLinkCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutos

    await prisma.user.update({
      where: { id: userId },
      data: {
        telegramLinkCode: code,
        telegramLinkExpiresAt: expiresAt,
      },
    });

    return NextResponse.json({
      code,
      expiresAt,
      botUsername: process.env.TELEGRAM_BOT_USERNAME || null,
    });
  } catch (error) {
    console.error("Erro em POST /api/telegram/link:", error);
    return NextResponse.json(
      { error: "Erro ao gerar código de vínculo" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        telegramChatId: null,
        telegramLinkCode: null,
        telegramLinkExpiresAt: null,
      },
    });

    return NextResponse.json({ linked: false });
  } catch (error) {
    console.error("Erro em DELETE /api/telegram/link:", error);
    return NextResponse.json(
      { error: "Erro ao desvincular Telegram" },
      { status: 500 }
    );
  }
}
