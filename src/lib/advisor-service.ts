import { prisma } from "@/lib/prisma";
import { getMonthlyDashboardData } from "@/lib/finance";
import { getCreditCardsOverview } from "@/lib/credit-cards";
import { getGoalsOverview } from "@/lib/goals";
import { getPlanningProjection } from "@/lib/planning";
import { FINANCIAL_ADVISOR_SYSTEM_PROMPT } from "@/lib/advisor-prompt";
import { ADVISOR_TOOLS, executeAdvisorTool } from "@/lib/advisor-tools";
import { getCurrentReferenceMonth } from "@/lib/utils";
import {
  getAllOpenRouterModels,
  getFreeOpenRouterModels,
} from "@/lib/openrouter-models";

export type AdvisorChannelType = "WEB" | "TELEGRAM";

export interface AdvisorHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface AdvisorActionLog {
  tool: string;
  action: string;
  summary: string;
  ok: boolean;
}

export interface RunAdvisorParams {
  userId: string;
  prompt: string;
  month?: string;
  model?: string;
  useTools?: boolean;
  fallbackModels?: string[];
  history?: AdvisorHistoryItem[];
  channel?: AdvisorChannelType;
}

export interface RunAdvisorResult {
  answer: string;
  remainingToday: number;
  modelUsed: string;
  actionsPerformed: AdvisorActionLog[];
}

export class AdvisorServiceError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

const MAX_DAILY_REQUESTS = Number(process.env.ADVISOR_DAILY_LIMIT || 50);
const dailyUsage = new Map<string, number>();

function checkAndIncrementRateLimit(userId: string): {
  allowed: boolean;
  remaining: number;
} {
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());

  for (const key of dailyUsage.keys()) {
    if (!key.startsWith(`${todayStr}:`)) {
      dailyUsage.delete(key);
    }
  }

  const key = `${todayStr}:${userId}`;
  const currentCount = dailyUsage.get(key) ?? 0;
  if (currentCount >= MAX_DAILY_REQUESTS) {
    return { allowed: false, remaining: 0 };
  }

  const nextCount = currentCount + 1;
  dailyUsage.set(key, nextCount);
  return { allowed: true, remaining: MAX_DAILY_REQUESTS - nextCount };
}

interface OpenRouterToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

interface OpenRouterMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: OpenRouterToolCall[];
  tool_call_id?: string;
  name?: string;
}

