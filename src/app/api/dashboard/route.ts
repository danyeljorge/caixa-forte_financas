import { NextRequest, NextResponse } from "next/server";
import { getMonthlyDashboardData } from "@/lib/finance";
import { requireUserId } from "@/lib/session";
import { getCurrentReferenceMonth } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const month = req.nextUrl.searchParams.get("month") || getCurrentReferenceMonth();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { error: "Formato de mês inválido (use YYYY-MM)" },
        { status: 400 }
      );
    }

    const data = await getMonthlyDashboardData(month, userId);
    return NextResponse.json(data);
  } catch (error) {
    console.error("Erro em GET /api/dashboard:", error);
    return NextResponse.json(
      { error: "Erro ao carregar dashboard" },
      { status: 500 }
    );
  }
}
