import { NextRequest, NextResponse } from "next/server";
import { getPlanningProjection } from "@/lib/planning";
import { requireUserId } from "@/lib/session";

export async function GET(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const monthsParam = Number(req.nextUrl.searchParams.get("months") || "12");
    const monthsCount = Number.isFinite(monthsParam)
      ? Math.max(1, Math.min(60, Math.round(monthsParam)))
      : 12;
    const scenarioId = req.nextUrl.searchParams.get("scenarioId");
    const midMonthOnly = req.nextUrl.searchParams.get("midMonthOnly") === "true";

    const data = await getPlanningProjection(
      userId,
      monthsCount,
      scenarioId,
      midMonthOnly
    );
    return NextResponse.json(data);
  } catch (error) {
    console.error("Erro em GET /api/planning/projection:", error);
    return NextResponse.json(
      { error: "Erro ao calcular projeção financeira" },
      { status: 500 }
    );
  }
}