async function buildFinancialContext(userId: string, month: string) {
  const dashboard = await getMonthlyDashboardData(month, userId);
  const goalsOverview = await getGoalsOverview(userId).catch((err) => {
    console.warn("Aviso: falha ao carregar metas para o consultor:", err);
    return null;
  });
  const planningProjection = await getPlanningProjection(userId, 12).catch(
    (err) => {
      console.warn("Aviso: falha ao carregar planejamento para o consultor:", err);
      return null;
    }
  );

  const [incomes, bills, expenses, debts, investments, creditCardsOverview, cardPurchases, cardInstallments] = await Promise.all([
    prisma.income.findMany({
      where: {
        userId,
        OR: [{ isRecurring: true }, { referenceMonth: month }],
      },
    }),
    prisma.monthlyBill.findMany({
      where: {
        userId,
        OR: [{ isRecurring: true }, { referenceMonth: month }],
      },
      include: {
        payments: {
          where: { referenceMonth: month },
          take: 1,
        },
      },
    }),
    prisma.expense.findMany({
      where: { userId, referenceMonth: month },
    }),
    prisma.debt.findMany({
      where: { userId },
      include: {
        installments: {
          where: { isPaid: false },
          orderBy: { dueDate: "asc" },
        },
      },
    }),
    prisma.investment.findMany({
      where: { userId },
    }),
    getCreditCardsOverview(userId).catch(() => null),
    prisma.creditCardTransaction.findMany({
      where: { userId, isReversed: false, type: "PURCHASE" },
      orderBy: { occurredAt: "desc" },
      take: 40,
      select: {
        category: true,
        amount: true,
        description: true,
        isInstallment: true,
        installmentsCount: true,
      },
    }),
    prisma.creditCardInstallment.findMany({
      where: {
        userId,
        invoice: { status: { notIn: ["PAID", "CANCELLED"] } },
        transaction: { isReversed: false },
      },
      orderBy: { referenceMonth: "asc" },
      take: 40,
      select: {
        referenceMonth: true,
        installmentNumber: true,
        totalInstallments: true,
        amount: true,
        transaction: { select: { description: true } },
      },
    }),
  ]);

  const incomesSummary = incomes.reduce(
    (acc, inc) => {
      const val = Number(inc.amount);
      if (inc.isRecurring) acc.recorrente += val;
      else acc.extraordinaria += val;
      return acc;
    },
    { recorrente: 0, extraordinaria: 0 }
  );

  const billsByCategory: Record<
    string,
    { total: number; pending: number; count: number }
  > = {};
  for (const bill of bills) {
    const cat = bill.category || "Outros";
    if (!billsByCategory[cat]) {
      billsByCategory[cat] = { total: 0, pending: 0, count: 0 };
    }
    const val = Number(bill.amount);
    const isPaid = bill.payments[0]?.isPaid ?? false;
    billsByCategory[cat].total += val;
    if (!isPaid) billsByCategory[cat].pending += val;
    billsByCategory[cat].count += 1;
  }

  const expensesByCategory: Record<string, { total: number; count: number }> =
    {};
  for (const exp of expenses) {
    const cat = exp.category || "Outros";
    if (!expensesByCategory[cat]) {
      expensesByCategory[cat] = { total: 0, count: 0 };
    }
    expensesByCategory[cat].total += Number(exp.amount);
    expensesByCategory[cat].count += 1;
  }

  const sanitizedDebts = debts
    .filter((d) => d.status !== "PAID_OFF")
    .map((d, idx) => ({
      codigo: `DIV-${idx + 1}`,
      status: d.status,
      tipoAcordo: d.agreementType,
      valorOriginal: Number(d.originalAmount),
      valorAcordo: d.agreedAmount ? Number(d.agreedAmount) : null,
      parcelasRestantes: d.installments.length,
      valorParcela: d.installmentVal ? Number(d.installmentVal) : null,
    }));

  const sanitizedInvestments = investments.map((inv, idx) => ({
    codigo: `INV-${idx + 1}`,
    tipo: inv.type,
    saldoAtual: Number(inv.currentBalance),
    aporteMensal: Number(inv.monthlyDeposit),
    taxaAnualEsperadaPercentual: Number(inv.expectedAnnualRate),
    prazoMeses: inv.targetMonths,
  }));

  const todayISO = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());

  return {
    dataAtual: todayISO,
    mesReferencia: month,
    resumoMensal: {
      receitaTotal: Number(dashboard.totalIncome.toFixed(2)),
      receitaRecorrente: Number(incomesSummary.recorrente.toFixed(2)),
      receitaExtraordinaria: Number(incomesSummary.extraordinaria.toFixed(2)),
      totalObrigacoesESaidasMes: Number(dashboard.totalObligations.toFixed(2)),
      totalGastosAvulsos: Number(dashboard.totalExpenses.toFixed(2)),
      totalJaPago: Number(dashboard.totalPaid.toFixed(2)),
      saldoLivreReal: Number(dashboard.freeBalance.toFixed(2)),
      itensPendentesNoMes: dashboard.pendingCount,
    },
    contasPorCategoria: billsByCategory,
    gastosAvulsosPorCategoria: expensesByCategory,
    dividasEmAbertoOuNegociadas: sanitizedDebts,
    carteiraInvestimentos: sanitizedInvestments,
    metasFinanceiras: goalsOverview
      ? {
          resumo: goalsOverview.summary,
          conflitoOrcamento: goalsOverview.budgetDistribution.hasConflict
            ? {
                capacidadeDisponivel:
                  goalsOverview.budgetDistribution.effectiveCapacity,
                totalPlanejado: goalsOverview.budgetDistribution.totalPlanned,
                deficit: goalsOverview.budgetDistribution.deficit,
              }
            : null,
          lista: goalsOverview.goals
            .filter((g) => g.status === "IN_PROGRESS")
            .slice(0, 10)
            .map((g, idx) => ({
              codigo: `META-${idx + 1}`,
              categoria: g.category,
              prioridade: g.priority,
              valorObjetivo: g.targetAmount,
              acumulado: g.metrics.accumulatedAmount,
              restante: g.metrics.remainingAmount,
              percentualConcluido: g.metrics.completionPercent,
              aportePlanejadoMes: g.plannedMonthlyDeposit,
              aporteNecessarioMes: g.metrics.requiredMonthlyDeposit,
              situacao: g.metrics.classificationLabel,
              previsaoConclusao: g.metrics.estimatedCompletionDate
                ? g.metrics.estimatedCompletionDate.slice(0, 7)
                : null,
            })),
        }
      : null,
    planejamentoFuturo12Meses: planningProjection
      ? {
          resumo: planningProjection.base.summary,
          mesesComRiscoDeficit: planningProjection.base.months
            .filter((m) => m.isNegativeRisk)
            .map((m) => ({ mes: m.month, saldoFinal: m.finalBalance })),
          oportunidadesIdentificadas: planningProjection.base.opportunities.map(
            (o) => ({
              tipo: o.type,
              titulo: o.title,
              mes: o.month,
              valor: o.amount,
            })
          ),
          cenariosSalvosQtd: planningProjection.scenarios.length,
        }
      : null,
    cartoesDeCredito: creditCardsOverview
      ? {
          resumo: {
            ...creditCardsOverview.summary,
            comprometimentoRendaPercent:
              dashboard.totalIncome > 0
                ? Math.round(
                    (creditCardsOverview.summary.totalOpenInvoices /
                      dashboard.totalIncome) *
                      1000
                  ) / 10
                : null,
            nota: "Limite de crédito NÃO é patrimônio nem dinheiro em conta. Faturas já compõem o total de obrigações mensais sem duplicidade.",
          },
          cartoes: creditCardsOverview.cards.map((c) => ({
            nome: c.name,
            banco: c.institution,
            limiteTotal: c.metrics.totalLimit,
            limiteComprometido: c.metrics.committedAmount,
            limiteDisponivel: c.metrics.availableLimit,
            percentualUtilizacao: c.metrics.utilizationPercent,
            faturaAtual: c.metrics.currentInvoiceRemaining,
            faturasFechadas: c.metrics.closedInvoicesRemaining,
            faturasFuturas: c.metrics.futureInvoicesRemaining,
            creditoExcedente: c.metrics.excessCreditBalance,
            vencimentoDia: c.dueDay,
            fechamentoDia: c.closingDay,
          })),
          proximasFaturas: creditCardsOverview.upcomingInvoices.slice(0, 6),
          parcelamentosAtivos: cardInstallments.slice(0, 20).map((inst) => ({
            descricao: inst.transaction.description,
            parcela: `${inst.installmentNumber}/${inst.totalInstallments}`,
            mes: inst.referenceMonth,
            valor: Number(inst.amount),
          })),
          comprasRecentesPorCategoria: cardPurchases.reduce<Record<string, number>>(
            (acc, p) => {
              acc[p.category] = (acc[p.category] ?? 0) + Number(p.amount);
              return acc;
            },
            {}
          ),
          assinaturasNoCartao: bills
            .filter((b) => b.paymentMethod === "CREDIT_CARD" && b.isRecurring)
            .map((b) => ({
              titulo: b.title,
              valor: Number(b.amount),
              categoria: b.category,
            })),
        }
      : null,
  };
}

