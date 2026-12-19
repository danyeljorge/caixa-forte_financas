import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await requireUserId();
    if (!userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    const { id } = await context.params;
    const deleted = await prisma.financialScenario.deleteMany({
      where: { id, userId },
    });
    if (deleted.count === 0) {
      return NextResponse.json(
        { error: "Cenário não encontrado" },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro em DELETE /api/planning/scenarios/[id]:", error);
    return NextResponse.json(
      { error: "Erro ao excluir cenário" },
      { status: 500 }
    );
  }
}
