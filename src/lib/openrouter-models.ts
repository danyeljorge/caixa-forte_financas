export interface FreeModelOption {
  id: string;
  name: string;
  contextLength?: number;
}

interface OpenRouterModelRaw {
  id: string;
  name?: string;
  context_length?: number;
  architecture?: {
    modality?: string;
    output_modalities?: string[];
  };
  pricing?: {
    prompt?: string;
    completion?: string;
  };
}

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hora
let cachedModels: { data: FreeModelOption[]; fetchedAt: number } | null = null;

const FALLBACK_FREE_MODELS: FreeModelOption[] = [
  { id: "openrouter/free", name: "Auto (Roteador Gratuito)" },
  { id: "google/gemma-4-31b-it:free", name: "Google: Gemma 4 31B (free)" },
  { id: "google/gemma-4-26b-a4b-it:free", name: "Google: Gemma 4 26B (free)" },
  { id: "nvidia/nemotron-3.5-lightning:free", name: "NVIDIA: Nemotron 3.5 Lightning (free)" },
  { id: "z-ai/glm-5.3:free", name: "Z.AI: GLM 5.3 (free)" },
];

export function isFreeOpenRouterModel(model: OpenRouterModelRaw): boolean {
  const outMods = model.architecture?.output_modalities;
  const modality = model.architecture?.modality;
  const isTextChat =
    (Array.isArray(outMods)
      ? outMods.includes("text") && !outMods.includes("audio") && !outMods.includes("image")
      : true) &&
    (modality ? modality.endsWith("->text") : true);

  if (!isTextChat) return false;

  if (model.id === "openrouter/free" || model.id.endsWith(":free")) {
    return true;
  }
  const promptPrice = Number(model.pricing?.prompt);
  const completionPrice = Number(model.pricing?.completion);
  return (
    Number.isFinite(promptPrice) &&
    Number.isFinite(completionPrice) &&
    promptPrice === 0 &&
    completionPrice === 0
  );
}

export async function getFreeOpenRouterModels(): Promise<FreeModelOption[]> {
  const now = Date.now();
  if (cachedModels && now - cachedModels.fetchedAt < CACHE_TTL_MS) {
    return cachedModels.data;
  }

  try {
    const res = await fetch("https://openrouter.ai/api/v1/models", {
      headers: {
        "Content-Type": "application/json",
      },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      throw new Error(`OpenRouter models status ${res.status}`);
    }

    const json = (await res.json()) as { data?: OpenRouterModelRaw[] };
    const rawList = Array.isArray(json.data) ? json.data : [];

    const freeMap = new Map<string, FreeModelOption>();
    freeMap.set("openrouter/free", {
      id: "openrouter/free",
      name: "Auto (Roteador Gratuito)",
    });

    for (const item of rawList) {
      if (!item?.id || !isFreeOpenRouterModel(item)) continue;
      if (item.id === "openrouter/free") continue;
      freeMap.set(item.id, {
        id: item.id,
        name: item.name || item.id,
        contextLength: item.context_length,
      });
    }

    const sortedOthers = Array.from(freeMap.values())
      .filter((m) => m.id !== "openrouter/free")
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

    const result = [freeMap.get("openrouter/free")!, ...sortedOthers];
    cachedModels = { data: result, fetchedAt: now };
    return result;
  } catch (err) {
    console.error("Erro ao buscar modelos gratuitos do OpenRouter:", err);
    return cachedModels?.data ?? FALLBACK_FREE_MODELS;
  }
}