async function runModelWithTools(params: {
  apiKey: string;
  siteUrl: string;
  candidateModel: string;
  initialMessages: OpenRouterMessage[];
  userId: string;
  useTools: boolean;
}): Promise<{
  answer: string;
  modelUsed: string;
  actionsPerformed: AdvisorActionLog[];
}> {
  const { apiKey, siteUrl, candidateModel, initialMessages, userId, useTools } =
    params;
  const conversation: OpenRouterMessage[] = [...initialMessages];
  const actionsPerformed: AdvisorActionLog[] = [];
  let modelUsed = candidateModel;

  const MAX_TOOL_ROUNDS = 5;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const payload: Record<string, unknown> = {
      model: candidateModel,
      temperature: 0.35,
      max_tokens: 2200,
      messages: conversation,
    };

    if (useTools) {
      payload.tools = ADVISOR_TOOLS;
      payload.tool_choice = "auto";
    }

    const openRouterRes = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        signal: AbortSignal.timeout(35000),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": siteUrl,
          "X-Title": "Caixa Forte - Gestao Financeira",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    if (!openRouterRes.ok) {
      const errJson = (await openRouterRes.json().catch(() => null)) as {
        error?: { message?: string; metadata?: { raw?: string } };
      } | null;
      const rawDetail = errJson?.error?.metadata?.raw;
      const baseMsg =
        errJson?.error?.message ||
        `Falha ao consultar o OpenRouter (${openRouterRes.status}).`;
      const msg = rawDetail
        ? `${candidateModel}: ${baseMsg} (${rawDetail})`
        : `${candidateModel}: ${baseMsg}`;
      throw new AdvisorServiceError(msg, openRouterRes.status);
    }

    const completion = (await openRouterRes.json()) as {
      model?: string;
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: OpenRouterToolCall[];
        };
      }>;
    };

    if (completion.model) {
      modelUsed = completion.model;
    }

    const msg = completion.choices?.[0]?.message;
    const toolCalls = msg?.tool_calls;

    if (useTools && toolCalls && toolCalls.length > 0) {
      conversation.push({
        role: "assistant",
        content: msg?.content ?? null,
        tool_calls: toolCalls,
      });

      for (const tc of toolCalls) {
        let actionName = "execute";
        try {
          const parsedArgs = JSON.parse(tc.function.arguments || "{}") as {
            action?: string;
          };
          if (parsedArgs.action) actionName = parsedArgs.action;
        } catch {
          // ignore
        }

        const result = await executeAdvisorTool(
          userId,
          tc.function.name,
          tc.function.arguments
        );

        actionsPerformed.push({
          tool: tc.function.name,
          action: actionName,
          summary: result.summary,
          ok: result.ok,
        });

        conversation.push({
          role: "tool",
          tool_call_id: tc.id,
          name: tc.function.name,
          content: JSON.stringify(result),
        });
      }
      continue;
    }

    const answer = msg?.content?.trim();
    if (!answer) {
      throw new AdvisorServiceError(
        `${candidateModel}: retornou conteúdo vazio.`,
        502
      );
    }

    return { answer, modelUsed, actionsPerformed };
  }

  // Se esgotou os rounds de ferramentas, retorna resumo do que foi feito
  if (actionsPerformed.length > 0) {
    const summaryLines = actionsPerformed
      .map((a) => `- ${a.summary}`)
      .join("\n");
    return {
      answer: `Ações executadas:\n${summaryLines}`,
      modelUsed,
      actionsPerformed,
    };
  }

  throw new AdvisorServiceError(
    `${candidateModel}: limite de chamadas de ferramentas atingido.`,
    502
  );
}

