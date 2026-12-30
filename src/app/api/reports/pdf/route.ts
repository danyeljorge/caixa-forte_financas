import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/session";
import { AdvisorServiceError, runFinancialAdvisor } from "@/lib/advisor-service";
import { formatCurrency, formatDateBR } from "@/lib/utils";

export const maxDuration = 60;

function parseDate(value: string | null, endOfDay = false) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
}

function monthsBetween(from: Date, to: Date) {
  const result: string[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  const last = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
  while (cursor <= last) {
    result.push(`${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}`);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return result;
}

function ascii(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, "?");
}

function makePdf(lines: string[]) {
  const [title, period, generatedAt, ...rawBody] = lines;
  const body: string[] = [];
  for (const rawLine of rawBody) {
    const clean = ascii(rawLine);
    if (!clean) {
      body.push("");
      continue;
    }
    // Mantém as linhas dentro da área útil do PDF e evita texto cortado.
    for (let i = 0; i < clean.length; i += 92) body.push(clean.slice(i, i + 92));
  }
  const pages: string[][] = [];
  for (let i = 0; i < body.length; i += 43) pages.push(body.slice(i, i + 43));
  if (pages.length === 0) pages.push(["Nenhum dado encontrado."]);

  const objects: string[] = [];
  const fontId = 3;
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(`<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  pages.forEach((page, index) => {
    const pageId = 4 + index * 2;
    const contentId = pageId + 1;
    const commands: string[] = [
      // Cabeçalho em todas as páginas.
      "0.055 0.30 0.23 rg",
      "0 760 595 82 re f",
      "BT",
      "1 1 1 rg",
      "/F1 20 Tf",
      "50 807 Td",
      `(${ascii(title).replace(/[()\\]/g, "\\$&")}) Tj`,
      "/F1 10 Tf",
      "0 -22 Td",
      `(${ascii(period).replace(/[()\\]/g, "\\$&")}) Tj`,
      "0 -15 Td",
      `(${ascii(generatedAt).replace(/[()\\]/g, "\\$&")}) Tj`,
      "ET",
      "0.16 0.16 0.16 rg",
    ];
    let y = 730;
    for (const line of page) {
      if (line === "EXTRATO" || line === "RELATORIO DO CONSULTOR DE IA") {
        commands.push("0.055 0.30 0.23 rg", `50 ${y - 5} 495 24 re f`, "BT", "1 1 1 rg", "/F1 12 Tf", `62 ${y + 3} Td`, `(${line.replace(/[()\\]/g, "\\$&")}) Tj`, "ET", "0.16 0.16 0.16 rg");
        y -= 34;
        continue;
      }
      if (line === "Lancamentos:") {
        commands.push("BT", "0.055 0.30 0.23 rg", "/F1 11 Tf", `50 ${y} Td`, `(${line}) Tj`, "ET");
      } else if (line) {
        commands.push("BT", "0.16 0.16 0.16 rg", "/F1 9.5 Tf", `50 ${y} Td`, `(${line.replace(/[()\\]/g, "\\$&")}) Tj`, "ET");
      }
      y -= line ? 14 : 8;
    }
    commands.push("BT", "0.45 0.45 0.45 rg", "/F1 8 Tf", "50 35 Td", `(${index + 1} / ${pages.length}) Tj`, "ET");
    const commandStream = commands.join("\n");
    objects[pageId - 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId - 1] = `<< /Length ${Buffer.byteLength(commandStream, "latin1")} >>\nstream\n${commandStream}\nendstream`;
  });

  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets[index + 1] = Buffer.byteLength(pdf, "latin1");
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

export async function GET(req: NextRequest) {
  try {
    const userId = await requireUserId();
    if (!userId) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

    const from = parseDate(req.nextUrl.searchParams.get("from"));
    const to = parseDate(req.nextUrl.searchParams.get("to"), true);
    const includeStatement = req.nextUrl.searchParams.get("statement") === "true";
    const includeAdvisor = req.nextUrl.searchParams.get("advisor") === "true";
    if (!from || !to || from > to || (!includeStatement && !includeAdvisor)) {
      return NextResponse.json({ error: "Parâmetros de relatório inválidos." }, { status: 400 });
    }

    const months = monthsBetween(from, to);
    const [incomes, expenses, purchases, installments, bills] = await Promise.all([
      prisma.income.findMany({ where: { userId, OR: [{ isRecurring: true }, { referenceMonth: { in: months } }] }, select: { amount: true, isRecurring: true } }),
      prisma.expense.findMany({ where: { userId, spentAt: { gte: from, lte: to } }, orderBy: { spentAt: "asc" } }),
      prisma.creditCardTransaction.findMany({ where: { userId, type: "PURCHASE", direction: "DEBIT", isReversed: false, occurredAt: { gte: from, lte: to } }, include: { card: { select: { name: true } } }, orderBy: { occurredAt: "asc" } }),
      prisma.debtInstallment.findMany({ where: { debt: { userId }, dueDate: { gte: from, lte: to } }, include: { debt: { select: { creditor: true } } }, orderBy: { dueDate: "asc" } }),
      prisma.monthlyBill.findMany({ where: { userId, OR: [{ isRecurring: true }, { referenceMonth: { in: months } }] }, select: { title: true, amount: true, category: true, isRecurring: true } }),
    ]);

    const expenseTotal = expenses.reduce((sum, item) => sum + Number(item.amount), 0);
    const cardTotal = purchases.reduce((sum, item) => sum + Number(item.amount), 0);
    const incomeTotal = incomes.reduce((sum, item) => sum + Number(item.amount) * (item.isRecurring ? months.length : 1), 0);
    const billTotal = bills.reduce((sum, item) => sum + Number(item.amount) * (item.isRecurring ? months.length : 1), 0);
    const installmentTotal = installments.reduce((sum, item) => sum + Number(item.amount), 0);
    const accountOutflow = expenseTotal + billTotal + installmentTotal;

    let advisorAnswer = "";
    if (includeAdvisor) {
      const summary = {
        periodo: { inicio: req.nextUrl.searchParams.get("from"), fim: req.nextUrl.searchParams.get("to") },
        totais: { receitas: incomeTotal, saidasConta: accountOutflow, comprasCartaoInformativas: cardTotal, saldoAntesDeOutrasMovimentacoes: incomeTotal - accountOutflow },
        gastosPorCategoria: expenses.reduce<Record<string, number>>((acc, item) => { acc[item.category] = (acc[item.category] ?? 0) + Number(item.amount); return acc; }, {}),
        comprasCartaoPorCartao: purchases.reduce<Record<string, number>>((acc, item) => { acc[item.card.name] = (acc[item.card.name] ?? 0) + Number(item.amount); return acc; }, {}),
        quantidadeLancamentos: { gastos: expenses.length, comprasCartao: purchases.length, contas: bills.length, parcelas: installments.length },
      };
      const result = await runFinancialAdvisor({
        userId,
        month: months[months.length - 1],
        model: "deepseek/deepseek-v4.1-flash-1214",
        fallbackModels: [
          "qwen/qwen3-32b",
          "google/gemini-2.5-flash-lite",
          "openai/gpt-4o-mini",
        ],
        useTools: false,
        prompt: `Gere um relatório executivo para o período informado. Use o resumo consolidado abaixo, que já foi agregado para reduzir o volume enviado à IA. Não trate compras no cartão como saída da conta; analise-as separadamente como comprometimento de limite. Resumo: ${JSON.stringify(summary)}`,
      });
      advisorAnswer = result.answer;
    }

    const lines: string[] = [
      "CAIXA FORTE",
      `Periodo: ${req.nextUrl.searchParams.get("from")} a ${req.nextUrl.searchParams.get("to")}`,
      `Gerado em: ${formatDateBR(new Date())}`,
      "",
    ];
    if (includeStatement) {
      lines.push("EXTRATO", `Receitas: ${formatCurrency(incomeTotal)}`, `Saidas da conta: ${formatCurrency(accountOutflow)}`, `Compras no cartao (nao debitadas da conta): ${formatCurrency(cardTotal)}`, "");
      lines.push("Lancamentos:");
      for (const item of expenses) lines.push(`${formatDateBR(item.spentAt)} | Gasto | ${item.title} | ${formatCurrency(Number(item.amount))} | ${item.category}`);
      for (const item of purchases) lines.push(`${formatDateBR(item.occurredAt)} | Cartao ${item.card.name} | ${item.description} | ${formatCurrency(Number(item.amount))} | ${item.category}`);
      for (const item of installments) lines.push(`${formatDateBR(item.dueDate)} | Parcela | ${item.debt.creditor} | ${formatCurrency(Number(item.amount))}`);
      for (const item of bills) lines.push(`Conta | ${item.title} | ${formatCurrency(Number(item.amount))} | ${item.category}`);
      lines.push("");
    }
    if (includeAdvisor) lines.push("RELATORIO DO CONSULTOR DE IA", ...advisorAnswer.split(/\r?\n/), "");

    const pdf = makePdf(lines);
    return new NextResponse(pdf, { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename=relatorio-financeiro.pdf", "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Erro ao gerar relatório PDF:", error);
    if (error instanceof AdvisorServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Erro ao gerar relatório PDF.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
