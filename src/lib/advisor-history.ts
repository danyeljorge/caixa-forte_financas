export const HISTORY_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
export const THREADS_UPDATED_EVENT = "caixa-forte-ai-threads-updated";

export interface AdvisorActionItem {
  tool: string;
  action: string;
  summary: string;
  ok: boolean;
}

export interface ChatMessage {
  id?: string;
  role: "user" | "assistant";
  content: string;
  modelUsed?: string;
  actions?: AdvisorActionItem[];
  feedback?: "like" | "dislike" | null;
}

export interface AdvisorThread {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
}

interface StoredThreadsPayload {
  threads: AdvisorThread[];
  remaining: number | null;
}

function getStorageKey(email?: string | null): string {
  return `caixa-forte-ai-threads:${email || "default"}`;
}

export function loadAdvisorStore(email?: string | null): StoredThreadsPayload {
  if (typeof window === "undefined") {
    return { threads: [], remaining: null };
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey(email));
    if (!raw) return { threads: [], remaining: null };

    const parsed = JSON.parse(raw) as StoredThreadsPayload;
    const now = Date.now();
    const validThreads = (parsed.threads ?? [])
      .filter((t) => t.updatedAt && now - t.updatedAt <= HISTORY_TTL_MS)
      .sort((a, b) => b.updatedAt - a.updatedAt);

    if (validThreads.length !== (parsed.threads ?? []).length) {
      saveAdvisorStore(email, validThreads, parsed.remaining ?? null, false);
    }

    return {
      threads: validThreads,
      remaining: typeof parsed.remaining === "number" ? parsed.remaining : null,
    };
  } catch {
    return { threads: [], remaining: null };
  }
}

export function saveAdvisorStore(
  email: string | null | undefined,
  threads: AdvisorThread[],
  remaining: number | null,
  notify = true
) {
  if (typeof window === "undefined") return;
  const payload: StoredThreadsPayload = { threads, remaining };
  window.localStorage.setItem(getStorageKey(email), JSON.stringify(payload));
  if (notify) {
    window.dispatchEvent(new Event(THREADS_UPDATED_EVENT));
  }
}

export function deleteAdvisorThread(
  email: string | null | undefined,
  threadId: string
) {
  const store = loadAdvisorStore(email);
  const next = store.threads.filter((t) => t.id !== threadId);
  saveAdvisorStore(email, next, store.remaining, true);
}

export function buildThreadTitle(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, " ");
  return clean.length > 36 ? `${clean.slice(0, 36)}…` : clean;
}
