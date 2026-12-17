export interface EvolutionResponse {
  key?: {
    id?: string;
    remoteJid?: string;
  };
  message?: unknown;
  status?: string;
}

export async function sendWhatsAppMessage(
  text: string,
  targetNumberOverride?: string | null
): Promise<EvolutionResponse> {
  const baseUrl = process.env.EVOLUTION_API_URL?.replace(/\/+$/, "");
  const instanceName = process.env.EVOLUTION_INSTANCE_NAME;
  const apiKey = process.env.EVOLUTION_API_KEY;
  const targetNumber =
    targetNumberOverride?.replace(/\D/g, "") || process.env.MY_WHATSAPP_NUMBER;

  if (!baseUrl || !instanceName || !apiKey || !targetNumber) {
    throw new Error(
      "Configuração da Evolution API incompleta. Verifique EVOLUTION_API_URL, EVOLUTION_INSTANCE_NAME, EVOLUTION_API_KEY e o número de WhatsApp."
    );
  }

  const endpoint = `${baseUrl}/message/sendText/${encodeURIComponent(instanceName)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: apiKey,
    },
    body: JSON.stringify({
      number: targetNumber,
      text,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `Falha ao enviar mensagem WhatsApp (${response.status}): ${errorBody || response.statusText}`
    );
  }

  return (await response.json().catch(() => ({}))) as EvolutionResponse;
}
