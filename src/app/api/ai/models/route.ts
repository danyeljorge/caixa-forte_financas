import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/session";
import { getFreeOpenRouterModels } from "@/lib/openrouter-models";

export async function GET() {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const models = await getFreeOpenRouterModels();
  return NextResponse.json({ models });
}
