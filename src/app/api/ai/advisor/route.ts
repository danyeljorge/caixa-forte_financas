import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/session";
import {
  AdvisorServiceError,
  runFinancialAdvisor,
} from "@/lib/advisor-service";

export const maxDuration = 60;

const advisorRequestSchema = z.object({
  prompt: z.string().min(2).max(1000),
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

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = advisorRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Pergunta inválida." },
        { status: 400 }
      );
    }

    const result = await runFinancialAdvisor({
      userId,
      prompt: parsed.data.prompt,
      month: parsed.data.month,
      model: parsed.data.model,
      history: parsed.data.history,
      channel: "WEB",
    });

    return NextResponse.json({
      answer: result.answer,
      remainingToday: result.remainingToday,
      modelUsed: result.modelUsed,
      actionsPerformed: result.actionsPerformed,
    });
  } catch (error) {
    if (error instanceof AdvisorServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    console.error("Erro em POST /api/ai/advisor:", error);
    const detail = error instanceof Error ? error.message : "Erro interno";
    return NextResponse.json(
      { error: `Erro ao consultar o Consultor Financeiro IA (${detail}).` },
      { status: 500 }
    );
  }
}