export async function runFinancialAdvisor(
  params: RunAdvisorParams
): Promise<RunAdvisorResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new AdvisorServiceError(
      "OPENROUTER_API_KEY não configurada no servidor.",
      500
    );
  }

  const rate = checkAndIncrementRateLimit(params.userId);
  if (!rate.allowed) {
    throw new AdvisorServiceError(
      `Limite diário de ${MAX_DAILY_REQUESTS} consultas ao Consultor IA atingido. Tente novamente amanhã.`,
      429
    );
  }

  const month = params.month ?? getCurrentReferenceMonth();
  const sanitizedContext = await buildFinancialContext(params.userId, month);

  const siteUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.AUTH_URL ||
    "http://localhost:3000";

  const requestedModel = params.model?.trim();
  let model =
    process.env.OPENROUTER_MODEL || "deepseek/deepseek-v4.1-flash-1214";

  if (requestedModel) {
    const allModels = await getAllOpenRouterModels();
    const isKnownModel =
      requestedModel === "openrouter/free" ||
      allModels.some((m) => m.id === requestedModel);

    if (!isKnownModel) {
      throw new AdvisorServiceError(
        "Modelo selecionado não encontrado no OpenRouter.",
        400
      );
    }
    model = requestedModel;
  }

  const channelSuffix =
    params.channel === "TELEGRAM"
      ? `\n\n### Canal atual: Telegram\nResponda de forma clara, direta e bem formatada para leitura no celular (evite tabelas Markdown largas; prefira listas curtas e objetivas).`
      : "";

  const historyMessages: OpenRouterMessage[] = (params.history ?? []).map(
    (item) => ({
      role: item.role,
      content: item.content,
    })
  );

  const initialMessages: OpenRouterMessage[] = [
    {
      role: "system",
      content: `${FINANCIAL_ADVISOR_SYSTEM_PROMPT}${channelSuffix}`,
    },
    ...historyMessages,
    {
      role: "user",
      content: `Contexto financeiro sanitizado (sem dados pessoais sensíveis):\n\`\`\`json\n${JSON.stringify(
        sanitizedContext,
        null,
        2
      )}\n\`\`\`\n\nMensagem do usuário: ${params.prompt}`,
    },
  ];

  const freeModelsList = await getFreeOpenRouterModels();
  const liveFreeIds = freeModelsList
    .map((m) => m.id)
    .filter((id) => id !== "openrouter/free" && !id.startsWith("~"));

  const PREFERRED_LIVE_MODELS = [
    "openrouter/free",
    "google/gemma-4-31b-it:free",
    "google/gemma-4-26b-a4b-it:free",
    "nvidia/nemotron-3.5-lightning:free",
    "z-ai/glm-5.3:free",
  ];

  const availableSet = new Set(["openrouter/free", ...liveFreeIds]);
  const orderedFallbacks = [
    ...PREFERRED_LIVE_MODELS.filter((id) => availableSet.has(id)),
    ...liveFreeIds
      .filter((id) => !PREFERRED_LIVE_MODELS.includes(id))
      .slice(0, 6),
  ];

  const uniqueFallbacks = Array.from(new Set(orderedFallbacks));
  const candidateModels =
    model === "openrouter/free"
      ? uniqueFallbacks.slice(0, 4)
      : Array.from(new Set([model, ...(params.fallbackModels ?? [])])).slice(0, 4);

  const attemptErrors: string[] = [];

  for (const candidateModel of candidateModels) {
    try {
      const result = await runModelWithTools({
        apiKey,
        siteUrl,
        candidateModel,
        initialMessages,
        userId: params.userId,
        useTools: params.useTools ?? true,
      });
      return {
        ...result,
        remainingToday: rate.remaining,
      };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : `${candidateModel}: tempo esgotado.`;
      attemptErrors.push(msg);
      console.warn(`Modelo ${candidateModel} falhou com tools:`, msg);

      // Se o modelo selecionado explicitamente não suporta tools, tenta sem tools apenas para responder texto
      const lower = msg.toLowerCase();
      const isToolUnsupported =
        lower.includes("tool") ||
        lower.includes("function") ||
        lower.includes("support");
      if (candidateModels.length === 1 && isToolUnsupported) {
        try {
          const fallbackNoTools = await runModelWithTools({
            apiKey,
            siteUrl,
            candidateModel,
            initialMessages,
            userId: params.userId,
            useTools: false,
          });
          return {
            ...fallbackNoTools,
            remainingToday: rate.remaining,
          };
        } catch (noToolErr) {
          const noToolMsg =
            noToolErr instanceof Error ? noToolErr.message : "Erro interno";
          attemptErrors.push(noToolMsg);
        }
      }
    }
  }

  throw new AdvisorServiceError(
    attemptErrors[0] ?? "Não foi possível gerar uma análise no momento.",
    502
  );
}
