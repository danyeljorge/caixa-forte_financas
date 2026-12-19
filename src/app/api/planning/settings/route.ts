import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

const settingsSchema = z.object({
  initialBalance: z.coerce.number().nullable().optional(),
  minLiquidityReserve: z.coerce.number().min(0).default(0),
  includeThirteenth: z.boolean().default(false),
  thirteenthMonth: z.coerce.number().int().min(1).max(12).default(12),
  conservativeFactor: z.coerce.number().min(0.1).max(1.5).default(0.85),
  optimisticFactor: z.coerce.number().min(0.5).max(2.5).default(1.15),
});

export async function GET() {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    const settings = await prisma.financialPlanningSettings.findUnique({
      where: { userId },
    });
    return NextResponse.json(
      settings
        ? {
            initialBalance:
              settings.initialBalance !== null
                ? Number(settings.initialBalance)
                : null,
            minLiquidityReserve: Number(settings.minLiquidityReserve),
            includeThirteenth: settings.includeThirteenth,
            thirteenthMonth: settings.thirteenthMonth,
            conservativeFactor: Number(settings.conservativeFactor),
            optimisticFactor: Number(settings.optimisticFactor),
          }
        : {
            initialBalance: null,
            minLiquidityReserve: 0,
            includeThirteenth: false,
            thirteenthMonth: 12,
            conservativeFactor: 0.85,
            optimisticFactor: 1.15,
          }
    );
  } catch (error) {
    console.error("Erro em GET /api/planning/settings:", error);
    return NextResponse.json(
      { error: "Erro ao carregar configurações" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const saved = await prisma.financialPlanningSettings.upsert({
      where: { userId },
      create: {
        userId,
        initialBalance: d.initialBalance ?? null,
        minLiquidityReserve: d.minLiquidityReserve,
        includeThirteenth: d.includeThirteenth,
        thirteenthMonth: d.thirteenthMonth,
        conservativeFactor: d.conservativeFactor,
        optimisticFactor: d.optimisticFactor,
      },
      update: {
        initialBalance: d.initialBalance ?? null,
        minLiquidityReserve: d.minLiquidityReserve,
        includeThirteenth: d.includeThirteenth,
        thirteenthMonth: d.thirteenthMonth,
        conservativeFactor: d.conservativeFactor,
        optimisticFactor: d.optimisticFactor,
      },
    });

    return NextResponse.json({
      initialBalance:
        saved.initialBalance !== null ? Number(saved.initialBalance) : null,
      minLiquidityReserve: Number(saved.minLiquidityReserve),
      includeThirteenth: saved.includeThirteenth,
      thirteenthMonth: saved.thirteenthMonth,
      conservativeFactor: Number(saved.conservativeFactor),
      optimisticFactor: Number(saved.optimisticFactor),
    });
  } catch (error) {
    console.error("Erro em PUT /api/planning/settings:", error);
    return NextResponse.json(
      { error: "Erro ao salvar configurações" },
      { status: 500 }
    );
  }
}
