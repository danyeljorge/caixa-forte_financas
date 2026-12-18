import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getMonthlyDashboardData } from "@/lib/finance";
import { requireUserId } from "@/lib/session";
import { getCurrentReferenceMonth } from "@/lib/utils";
import { getFreeOpenRouterModels } from "@/lib/openrouter-models";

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

    const [bills, debts, investments] = await Promise.all([
      prisma.monthlyBill.findMany({
        where: { userId },
        include: {
          payments: {
            where: { referenceMonth: month },
            take: 1,
          },
        },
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
        totalObrigacoesMes: Number(dashboard.totalObligations.toFixed(2)),
        totalJaPago: Number(dashboard.totalPaid.toFixed(2)),
        saldoLivreReal: Number(dashboard.freeBalance.toFixed(2)),
        itensPendentesNoMes: dashboard.pendingCount,
      },
      contasPorCategoria: billsByCategory,
      dividasEmAbertoOuNegociadas: sanitizedDebts,
      carteiraInvestimentos: sanitizedInvestments,
    };

    const siteUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.AUTH_URL ||
      "http://localhost:3000";

    const requestedModel = parsed.data.model?.trim();
    let model = process.env.OPENROUTER_MODEL || "openrouter/free";

    if (requestedModel) {
      const freeModels = await getFreeOpenRouterModels();
      const isAllowed =
        requestedModel === "openrouter/free" ||
        requestedModel.endsWith(":free") ||
        freeModels.some((m) => m.id === requestedModel);

      if (!isAllowed) {
        return NextResponse.json(
          { error: "Apenas modelos gratuitos do OpenRouter são permitidos." },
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
        content:
          "Você é um consultor financeiro pessoal sênior, prático e direto, especialista em finanças pessoais no Brasil, além de dar dicas de investimento na B3 ou em outras abordagens de investimento (orçamento, quitação de dívidas/acordos Serasa, reserva de emergência e investimentos). Responda sempre em português do Brasil, usando markdown limpo, listas objetivas e números reais do contexto sanitizado fornecido. Nunca invente valores que não estão no contexto.",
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

    const RELIABLE_FREE_FALLBACKS = [
      "meta-llama/llama-3.3-70b-instruct:free",
      "google/gemma-3-27b-it:free",
      "mistralai/mistral-small-3.1-24b-instruct:free",
      "qwen/qwen3-14b:free",
      "openrouter/free",
    ];

    const candidateModels =
      model === "openrouter/free"
        ? RELIABLE_FREE_FALLBACKS
        : [model, ...RELIABLE_FREE_FALLBACKS.filter((m) => m !== model)];

    let lastErrorStatus = 502;
    let lastErrorMsg = "Não foi possível gerar uma análise no momento.";

    for (const candidateModel of candidateModels) {
      const openRouterRes = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "HTTP-Referer": siteUrl,
            "X-Title": "Caixa Forte - Gestao Financeira",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: candidateModel,
            temperature: 0.4,
            max_tokens: 1500,
            messages,
          }),
        }
      );

      if (!openRouterRes.ok) {
        const errJson = (await openRouterRes.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        lastErrorStatus = openRouterRes.status;
        lastErrorMsg =
          errJson?.error?.message ||
          `Falha ao consultar o OpenRouter (${openRouterRes.status}).`;
        console.warn(`Modelo ${candidateModel} falhou (${openRouterRes.status}):`, lastErrorMsg);
        continue;
      }

      const completion = (await openRouterRes.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string | null } }>;
      };

      const answer = completion.choices?.[0]?.message?.content?.trim();
      if (!answer) {
        console.warn(`Modelo ${candidateModel} retornou conteúdo vazio.`);
        continue;
      }

      return NextResponse.json({
        answer,
        remainingToday: rate.remaining,
        modelUsed: completion.model || candidateModel,
      });
    }

    console.error("Todos os modelos OpenRouter falharam:", lastErrorStatus, lastErrorMsg);
    return NextResponse.json({ error: lastErrorMsg }, { status: 502 });
  } catch (error) {
    console.error("Erro em POST /api/ai/advisor:", error);
    return NextResponse.json(
      { error: "Erro ao consultar o Consultor Financeiro IA." },
      { status: 500 }
    );
  }
}
