export function getTelegramBotToken(): string | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  return token || null;
}

let cachedBotUsername: string | null = null;

export async function getTelegramBotUsername(): Promise<string | null> {
  const envUsername = process.env.TELEGRAM_BOT_USERNAME?.trim()
    .replace(/^@/, "")
    .split(/\s+/)[0];
  if (envUsername) return envUsername;

  if (cachedBotUsername) return cachedBotUsername;

  const token = getTelegramBotToken();
  if (!token) return null;

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      ok?: boolean;
      result?: { username?: string };
    };
    const username = json.ok ? json.result?.username?.trim() : undefined;
    if (username) {
      cachedBotUsername = username.replace(/^@/, "");
      return cachedBotUsername;
    }
  } catch {
    // ignora falha de rede ao consultar getMe
  }

  return null;
}

function splitTelegramText(text: string, maxLen = 3900): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > maxLen) {
    let splitIdx = remaining.lastIndexOf("\n", maxLen);
    if (splitIdx < maxLen * 0.5) {
      splitIdx = remaining.lastIndexOf(" ", maxLen);
    }
    if (splitIdx <= 0) splitIdx = maxLen;
    chunks.push(remaining.slice(0, splitIdx).trim());
    remaining = remaining.slice(splitIdx).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

export async function sendTelegramChatAction(
  chatId: string,
  action: "typing" = "typing"
): Promise<void> {
  const token = getTelegramBotToken();
  if (!token) return;

  await fetch(`https://api.telegram.org/bot${token}/sendChatAction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, action }),
  }).catch(() => null);
}

export async function sendTelegramMessage(
  chatId: string,
  text: string
): Promise<boolean> {
  const token = getTelegramBotToken();
  if (!token) {
    console.warn("TELEGRAM_BOT_TOKEN não configurado.");
    return false;
  }

  const chunks = splitTelegramText(text);
  for (const chunk of chunks) {
    // Tenta enviar com Markdown; se o Telegram rejeitar formatação quebrada, envia texto puro.
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: chunk,
        parse_mode: "Markdown",
      }),
    });

    if (!res.ok) {
      const fallbackRes = await fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: chunk,
          }),
        }
      );
      if (!fallbackRes.ok) {
        console.error(
          "Falha ao enviar mensagem Telegram:",
          await fallbackRes.text().catch(() => fallbackRes.status)
        );
        return false;
      }
    }
  }

  return true;
}
