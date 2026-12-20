export interface FreeModelOption {
  id: string;
  name: string;
  contextLength?: number;
  isFree?: boolean;
  pricePerMillion?: number;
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
let cachedAllModels: { data: FreeModelOption[]; fetchedAt: number } | null = null;
let cachedFreeModels: { data: FreeModelOption[]; fetchedAt: number } | null = null;

const POPULAR_PAID_ORDER = [
  "deepseek/deepseek-chat",
  "deepseek/deepseek-r1",
  "openai/gpt-4o-mini",
  "openai/gpt-4.1-mini",
  "google/gemini-2.5-flash",
  "google/gemini-2.5-pro",
  "anthropic/claude-3.5-haiku",
  "anthropic/claude-sonnet-4",
];

const FALLBACK_MODELS: FreeModelOption[] = [
  { id: "openrouter/free", name: "Auto (Roteador Gratuito)", isFree: true },
  { id: "deepseek/deepseek-chat", name: "DeepSeek: DeepSeek V3 (Pago)", isFree: false },
  { id: "openai/gpt-4o-mini", name: "OpenAI: GPT-4o mini (Pago)", isFree: false },
  { id: "google/gemini-2.5-flash", name: "Google: Gemini 2.5 Flash (Pago)", isFree: false },
  { id: "anthropic/claude-3.5-haiku", name: "Anthropic: Claude 3.5 Haiku (Pago)", isFree: false },
  { id: "google/gemma-4-31b-it:free", name: "Google: Gemma 4 31B (free)", isFree: true },
  { id: "nvidia/nemotron-3.5-lightning:free", name: "NVIDIA: Nemotron 3.5 Lightning (free)", isFree: true },
];

export function isTextChatOpenRouterModel(model: OpenRouterModelRaw): boolean {
  const outMods = model.architecture?.output_modalities;
  const modality = model.architecture?.modality;
  return (
    (Array.isArray(outMods)
      ? outMods.includes("text") && !outMods.includes("audio") && !outMods.includes("image")
      : true) && (modality ? modality.endsWith("->text") : true)
  );
}

export function isFreeOpenRouterModel(model: OpenRouterModelRaw): boolean {
  if (!isTextChatOpenRouterModel(model)) return false;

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

export async function getAllOpenRouterModels(): Promise<FreeModelOption[]> {
  const now = Date.now();
  if (cachedAllModels && now - cachedAllModels.fetchedAt < CACHE_TTL_MS) {
    return cachedAllModels.data;
  }

  try {
    const res = await fetch("https://openrouter.ai/api/v1/models", {
      headers: { "Content-Type": "application/json" },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      throw new Error(`OpenRouter models status ${res.status}`);
    }

    const json = (await res.json()) as { data?: OpenRouterModelRaw[] };
    const rawList = Array.isArray(json.data) ? json.data : [];

    const map = new Map<string, FreeModelOption>();
    map.set("openrouter/free", {
      id: "openrouter/free",
      name: "Auto (Roteador Gratuito)",
      isFree: true,
    });

    for (const item of rawList) {
      if (!item?.id || item.id === "openrouter/free" || item.id.startsWith("~")) {
        continue;
      }
      if (!isTextChatOpenRouterModel(item)) continue;
      const isFree = isFreeOpenRouterModel(item);
      const promptPrice = Number(item.pricing?.prompt ?? 0);
      const completionPrice = Number(item.pricing?.completion ?? 0);
      if (promptPrice < 0 || completionPrice < 0) continue;
      const combinedPerMillion =
        Number.isFinite(promptPrice) && Number.isFinite(completionPrice)
          ? Math.round((promptPrice + completionPrice) * 1_000_000 * 100) / 100
          : undefined;
      map.set(item.id, {
        id: item.id,
        name: item.name || item.id,
        contextLength: item.context_length,
        isFree,
        pricePerMillion: isFree ? 0 : combinedPerMillion,
      });
    }

    const popularIdx = new Map(POPULAR_PAID_ORDER.map((id, idx) => [id, idx]));
    const others = Array.from(map.values())
      .filter((m) => m.id !== "openrouter/free")
      .sort((a, b) => {
        // Paid models sorted cheapest-first at the top, then popular, then free
        if (Boolean(a.isFree) !== Boolean(b.isFree)) return a.isFree ? 1 : -1;
        if (!a.isFree && !b.isFree) {
          const pa = a.pricePerMillion ?? Number.POSITIVE_INFINITY;
          const pb = b.pricePerMillion ?? Number.POSITIVE_INFINITY;
          if (pa !== pb) return pa - pb;
        }
        const popA = popularIdx.get(a.id);
        const popB = popularIdx.get(b.id);
        if (popA !== undefined && popB !== undefined) return popA - popB;
        return a.name.localeCompare(b.name, "pt-BR");
      });

    const result = [map.get("openrouter/free")!, ...others];
    cachedAllModels = { data: result, fetchedAt: now };
    return result;
  } catch (err) {
    console.error("Erro ao buscar modelos do OpenRouter:", err);
    return cachedAllModels?.data ?? FALLBACK_MODELS;
  }
}

export async function getFreeOpenRouterModels(): Promise<FreeModelOption[]> {
  const now = Date.now();
  if (cachedFreeModels && now - cachedFreeModels.fetchedAt < CACHE_TTL_MS) {
    return cachedFreeModels.data;
  }
  const all = await getAllOpenRouterModels();
  const freeOnly = all.filter((m) => m.isFree || m.id === "openrouter/free");
  cachedFreeModels = { data: freeOnly, fetchedAt: now };
  return freeOnly;
}
