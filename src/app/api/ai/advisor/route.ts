import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getMonthlyDashboardData } from "@/lib/finance";
import { getGoalsOverview } from "@/lib/goals";
import { getPlanningProjection } from "@/lib/planning";
import { FINANCIAL_ADVISOR_SYSTEM_PROMPT } from "@/lib/advisor-prompt";
import { requireUserId } from "@/lib/session";
import { getCurrentReferenceMonth } from "@/lib/utils";
import {
  getAllOpenRouterModels,
  getFreeOpenRouterModels,
} from "@/lib/openrouter-models";

export const maxDuration = 60;

const advisorRequestSchema = z.object({
  prompt: z.string().min(3).max(1000),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  model: z.string().min(1).max(150).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      })
    )
    .max(10)
    .optional(),
});

// Rate limiter simples em memória por usuário: máx. 20 consultas por dia
const MAX_DAILY_REQUESTS = 20;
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

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "OPENROUTER_API_KEY não configurada no servidor." },
        { status: 500 }
      );
    }

    const body = await req.json();
    const parsed = advisorRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Pergunta inválida." }, { status: 400 });
    }

    const rate = checkAndIncrementRateLimit(userId);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error:
            "Limite diário de 20 consultas ao Consultor IA atingido. Tente novamente amanhã.",
        },
        { status: 429 }
      );
    }

    const month = parsed.data.month ?? getCurrentReferenceMonth();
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

    const [incomes, bills, expenses, debts, investments] = await Promise.all([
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

    const expensesByCategory: Record<
      string,
      { total: number; count: number }
    > = {};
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

    const sanitizedContext = {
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
            oportunidadesIdentificadas:
              planningProjection.base.opportunities.map((o) => ({
                tipo: o.type,
                titulo: o.title,
                mes: o.month,
                valor: o.amount,
              })),
            cenariosSalvosQtd: planningProjection.scenarios.length,
          }
        : null,
    };

    const siteUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.AUTH_URL ||
      "http://localhost:3000";

    const requestedModel = parsed.data.model?.trim();
    let model = process.env.OPENROUTER_MODEL || "openrouter/free";

    if (requestedModel) {
      const allModels = await getAllOpenRouterModels();
      const isKnownModel =
        requestedModel === "openrouter/free" ||
        allModels.some((m) => m.id === requestedModel);

      if (!isKnownModel) {
        return NextResponse.json(
          { error: "Modelo selecionado não encontrado no OpenRouter." },
          { status: 400 }
        );
      }
      model = requestedModel;
    }

    const historyMessages = (parsed.data.history ?? []).map((item) => ({
      role: item.role,
      content: item.content,
    }));

    const messages = [
      {
        role: "system",
        content: FINANCIAL_ADVISOR_SYSTEM_PROMPT,
      },
      ...historyMessages,
      {
        role: "user",
        content: `Contexto financeiro sanitizado (sem dados pessoais sensíveis):\n\`\`\`json\n${JSON.stringify(
          sanitizedContext,
          null,
          2
        )}\n\`\`\`\n\nPergunta do usuário: ${parsed.data.prompt}`,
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
      ...liveFreeIds.filter((id) => !PREFERRED_LIVE_MODELS.includes(id)).slice(0, 6),
    ];

    const uniqueFallbacks = Array.from(new Set(orderedFallbacks));
    const candidateModels =
      model === "openrouter/free" ? uniqueFallbacks.slice(0, 3) : [model];

    let lastErrorStatus = 502;
    const attemptErrors: string[] = [];

    for (const candidateModel of candidateModels) {
      try {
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
            body: JSON.stringify({
              model: candidateModel,
              temperature: 0.4,
              max_tokens: 2200,
              messages,
            }),
          }
        );

        if (!openRouterRes.ok) {
          const errJson = (await openRouterRes.json().catch(() => null)) as {
            error?: { message?: string; metadata?: { raw?: string } };
          } | null;
          lastErrorStatus = openRouterRes.status;
          const rawDetail = errJson?.error?.metadata?.raw;
          const baseMsg =
            errJson?.error?.message ||
            `Falha ao consultar o OpenRouter (${openRouterRes.status}).`;
          const msg = rawDetail
            ? `${candidateModel}: ${baseMsg} (${rawDetail})`
            : `${candidateModel}: ${baseMsg}`;
          attemptErrors.push(msg);
          console.warn(
            `Modelo ${candidateModel} falhou (${openRouterRes.status}):`,
            msg
          );
          continue;
        }

        const completion = (await openRouterRes.json()) as {
          model?: string;
          choices?: Array<{ message?: { content?: string | null } }>;
        };

        const answer = completion.choices?.[0]?.message?.content?.trim();
        if (!answer) {
          attemptErrors.push(`${candidateModel}: retornou conteúdo vazio.`);
          console.warn(`Modelo ${candidateModel} retornou conteúdo vazio.`);
          continue;
        }

        return NextResponse.json({
          answer,
          remainingToday: rate.remaining,
          modelUsed: completion.model || candidateModel,
        });
      } catch (fetchErr) {
        console.warn(`Timeout/erro no modelo ${candidateModel}:`, fetchErr);
        attemptErrors.push(`${candidateModel}: tempo esgotado.`);
        continue;
      }
    }

    const finalErrorMsg =
      attemptErrors[0] ?? "Não foi possível gerar uma análise no momento.";
    console.error("Todos os modelos OpenRouter falharam:", lastErrorStatus, attemptErrors);
    return NextResponse.json({ error: finalErrorMsg }, { status: 502 });
  } catch (error) {
    console.error("Erro em POST /api/ai/advisor:", error);
    const detail = error instanceof Error ? error.message : "Erro interno";
    return NextResponse.json(
      { error: `Erro ao consultar o Consultor Financeiro IA (${detail}).` },
      { status: 500 }
    );
  }
}
