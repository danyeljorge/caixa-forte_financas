"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowUpIcon,
  Bot,
  CheckIcon,
  ChevronDownIcon,
  CircleCheckIcon,
  Clock,
  CopyIcon,
  CpuIcon,
  ExternalLink,
  LoaderCircleIcon,
  MessageCircleDashedIcon,
  PencilIcon,
  PlusIcon,
  RefreshCcwIcon,
  RotateCwIcon,
  SearchIcon,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDownIcon,
  ThumbsUpIcon,
  Unlink,
} from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { Markdown } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  Message,
  MessageContent,
  MessageFooter,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import {
  type AdvisorThread,
  type ChatMessage,
  THREADS_UPDATED_EVENT,
  buildThreadTitle,
  loadAdvisorStore,
  saveAdvisorStore,
} from "@/lib/advisor-history";
import { invalidateCache } from "@/lib/client-cache";
import { cn } from "@/lib/utils";

interface FreeModelOption {
  id: string;
  name: string;
  contextLength?: number;
  isFree?: boolean;
  pricePerMillion?: number;
}

const QUICK_PROMPTS = [
  "Analisar meu mês",
  "O que priorizar se apertar o orçamento?",
  "Vale a pena quitar dívida ou investir?",
];

const DEFAULT_MODEL: FreeModelOption = {
  id: "deepseek/deepseek-v4.1-flash-1214",
  name: "DeepSeek: DeepSeek V4.1 Flash 1214",
};

const MODEL_STORAGE_KEY = "caixa-forte-ai-selected-model";

function formatShortModelName(modelIdOrName: string): string {
  if (modelIdOrName === "openrouter/free") return "Auto (Gratuito)";
  return modelIdOrName
    .replace(/:free$/i, "")
    .replace(/\s*\(free\)\s*$/i, "")
    .split("/")
    .pop() || modelIdOrName;
}

function ConsultorContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status: sessionStatus } = useSession();

  const chatParam = searchParams.get("chat");
  const newParam = searchParams.get("new");

  const [prompt, setPrompt] = React.useState("");
  const [threadId, setThreadId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [remaining, setRemaining] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = React.useState<number | null>(null);

  // Seletor de modelos do OpenRouter
  const [freeModels, setFreeModels] = React.useState<FreeModelOption[]>([
    DEFAULT_MODEL,
  ]);
  const [selectedModel, setSelectedModel] =
    React.useState<string>(DEFAULT_MODEL.id);
  const [modelsLoading, setModelsLoading] = React.useState(false);
  const [modelSearch, setModelSearch] = React.useState("");

  // Integração Telegram
  const [telegramOpen, setTelegramOpen] = React.useState(false);
  const [telegramPromptOpen, setTelegramPromptOpen] = React.useState(false);
  const [telegramLoading, setTelegramLoading] = React.useState(false);
  const [telegramStatus, setTelegramStatus] = React.useState<{
    linked: boolean;
    botUsername: string | null;
    activeCode: string | null;
    expiresAt: string | null;
  } | null>(null);
  const [telegramError, setTelegramError] = React.useState<string | null>(null);
  const [codeCopied, setCodeCopied] = React.useState(false);

  const telegramPromptKey = React.useMemo(() => {
    const email = session?.user?.email?.trim().toLowerCase() || "anon";
    return `caixa-forte-telegram-prompt-seen:${email}`;
  }, [session?.user?.email]);

  const formRef = React.useRef<HTMLFormElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const fetchTelegramStatus = React.useCallback(async () => {
    setTelegramLoading(true);
    setTelegramError(null);
    try {
      const res = await fetch("/api/telegram/link");
      const json = await res.json();
      if (!res.ok) {
        setTelegramError(json.error || "Erro ao consultar Telegram.");
        return null;
      }
      setTelegramStatus(json);
      return json as {
        linked: boolean;
        botUsername: string | null;
        activeCode: string | null;
        expiresAt: string | null;
      };
    } catch {
      setTelegramError("Falha ao consultar vínculo do Telegram.");
      return null;
    } finally {
      setTelegramLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (sessionStatus !== "authenticated") return;
    let active = true;
    void (async () => {
      const status = await fetchTelegramStatus();
      if (!active || !status || status.linked) return;
      if (
        typeof window !== "undefined" &&
        !window.localStorage.getItem(telegramPromptKey)
      ) {
        setTelegramPromptOpen(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [sessionStatus, fetchTelegramStatus, telegramPromptKey]);

  function dismissTelegramPrompt() {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(telegramPromptKey, "1");
    }
    setTelegramPromptOpen(false);
  }

  async function handleLinkTelegramNow() {
    dismissTelegramPrompt();
    setTelegramOpen(true);
    if (!telegramStatus?.activeCode) {
      await handleGenerateTelegramCode();
    }
  }

  async function handleGenerateTelegramCode() {
    setTelegramLoading(true);
    setTelegramError(null);
    try {
      const res = await fetch("/api/telegram/link", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setTelegramError(json.error || "Erro ao gerar código.");
        return;
      }
      setTelegramStatus((prev) => ({
        linked: prev?.linked ?? false,
        botUsername: json.botUsername ?? prev?.botUsername ?? null,
        activeCode: json.code,
        expiresAt: json.expiresAt,
      }));
    } catch {
      setTelegramError("Falha ao gerar código de vínculo.");
    } finally {
      setTelegramLoading(false);
    }
  }

  async function handleUnlinkTelegram() {
    setTelegramLoading(true);
    setTelegramError(null);
    try {
      const res = await fetch("/api/telegram/link", { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setTelegramError(json.error || "Erro ao desvincular.");
        return;
      }
      setTelegramStatus((prev) => ({
        linked: false,
        botUsername: prev?.botUsername ?? null,
        activeCode: null,
        expiresAt: null,
      }));
    } catch {
      setTelegramError("Falha ao desvincular Telegram.");
    } finally {
      setTelegramLoading(false);
    }
  }

  // Carrega modelo salvo (evita ficar preso no roteador gratuito antigo)
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(MODEL_STORAGE_KEY);
    if (saved && saved !== "openrouter/free") setSelectedModel(saved);
  }, []);

  // Busca modelos gratuitos da API do OpenRouter
  React.useEffect(() => {
    let active = true;
    async function loadFreeModels() {
      setModelsLoading(true);
      try {
        const res = await fetch("/api/ai/models");
        if (!res.ok) return;
        const json = (await res.json()) as { models?: FreeModelOption[] };
        if (active && Array.isArray(json.models) && json.models.length > 0) {
          setFreeModels(json.models);
        }
      } catch {
        // Mantém fallback silenciosamente
      } finally {
        if (active) setModelsLoading(false);
      }
    }
    loadFreeModels();
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (copiedIndex === null) return;
    const timeout = setTimeout(() => setCopiedIndex(null), 2000);
    return () => clearTimeout(timeout);
  }, [copiedIndex]);

  const syncFromStore = React.useCallback(() => {
    const store = loadAdvisorStore(session?.user?.email);
    setRemaining(store.remaining);

    if (newParam) {
      setThreadId(null);
      setMessages([]);
      setError(null);
      return;
    }

    if (chatParam) {
      const found = store.threads.find((t) => t.id === chatParam);
      if (found) {
        setThreadId(found.id);
        setMessages(found.messages);
        setError(null);
        return;
      }
    }

    if (store.threads.length > 0 && !chatParam) {
      const latest = store.threads[0];
      setThreadId(latest.id);
      setMessages(latest.messages);
    } else {
      setThreadId(null);
      setMessages([]);
    }
  }, [session?.user?.email, chatParam, newParam]);

  React.useEffect(() => {
    syncFromStore();
  }, [syncFromStore]);

  function handleSelectModel(modelId: string) {
    setSelectedModel(modelId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(MODEL_STORAGE_KEY, modelId);
    }
    setModelSearch("");
  }

  function startNewChat() {
    setThreadId(null);
    setMessages([]);
    setError(null);
    setPrompt("");
    router.push(`/consultor?new=${Date.now()}`);
  }

  function persistMessages(
    activeId: string,
    fullMessages: ChatMessage[],
    nextRemaining: number | null,
    firstQuestionForTitle?: string
  ) {
    const store = loadAdvisorStore(session?.user?.email);
    const existingIdx = store.threads.findIndex((t) => t.id === activeId);
    const fallbackTitle =
      firstQuestionForTitle ||
      fullMessages.find((m) => m.role === "user")?.content ||
      "Consulta Financeira";

    const updatedThread: AdvisorThread = {
      id: activeId,
      title:
        existingIdx >= 0
          ? store.threads[existingIdx].title
          : buildThreadTitle(fallbackTitle),
      messages: fullMessages,
      updatedAt: Date.now(),
    };

    const nextThreads =
      existingIdx >= 0
        ? store.threads.map((t, i) => (i === existingIdx ? updatedThread : t))
        : [updatedThread, ...store.threads];

    saveAdvisorStore(session?.user?.email, nextThreads, nextRemaining, true);
    window.history.replaceState(null, "", `/consultor?chat=${activeId}`);
    window.dispatchEvent(new Event(THREADS_UPDATED_EVENT));
  }

  async function askAdvisor(
    question: string,
    overrideBaseMessages?: ChatMessage[]
  ) {
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    setError(null);
    setLoading(true);

    const baseMessages = overrideBaseMessages ?? messages;
    const nextMessages: ChatMessage[] = [
      ...baseMessages,
      { id: `u_${Date.now()}`, role: "user", content: trimmed },
    ];
    setMessages(nextMessages);
    setPrompt("");

    const activeId =
      threadId ?? `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const historyPayload = baseMessages.slice(-8).map((m) => ({
      role: m.role,
      content: m.content.slice(0, 3500),
    }));

    try {
      const res = await fetch("/api/ai/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: trimmed,
          model: selectedModel,
          history: historyPayload,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Erro ao consultar IA.");
        return;
      }

      const nextRemaining =
        typeof json.remainingToday === "number" ? json.remainingToday : remaining;
      if (typeof json.remainingToday === "number") {
        setRemaining(json.remainingToday);
      }

      const actionsPerformed = Array.isArray(json.actionsPerformed)
        ? json.actionsPerformed
        : [];

      if (
        actionsPerformed.some(
          (a: { ok?: boolean; action?: string }) =>
            a.ok && a.action !== "list" && a.action !== "get_settings" && a.action !== "list_scenarios"
        )
      ) {
        invalidateCache();
      }

      const fullMessages: ChatMessage[] = [
        ...nextMessages,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          content: json.answer,
          modelUsed: json.modelUsed || selectedModel,
          actions: actionsPerformed,
          feedback: null,
        },
      ];
      setMessages(fullMessages);
      setThreadId(activeId);
      persistMessages(activeId, fullMessages, nextRemaining, trimmed);
    } catch {
      setError("Falha de conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  }

  function handleCopy(content: string, index: number) {
    navigator.clipboard.writeText(content);
    setCopiedIndex(index);
  }

  function handleFeedback(index: number, value: "like" | "dislike") {
    const next = messages.map((m, idx) =>
      idx === index
        ? { ...m, feedback: m.feedback === value ? null : value }
        : m
    );
    setMessages(next);
    if (threadId) {
      persistMessages(threadId, next, remaining);
    }
  }

  function handleEditUserMessage(content: string) {
    setPrompt(content);
    textareaRef.current?.focus();
  }

  function handleRetryAssistant(assistantIndex: number) {
    if (loading) return;
    // Encontra a pergunta do usuário imediatamente anterior
    let userIndex = assistantIndex - 1;
    while (userIndex >= 0 && messages[userIndex].role !== "user") {
      userIndex--;
    }
    if (userIndex < 0) return;
    const question = messages[userIndex].content;
    const baseBeforeUser = messages.slice(0, userIndex);
    void askAdvisor(question, baseBeforeUser);
  }

  const activeModelObj =
    freeModels.find((m) => m.id === selectedModel) ?? DEFAULT_MODEL;

  const filteredModels = React.useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return freeModels;
    return freeModels.filter(
      (m) =>
        m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)
    );
  }, [freeModels, modelSearch]);

  const canSend = prompt.trim().length > 0 && !loading;

  return (
    <div className="space-y-4">
      {/* Cabeçalho da página */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-headline text-2xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-[28px]">
            Consultor Financeiro IA
          </h1>
          <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B] sm:text-sm">
            Análise inteligente com base nos seus números reais (dados pessoais anonimizados)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default" className="gap-1">
            <ShieldCheck className="h-3 w-3" /> Dados Sanitizados
          </Badge>
          <Badge variant="outline" className="gap-1">
            <Clock className="h-3 w-3" /> Histórico 24h
          </Badge>
          {remaining !== null && (
            <Badge variant="outline">{remaining} consultas restantes hoje</Badge>
          )}
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 rounded-full px-3 text-xs"
              onClick={() => {
                setTelegramOpen(true);
                void fetchTelegramStatus();
              }}
            >
              <Send className="h-3 w-3 text-[#AC3400] dark:text-[#FFB59D]" />
              Telegram
            </Button>
            {telegramStatus && !telegramStatus.linked && (
              <button
                type="button"
                onClick={() => {
                  setTelegramOpen(true);
                  void fetchTelegramStatus();
                }}
                className="text-[11px] font-medium text-[#AC3400] hover:underline dark:text-[#FFB59D]"
              >
                Clique aqui para vincular
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Componente de Chat */}
      <MessageScrollerProvider>
        <Card className="flex h-[calc(100vh-14.5rem)] min-h-[520px] flex-col overflow-hidden">
          {/* Topbar do Chat */}
          <div className="flex items-center justify-between gap-3 border-b border-[#D1C4C1]/50 px-5 py-3.5 dark:border-[#4E4543]/50 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFEDE8] text-[#AC3400] dark:bg-[#B43700]/30 dark:text-[#FFB59D]">
                <Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-headline text-sm font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                  {messages.length > 0
                    ? buildThreadTitle(
                        messages.find((m) => m.role === "user")?.content ||
                          "Consulta Financeira"
                      )
                    : "Nova Consulta"}
                </div>
                <div className="truncate text-xs text-[#4E4543] dark:text-[#9A8E8B]">
                  Assistente Caixa Forte • Modelos OpenRouter
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Nova consulta"
                      onClick={startNewChat}
                      disabled={loading}
                    >
                      <RotateCwIcon className="h-4 w-4" />
                    </Button>
                  }
                />
                <TooltipContent>
                  <p>Nova consulta</p>
                </TooltipContent>
              </Tooltip>
            </div>
          </div>

          {/* Área de Mensagens */}
          <div className="min-h-0 flex-1">
            {messages.length === 0 && !loading ? (
              <Empty className="h-full">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <MessageCircleDashedIcon />
                  </EmptyMedia>
                  <EmptyTitle>Como posso ajudar nas suas finanças?</EmptyTitle>
                  <EmptyDescription>
                    Analiso seu orçamento mensal, contas, dívidas e investimentos
                    com segurança. Escolha uma sugestão ou digite abaixo.
                  </EmptyDescription>
                </EmptyHeader>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {QUICK_PROMPTS.map((q) => (
                    <Button
                      key={q}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={loading}
                      onClick={() => askAdvisor(q)}
                      className="text-xs"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#AC3400] dark:text-[#FFB59D]" />
                      {q}
                    </Button>
                  ))}
                </div>
              </Empty>
            ) : (
              <MessageScroller>
                <MessageScrollerViewport>
                  <MessageScrollerContent
                    aria-busy={loading}
                    className="gap-6 px-4 py-5 sm:px-6"
                  >
                    {messages.map((msg, idx) => {
                      if (msg.role === "user") {
                        return (
                          <MessageScrollerItem
                            key={msg.id ?? `u-${idx}`}
                            messageId={msg.id}
                            scrollAnchor
                          >
                            <Message align="end">
                              <MessageContent className="gap-1.5">
                                <Bubble align="end" variant="muted">
                                  <BubbleContent>{msg.content}</BubbleContent>
                                </Bubble>
                                <MessageFooter>
                                  <MessageAction
                                    label={
                                      copiedIndex === idx
                                        ? "Copiado"
                                        : "Copiar"
                                    }
                                    onClick={() => handleCopy(msg.content, idx)}
                                  >
                                    {copiedIndex === idx ? (
                                      <CheckIcon />
                                    ) : (
                                      <CopyIcon />
                                    )}
                                  </MessageAction>
                                  <MessageAction
                                    label="Editar"
                                    onClick={() =>
                                      handleEditUserMessage(msg.content)
                                    }
                                  >
                                    <PencilIcon />
                                  </MessageAction>
                                </MessageFooter>
                              </MessageContent>
                            </Message>
                          </MessageScrollerItem>
                        );
                      }

                      return (
                        <MessageScrollerItem
                          key={msg.id ?? `a-${idx}`}
                          messageId={msg.id}
                        >
                          <Message>
                            <MessageContent className="gap-2.5">
                              {msg.modelUsed && (
                                <Trace>
                                  <TraceCollapsible>
                                    <TraceCollapsibleTrigger>
                                      <TraceLine>
                                        <TraceIcon>
                                          <CircleCheckIcon />
                                        </TraceIcon>
                                        <TraceTitle>
                                          Analisado com{" "}
                                          {formatShortModelName(msg.modelUsed)}
                                          {msg.actions && msg.actions.length > 0
                                            ? ` • ${msg.actions.length} ${
                                                msg.actions.length === 1
                                                  ? "ação executada"
                                                  : "ações executadas"
                                              }`
                                            : ""}
                                        </TraceTitle>
                                      </TraceLine>
                                    </TraceCollapsibleTrigger>
                                    <TraceCollapsibleContent>
                                      <div>
                                        Contexto financeiro mensal sanitizado
                                        processado via OpenRouter ({msg.modelUsed}
                                        ).
                                      </div>
                                      {msg.actions && msg.actions.length > 0 && (
                                        <ul className="mt-1.5 space-y-1 text-xs">
                                          {msg.actions.map((act, actIdx) => (
                                            <li key={actIdx}>
                                              {act.ok ? "✓" : "✕"} {act.summary}
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                    </TraceCollapsibleContent>
                                  </TraceCollapsible>
                                </Trace>
                              )}

                              <Markdown>{msg.content}</Markdown>

                              <MessageFooter className="px-0">
                                <MessageAction
                                  label={
                                    copiedIndex === idx ? "Copiado" : "Copiar"
                                  }
                                  onClick={() => handleCopy(msg.content, idx)}
                                >
                                  {copiedIndex === idx ? (
                                    <CheckIcon />
                                  ) : (
                                    <CopyIcon />
                                  )}
                                </MessageAction>
                                <MessageAction
                                  label="Boa resposta"
                                  aria-pressed={msg.feedback === "like"}
                                  onClick={() => handleFeedback(idx, "like")}
                                >
                                  <ThumbsUpIcon
                                    className={
                                      msg.feedback === "like"
                                        ? "fill-current text-[#0E7C5B]"
                                        : undefined
                                    }
                                  />
                                </MessageAction>
                                <MessageAction
                                  label="Resposta ruim"
                                  aria-pressed={msg.feedback === "dislike"}
                                  onClick={() => handleFeedback(idx, "dislike")}
                                >
                                  <ThumbsDownIcon
                                    className={
                                      msg.feedback === "dislike"
                                        ? "fill-current text-[#BA1A1A]"
                                        : undefined
                                    }
                                  />
                                </MessageAction>
                                <MessageAction
                                  label="Tentar novamente"
                                  disabled={loading}
                                  onClick={() => handleRetryAssistant(idx)}
                                >
                                  <RefreshCcwIcon />
                                </MessageAction>
                              </MessageFooter>
                            </MessageContent>
                          </Message>
                        </MessageScrollerItem>
                      );
                    })}

                    {loading && (
                      <MessageScrollerItem>
                        <Message>
                          <MessageContent>
                            <Trace>
                              <TraceLine status="running">
                                <TraceIcon>
                                  <LoaderCircleIcon className="animate-spin" />
                                </TraceIcon>
                                <TraceTitle>
                                  Consultando{" "}
                                  {formatShortModelName(selectedModel)}...
                                </TraceTitle>
                              </TraceLine>
                            </Trace>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    )}

                    {error && (
                      <div className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] px-3.5 py-2.5 text-xs font-medium text-[#93000A] dark:border-[#FFB4AB]/30 dark:bg-[#93000A]/30 dark:text-[#FFB4AB]">
                        {error}
                      </div>
                    )}
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton />
              </MessageScroller>
            )}
          </div>

          {/* Composer / InputGroup */}
          <div className="border-t border-[#D1C4C1]/40 p-4 dark:border-[#4E4543]/40 sm:px-6">
            <form
              ref={formRef}
              onSubmit={(e) => {
                e.preventDefault();
                void askAdvisor(prompt);
              }}
              className="w-full"
            >
              <InputGroup>
                <InputGroupTextarea
                  ref={textareaRef}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Pergunte sobre seu orçamento, dívidas ou investimentos..."
                  aria-label="Mensagem para o consultor IA"
                  disabled={loading}
                  className="min-h-12"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      if (canSend) {
                        formRef.current?.requestSubmit();
                      }
                    }
                  }}
                />
                <InputGroupAddon align="block-end">
                  {/* Menu de Sugestões Rápidas */}
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <InputGroupButton
                          aria-label="Sugestões rápidas"
                          type="button"
                          size="icon-sm"
                          variant="outline"
                          disabled={loading}
                        >
                          <PlusIcon />
                        </InputGroupButton>
                      }
                    />
                    <DropdownMenuContent
                      align="start"
                      side="top"
                      className="w-64"
                    >
                      <DropdownMenuLabel>Perguntas rápidas</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {QUICK_PROMPTS.map((q) => (
                        <DropdownMenuItem
                          key={q}
                          onClick={() => void askAdvisor(q)}
                        >
                          <Sparkles className="text-[#AC3400] dark:text-[#FFB59D]" />
                          <span className="truncate">{q}</span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Seletor somente de modelos gratuitos do OpenRouter */}
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={loading}
                          className="h-7 max-w-[220px] gap-1.5 rounded-full px-2.5 text-[11px] font-medium"
                        >
                          <CpuIcon className="h-3 w-3 shrink-0 text-[#0E7C5B] dark:text-[#6EE7B7]" />
                          <span className="truncate">
                            {formatShortModelName(activeModelObj.name)}
                          </span>
                          <ChevronDownIcon className="h-3 w-3 shrink-0 opacity-60" />
                        </Button>
                      }
                    />
                    <DropdownMenuContent
                      align="start"
                      side="top"
                      className="w-72 p-2"
                    >
                      <div className="mb-1.5 flex items-center justify-between px-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7F7572] dark:text-[#9A8E8B]">
                          Modelos OpenRouter (Mais Baratos)
                        </span>
                        {modelsLoading && (
                          <LoaderCircleIcon className="h-3 w-3 animate-spin text-[#0E7C5B]" />
                        )}
                      </div>
                      <div className="relative mb-1.5">
                        <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7F7572]" />
                        <input
                          type="text"
                          value={modelSearch}
                          onChange={(e) => setModelSearch(e.target.value)}
                          placeholder="Buscar modelo..."
                          className="h-8 w-full rounded-lg border border-[#D1C4C1]/80 bg-[#FAF9F5] pl-8 pr-2.5 text-xs text-[#1B1C1A] placeholder:text-[#7F7572] focus:border-[#0E7C5B] focus:outline-none dark:border-[#4E4543] dark:bg-[#121412] dark:text-[#E3E2DF]"
                        />
                      </div>
                      <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
                        {filteredModels.length === 0 ? (
                          <div className="px-2 py-3 text-center text-xs text-[#7F7572]">
                            Nenhum modelo encontrado.
                          </div>
                        ) : (
                          filteredModels.map((model) => {
                            const isSelected = model.id === selectedModel;
                            return (
                              <DropdownMenuItem
                                key={model.id}
                                onClick={() => handleSelectModel(model.id)}
                                className={cn(
                                  "justify-between",
                                  isSelected &&
                                    "bg-[#E3F5EE]/70 text-[#084C37] dark:bg-[#0E7C5B]/20 dark:text-[#6EE7B7]"
                                )}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-medium">
                                    {model.name}
                                  </div>
                                  <div className="truncate font-mono text-[10px] opacity-65">
                                    {model.id}
                                    {model.isFree
                                      ? " • Grátis"
                                      : model.pricePerMillion !== undefined
                                      ? ` • ~$${model.pricePerMillion.toFixed(2)}/1M`
                                      : ""}
                                  </div>
                                </div>
                                {isSelected && (
                                  <CheckIcon className="h-3.5 w-3.5 shrink-0" />
                                )}
                              </DropdownMenuItem>
                            );
                          })
                        )}
                      </div>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <InputGroupButton
                    type="submit"
                    variant="default"
                    size="icon-sm"
                    disabled={!canSend}
                    className="ml-auto rounded-full"
                    aria-label="Enviar mensagem"
                  >
                    <ArrowUpIcon />
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </form>
          </div>
        </Card>
      </MessageScrollerProvider>

      <Dialog
        open={telegramPromptOpen}
        onClose={dismissTelegramPrompt}
        title="Vincular Consultor IA ao Telegram"
        description="Deseja vincular o seu Consultor de IA ao Telegram?"
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[#4E4543] dark:text-[#9A8E8B]">
            Ao vincular seu Telegram, você pode registrar gastos, consultar
            contas e conversar com o Consultor de IA diretamente pelo chat do
            bot.
          </p>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={dismissTelegramPrompt}
              className="text-xs"
            >
              Vincular depois
            </Button>
            <Button
              type="button"
              onClick={() => void handleLinkTelegramNow()}
              className="gap-1.5 text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              Vincular agora
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={telegramOpen}
        onClose={() => setTelegramOpen(false)}
        title="Consultor IA no Telegram"
        description="Vincule seu Telegram para cadastrar, editar, deletar e consultar suas finanças direto pelo chat do bot."
      >
        <div className="space-y-4">
          {telegramError && (
            <div className="rounded-xl border border-[#B3261E]/30 bg-[#FDECEC] px-3 py-2 text-xs text-[#B3261E] dark:border-[#E57373]/30 dark:bg-[#4A1C1C]/40 dark:text-[#FFB4AB]">
              {telegramError}
            </div>
          )}

          {telegramLoading && !telegramStatus ? (
            <div className="flex items-center gap-2 py-4 text-sm text-[#4E4543] dark:text-[#9A8E8B]">
              <LoaderCircleIcon className="h-4 w-4 animate-spin" />
              Verificando vínculo...
            </div>
          ) : telegramStatus?.linked ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-2xl border border-[#0E7C5B]/30 bg-[#E6F4EF] px-4 py-3 text-sm text-[#0E7C5B] dark:border-[#0E7C5B]/40 dark:bg-[#0E7C5B]/15 dark:text-[#7AD9B9]">
                <span className="font-medium">Telegram vinculado</span>
                <CircleCheckIcon className="h-4 w-4" />
              </div>
              <p className="text-xs text-[#4E4543] dark:text-[#9A8E8B]">
                Você já pode enviar comandos como{" "}
                <span className="font-medium">&quot;Gastei 40 no mercado&quot;</span>{" "}
                ou{" "}
                <span className="font-medium">&quot;Quais contas estão pendentes?&quot;</span>{" "}
                direto para o bot
                {telegramStatus.botUsername ? (
                  <>
                    {" "}
                    (
                    <a
                      href={`https://t.me/${telegramStatus.botUsername}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#AC3400] underline underline-offset-2 dark:text-[#FFB59D]"
                    >
                      @{telegramStatus.botUsername}
                    </a>
                    )
                  </>
                ) : (
                  ""
                )}
                .
              </p>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                {telegramStatus.botUsername && (
                  <a
                    href={`https://t.me/${telegramStatus.botUsername}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D1C4C1] px-3 py-1.5 text-xs font-medium text-[#1B1C1A] transition-colors hover:bg-[#FAF7F5] dark:border-[#4E4543] dark:text-[#E3E2DF] dark:hover:bg-[#252322]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir bot no Telegram
                  </a>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleUnlinkTelegram}
                  disabled={telegramLoading}
                  className="gap-1.5 text-xs text-[#B3261E] hover:text-[#B3261E]"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  Desvincular Telegram
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <ol className="list-decimal space-y-1.5 pl-4 text-xs text-[#4E4543] dark:text-[#9A8E8B]">
                <li>
                  Gere um código de vínculo abaixo (válido por 15 minutos).
                </li>
                <li>
                  Abra o bot do Caixa Forte no Telegram
                  {telegramStatus?.botUsername ? (
                    <>
                      {" "}
                      (
                      <a
                        href={`https://t.me/${telegramStatus.botUsername}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[#AC3400] underline underline-offset-2 dark:text-[#FFB59D]"
                      >
                        @{telegramStatus.botUsername}
                      </a>
                      )
                    </>
                  ) : (
                    ""
                  )}
                  .
                </li>
                <li>
                  Envie o comando{" "}
                  <code className="rounded bg-[#F0ECEA] px-1.5 py-0.5 font-mono text-[#1B1C1A] dark:bg-[#2F2C2B] dark:text-[#E3E2DF]">
                    /vincular CODIGO
                  </code>
                  .
                </li>
              </ol>

              {telegramStatus?.activeCode ? (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#D1C4C1] bg-[#FAF7F5] px-4 py-3 dark:border-[#4E4543] dark:bg-[#252322]">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-[#7F7572]">
                      Comando para enviar no Telegram
                    </div>
                    <div className="mt-0.5 font-mono text-base font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
                      /vincular {telegramStatus.activeCode}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `/vincular ${telegramStatus.activeCode}`
                      );
                      setCodeCopied(true);
                      setTimeout(() => setCodeCopied(false), 2000);
                    }}
                  >
                    {codeCopied ? (
                      <>
                        <CheckIcon className="h-3.5 w-3.5" /> Copiado
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-3.5 w-3.5" /> Copiar
                      </>
                    )}
                  </Button>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-2">
                {telegramStatus?.botUsername && (
                  <a
                    href={`https://t.me/${telegramStatus.botUsername}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#D1C4C1] px-4 text-xs font-medium text-[#1B1C1A] transition-colors hover:bg-[#FAF7F5] dark:border-[#4E4543] dark:text-[#E3E2DF] dark:hover:bg-[#252322]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Ir para @{telegramStatus.botUsername}
                  </a>
                )}
                <Button
                  type="button"
                  onClick={handleGenerateTelegramCode}
                  disabled={telegramLoading}
                  className="gap-1.5 text-xs"
                >
                  {telegramLoading ? (
                    <LoaderCircleIcon className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {telegramStatus?.activeCode
                    ? "Gerar novo código"
                    : "Gerar código de vínculo"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </Dialog>
    </div>
  );
}

function MessageAction({
  label,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            {...props}
          >
            {children}
          </Button>
        }
      />
      <TooltipContent>
        <p>{label}</p>
      </TooltipContent>
    </Tooltip>
  );
}

export default function ConsultorPage() {
  return (
    <AppShell>
      <React.Suspense
        fallback={
          <div className="py-12 text-center text-sm text-[#7F7572]">
            Carregando consultor...
          </div>
        }
      >
        <ConsultorContent />
      </React.Suspense>
    </AppShell>
  );
}
