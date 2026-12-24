import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureMonthBillPayments, invalidateEnsuredMonth } from "@/lib/finance";
import { getGoalsOverview } from "@/lib/goals";
import {
  addMonthsUTC,
  getCurrentReferenceMonth,
  parseExpenseDateInput,
} from "@/lib/utils";

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required: string[];
    };
  };
}

export interface ToolExecutionResult {
  ok: boolean;
  summary: string;
  data?: unknown;
  error?: string;
}

export const ADVISOR_TOOLS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "manage_expenses",
      description:
        "Gerencia gastos avulsos do usuário (listar, cadastrar, editar ou deletar). Use 'list' primeiro se precisar descobrir o id de um gasto.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list", "create", "update", "delete"],
            description: "Ação a executar.",
          },
          id: {
            type: "string",
            description: "ID do gasto (obrigatório para update e delete).",
          },
          month: {
            type: "string",
            description: "Mês de referência YYYY-MM (opcional em list).",
          },
          title: {
            type: "string",
            description: "Descrição/título do gasto (ex: Almoço, Uber).",
          },
          amount: {
            type: "number",
            description: "Valor do gasto em reais (positivo).",
          },
          category: {
            type: "string",
            description:
              "Categoria (ex: Alimentação, Transporte, Lazer, Saúde, Moradia, Outros).",
          },
          spentAt: {
            type: "string",
            description: "Data do gasto no formato YYYY-MM-DD (opcional).",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "manage_incomes",
      description:
        "Gerencia receitas do usuário (salário, freelas, renda extra). Permite listar, cadastrar, editar ou deletar.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list", "create", "update", "delete"],
          },
          id: {
            type: "string",
            description: "ID da receita (obrigatório para update e delete).",
          },
          title: { type: "string", description: "Nome da receita." },
          amount: { type: "number", description: "Valor em reais (positivo)." },
          expectedDay: {
            type: "number",
            description: "Dia previsto de recebimento (1 a 31).",
          },
          isRecurring: {
            type: "boolean",
            description: "True se mensal recorrente; false se extraordinária.",
          },
          referenceMonth: {
            type: "string",
            description:
              "Mês YYYY-MM caso isRecurring seja false (opcional).",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "manage_bills",
      description:
        "Gerencia contas mensais (fixas ou pontuais) e marca/desmarca pagamento no mês (toggle_payment).",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list", "create", "update", "delete", "toggle_payment"],
          },
          id: {
            type: "string",
            description:
              "ID da conta (MonthlyBill) para update, delete ou toggle_payment.",
          },
          month: {
            type: "string",
            description: "Mês de referência YYYY-MM (para list ou toggle_payment).",
          },
          title: { type: "string", description: "Nome da conta (ex: Internet, Aluguel)." },
          amount: { type: "number", description: "Valor da conta em reais." },
          dueDay: {
            type: "number",
            description: "Dia de vencimento (1 a 31).",
          },
          category: {
            type: "string",
            description: "Categoria da conta (ex: Moradia, Serviços, Assinaturas).",
          },
          isRecurring: {
            type: "boolean",
            description: "True se recorrente todo mês.",
          },
          referenceMonth: {
            type: "string",
            description: "Mês YYYY-MM caso não seja recorrente.",
          },
          isPaid: {
            type: "boolean",
            description:
              "Opcional em toggle_payment: força pago (true) ou pendente (false). Se omitido, alterna.",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "manage_debts",
      description:
        "Gerencia dívidas e parcelamentos (listar, cadastrar, editar, deletar, ou marcar parcela como paga/pendente).",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list", "create", "update", "delete", "toggle_installment"],
          },
          id: {
            type: "string",
            description:
              "ID da dívida (update/delete) ou ID da parcela (toggle_installment).",
          },
          creditor: { type: "string", description: "Nome do credor (ex: Nubank, Banco X)." },
          description: { type: "string", description: "Descrição opcional da dívida." },
          originalAmount: { type: "number", description: "Valor original da dívida." },
          paymentMode: {
            type: "string",
            enum: ["OPEN", "INSTALLMENTS", "PAID_OFF"],
            description: "Modo ao criar: OPEN (em aberto), INSTALLMENTS (parcelada) ou PAID_OFF.",
          },
          agreedAmount: { type: "number", description: "Valor acordado/à vista (opcional)." },
          installmentsQty: { type: "number", description: "Quantidade de parcelas (1 a 120)." },
          installmentVal: { type: "number", description: "Valor de cada parcela." },
          firstDueDate: {
            type: "string",
            description: "Data da primeira parcela YYYY-MM-DD.",
          },
          status: {
            type: "string",
            enum: ["OPEN", "NEGOTIATED", "PAID_OFF"],
            description: "Status da dívida (para update).",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "manage_investments",
      description:
        "Gerencia carteira de investimentos (listar, cadastrar, editar ou deletar ativos).",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list", "create", "update", "delete"],
          },
          id: {
            type: "string",
            description: "ID do investimento (obrigatório para update e delete).",
          },
          name: { type: "string", description: "Nome do ativo (ex: Tesouro Selic 2029)." },
          type: {
            type: "string",
            description: "Tipo (ex: Renda Fixa, Tesouro Direto, FII, Ações, CDB).",
          },
          institution: {
            type: "string",
            description: "Corretora/banco (ex: NuInvest, XP, Inter).",
          },
          currentBalance: { type: "number", description: "Saldo atual em reais." },
          monthlyDeposit: { type: "number", description: "Aporte mensal planejado." },
          expectedAnnualRate: {
            type: "number",
            description: "Rentabilidade anual esperada em % (ex: 11.5).",
          },
          targetMonths: { type: "number", description: "Prazo em meses (padrão 12)." },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "manage_goals",
      description:
        "Gerencia metas financeiras (listar, cadastrar, editar, deletar) e registra aportes/resgates em metas (add_transaction).",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list", "create", "update", "delete", "add_transaction"],
          },
          id: {
            type: "string",
            description:
              "ID da meta (obrigatório para update, delete e add_transaction).",
          },
          name: { type: "string", description: "Nome da meta (ex: Reserva de Emergência)." },
          category: {
            type: "string",
            description: "Categoria (ex: Segurança, Viagem, Imóvel, Educação).",
          },
          description: { type: "string", description: "Descrição opcional." },
          targetAmount: { type: "number", description: "Valor alvo da meta em reais." },
          initialAmount: { type: "number", description: "Valor inicial acumulado." },
          plannedMonthlyDeposit: {
            type: "number",
            description: "Aporte mensal planejado.",
          },
          targetDate: { type: "string", description: "Data alvo YYYY-MM-DD (opcional)." },
          priority: {
            type: "string",
            enum: ["ESSENTIAL", "HIGH", "MEDIUM", "LOW"],
          },
          status: {
            type: "string",
            enum: ["IN_PROGRESS", "PAUSED", "COMPLETED", "CANCELLED", "ARCHIVED"],
          },
          transactionType: {
            type: "string",
            enum: ["CONTRIBUTION", "WITHDRAWAL", "EXTRAORDINARY", "ADJUSTMENT"],
            description: "Tipo de movimentação para add_transaction.",
          },
          amount: {
            type: "number",
            description: "Valor da movimentação para add_transaction.",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "manage_planning",
      description:
        "Gerencia configurações de planejamento financeiro e cenários simulados (get_settings, update_settings, list_scenarios, create_scenario, delete_scenario).",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: [
              "get_settings",
              "update_settings",
              "list_scenarios",
              "create_scenario",
              "delete_scenario",
            ],
          },
          id: { type: "string", description: "ID do cenário (para delete_scenario)." },
          initialBalance: {
            type: "number",
            description: "Saldo inicial para projeção (null/omitir usa saldo do mês).",
          },
          minLiquidityReserve: {
            type: "number",
            description: "Reserva mínima de liquidez desejada.",
          },
          includeThirteenth: {
            type: "boolean",
            description: "Incluir 13º salário na projeção.",
          },
          thirteenthMonth: {
            type: "number",
            description: "Mês do 13º (1 a 12).",
          },
          name: { type: "string", description: "Nome do cenário (create_scenario)." },
          description: { type: "string", description: "Descrição do cenário." },
          scenarioType: {
            type: "string",
            enum: ["CUSTOM", "CONSERVATIVE", "INTERMEDIATE", "OPTIMISTIC"],
          },
        },
        required: ["action"],
      },
    },
  },
];

function parseDateSafe(val?: string | null): Date | null {
  if (!val) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    return new Date(`${val}T12:00:00.000Z`);
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatBRL(val: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(val);
}

async function handleExpenses(
  userId: string,
  args: Record<string, unknown>
): Promise<ToolExecutionResult> {
  const action = z.enum(["list", "create", "update", "delete"]).parse(args.action);

  if (action === "list") {
    const month =
      typeof args.month === "string" && /^\d{4}-\d{2}$/.test(args.month)
        ? args.month
        : getCurrentReferenceMonth();
    const items = await prisma.expense.findMany({
      where: { userId, referenceMonth: month },
      orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }],
      take: 40,
    });
    return {
      ok: true,
      summary: `Listados ${items.length} gastos de ${month}`,
      data: items.map((e) => ({
        id: e.id,
        title: e.title,
        amount: Number(e.amount),
        category: e.category,
        spentAt: e.spentAt.toISOString().slice(0, 10),
        referenceMonth: e.referenceMonth,
      })),
    };
  }

  if (action === "create") {
    const schema = z.object({
      title: z.string().trim().min(1).max(120),
      amount: z.coerce.number().positive(),
      category: z.string().trim().min(1).max(60).default("Outros"),
      spentAt: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    });
    const parsed = schema.parse(args);
    const { spentAt, referenceMonth } = parseExpenseDateInput(parsed.spentAt);
    const created = await prisma.expense.create({
      data: {
        userId,
        title: parsed.title,
        amount: parsed.amount,
        category: parsed.category,
        spentAt,
        referenceMonth,
      },
    });
    return {
      ok: true,
      summary: `Gasto "${created.title}" (${formatBRL(Number(created.amount))}) cadastrado`,
      data: {
        id: created.id,
        title: created.title,
        amount: Number(created.amount),
        category: created.category,
        spentAt: created.spentAt.toISOString().slice(0, 10),
      },
    };
  }

  if (action === "update") {
    const schema = z.object({
      id: z.string().min(1),
      title: z.string().trim().min(1).max(120).optional(),
      amount: z.coerce.number().positive().optional(),
      category: z.string().trim().min(1).max(60).optional(),
      spentAt: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    });
    const parsed = schema.parse(args);
    const existing = await prisma.expense.findFirst({
      where: { id: parsed.id, userId },
    });
    if (!existing) {
      return { ok: false, summary: "Gasto não encontrado", error: "Gasto não encontrado." };
    }
    const dateUpdate = parsed.spentAt
      ? parseExpenseDateInput(parsed.spentAt)
      : null;

    const updated = await prisma.expense.update({
      where: { id: existing.id },
      data: {
        title: parsed.title ?? existing.title,
        amount: parsed.amount ?? existing.amount,
        category: parsed.category ?? existing.category,
        spentAt: dateUpdate ? dateUpdate.spentAt : existing.spentAt,
        referenceMonth: dateUpdate
          ? dateUpdate.referenceMonth
          : existing.referenceMonth,
      },
    });
    return {
      ok: true,
      summary: `Gasto "${updated.title}" atualizado (${formatBRL(Number(updated.amount))})`,
      data: {
        id: updated.id,
        title: updated.title,
        amount: Number(updated.amount),
        category: updated.category,
        spentAt: updated.spentAt.toISOString().slice(0, 10),
      },
    };
  }

  const id = z.string().min(1).parse(args.id);
  const existing = await prisma.expense.findFirst({ where: { id, userId } });
  if (!existing) {
    return { ok: false, summary: "Gasto não encontrado", error: "Gasto não encontrado." };
  }
  await prisma.expense.delete({ where: { id: existing.id } });
  return {
    ok: true,
    summary: `Gasto "${existing.title}" (${formatBRL(Number(existing.amount))}) deletado`,
  };
}

async function handleIncomes(
  userId: string,
  args: Record<string, unknown>
): Promise<ToolExecutionResult> {
  const action = z.enum(["list", "create", "update", "delete"]).parse(args.action);

  if (action === "list") {
    const items = await prisma.income.findMany({
      where: { userId },
      orderBy: [{ expectedDay: "asc" }, { createdAt: "desc" }],
    });
    return {
      ok: true,
      summary: `Listadas ${items.length} receitas`,
      data: items.map((i) => ({
        id: i.id,
        title: i.title,
        amount: Number(i.amount),
        expectedDay: i.expectedDay,
        isRecurring: i.isRecurring,
        referenceMonth: i.referenceMonth,
      })),
    };
  }

  if (action === "create") {
    const schema = z.object({
      title: z.string().trim().min(1).max(120),
      amount: z.coerce.number().positive(),
      expectedDay: z.coerce.number().int().min(1).max(31).default(5),
      isRecurring: z.boolean().default(true),
      referenceMonth: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
    });
    const parsed = schema.parse(args);
    const created = await prisma.income.create({
      data: {
        userId,
        title: parsed.title,
        amount: parsed.amount,
        expectedDay: parsed.expectedDay,
        isRecurring: parsed.isRecurring,
        referenceMonth: parsed.isRecurring
          ? null
          : parsed.referenceMonth ?? getCurrentReferenceMonth(),
      },
    });
    return {
      ok: true,
      summary: `Receita "${created.title}" (${formatBRL(Number(created.amount))}) cadastrada`,
      data: { id: created.id, title: created.title, amount: Number(created.amount) },
    };
  }

  if (action === "update") {
    const schema = z.object({
      id: z.string().min(1),
      title: z.string().trim().min(1).max(120).optional(),
      amount: z.coerce.number().positive().optional(),
      expectedDay: z.coerce.number().int().min(1).max(31).optional(),
      isRecurring: z.boolean().optional(),
      referenceMonth: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
    });
    const parsed = schema.parse(args);
    const existing = await prisma.income.findFirst({ where: { id: parsed.id, userId } });
    if (!existing) {
      return { ok: false, summary: "Receita não encontrada", error: "Receita não encontrada." };
    }
    const nextRecurring = parsed.isRecurring ?? existing.isRecurring;
    const updated = await prisma.income.update({
      where: { id: existing.id },
      data: {
        title: parsed.title ?? existing.title,
        amount: parsed.amount ?? existing.amount,
        expectedDay: parsed.expectedDay ?? existing.expectedDay,
        isRecurring: nextRecurring,
        referenceMonth: nextRecurring
          ? null
          : parsed.referenceMonth ?? existing.referenceMonth,
      },
    });
    return {
      ok: true,
      summary: `Receita "${updated.title}" atualizada (${formatBRL(Number(updated.amount))})`,
      data: { id: updated.id, title: updated.title, amount: Number(updated.amount) },
    };
  }

  const id = z.string().min(1).parse(args.id);
  const existing = await prisma.income.findFirst({ where: { id, userId } });
  if (!existing) {
    return { ok: false, summary: "Receita não encontrada", error: "Receita não encontrada." };
  }
  await prisma.income.delete({ where: { id: existing.id } });
  return {
    ok: true,
    summary: `Receita "${existing.title}" (${formatBRL(Number(existing.amount))}) deletada`,
  };
}

async function handleBills(
  userId: string,
  args: Record<string, unknown>
): Promise<ToolExecutionResult> {
  const action = z
    .enum(["list", "create", "update", "delete", "toggle_payment"])
    .parse(args.action);

  if (action === "list") {
    const month =
      typeof args.month === "string" && /^\d{4}-\d{2}$/.test(args.month)
        ? args.month
        : getCurrentReferenceMonth();
    await ensureMonthBillPayments(month, userId);
    const bills = await prisma.monthlyBill.findMany({
      where: {
        userId,
        OR: [{ isRecurring: true }, { referenceMonth: month }],
      },
      include: {
        payments: { where: { referenceMonth: month }, take: 1 },
      },
      orderBy: [{ dueDay: "asc" }, { createdAt: "desc" }],
    });
    return {
      ok: true,
      summary: `Listadas ${bills.length} contas para ${month}`,
      data: bills.map((b) => ({
        id: b.id,
        title: b.title,
        amount: Number(b.amount),
        dueDay: b.dueDay,
        category: b.category,
        isRecurring: b.isRecurring,
        isPaid: b.payments[0]?.isPaid ?? false,
      })),
    };
  }

  if (action === "create") {
    const schema = z.object({
      title: z.string().trim().min(1).max(120),
      amount: z.coerce.number().positive(),
      dueDay: z.coerce.number().int().min(1).max(31).default(10),
      category: z.string().trim().min(1).max(60).default("Outros"),
      isRecurring: z.boolean().default(true),
      referenceMonth: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
    });
    const parsed = schema.parse(args);
    const targetMonth = parsed.isRecurring
      ? getCurrentReferenceMonth()
      : parsed.referenceMonth ?? getCurrentReferenceMonth();

    const created = await prisma.monthlyBill.create({
      data: {
        userId,
        title: parsed.title,
        amount: parsed.amount,
        dueDay: parsed.dueDay,
        category: parsed.category,
        isRecurring: parsed.isRecurring,
        referenceMonth: parsed.isRecurring ? null : targetMonth,
      },
    });
    await prisma.billPayment.create({
      data: {
        billId: created.id,
        referenceMonth: targetMonth,
        isPaid: false,
      },
    });
    invalidateEnsuredMonth(userId);
    return {
      ok: true,
      summary: `Conta "${created.title}" (${formatBRL(Number(created.amount))}) cadastrada`,
      data: { id: created.id, title: created.title, amount: Number(created.amount) },
    };
  }

  if (action === "update") {
    const schema = z.object({
      id: z.string().min(1),
      title: z.string().trim().min(1).max(120).optional(),
      amount: z.coerce.number().positive().optional(),
      dueDay: z.coerce.number().int().min(1).max(31).optional(),
      category: z.string().trim().min(1).max(60).optional(),
      isRecurring: z.boolean().optional(),
      referenceMonth: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
    });
    const parsed = schema.parse(args);
    const existing = await prisma.monthlyBill.findFirst({
      where: { id: parsed.id, userId },
    });
    if (!existing) {
      return { ok: false, summary: "Conta não encontrada", error: "Conta não encontrada." };
    }
    const nextRecurring = parsed.isRecurring ?? existing.isRecurring;
    const updated = await prisma.monthlyBill.update({
      where: { id: existing.id },
      data: {
        title: parsed.title ?? existing.title,
        amount: parsed.amount ?? existing.amount,
        dueDay: parsed.dueDay ?? existing.dueDay,
        category: parsed.category ?? existing.category,
        isRecurring: nextRecurring,
        referenceMonth: nextRecurring
          ? null
          : parsed.referenceMonth ?? existing.referenceMonth,
      },
    });
    invalidateEnsuredMonth(userId);
    return {
      ok: true,
      summary: `Conta "${updated.title}" atualizada (${formatBRL(Number(updated.amount))})`,
      data: { id: updated.id, title: updated.title, amount: Number(updated.amount) },
    };
  }

  if (action === "toggle_payment") {
    const schema = z.object({
      id: z.string().min(1),
      month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
      isPaid: z.boolean().optional(),
    });
    const parsed = schema.parse(args);
    const month = parsed.month ?? getCurrentReferenceMonth();
    const bill = await prisma.monthlyBill.findFirst({
      where: { id: parsed.id, userId },
    });
    if (!bill) {
      return { ok: false, summary: "Conta não encontrada", error: "Conta não encontrada." };
    }
    await ensureMonthBillPayments(month, userId);
    const payment = await prisma.billPayment.findUnique({
      where: { billId_referenceMonth: { billId: bill.id, referenceMonth: month } },
    });
    const nextPaid = parsed.isPaid ?? !(payment?.isPaid ?? false);
    if (payment) {
      await prisma.billPayment.update({
        where: { id: payment.id },
        data: {
          isPaid: nextPaid,
          paidAt: nextPaid ? new Date() : null,
          paidAmount: nextPaid ? bill.amount : null,
        },
      });
    } else {
      await prisma.billPayment.create({
        data: {
          billId: bill.id,
          referenceMonth: month,
          isPaid: nextPaid,
          paidAt: nextPaid ? new Date() : null,
          paidAmount: nextPaid ? bill.amount : null,
        },
      });
    }
    return {
      ok: true,
      summary: `Conta "${bill.title}" em ${month} marcada como ${nextPaid ? "PAGA" : "PENDENTE"}`,
    };
  }

  const id = z.string().min(1).parse(args.id);
  const existing = await prisma.monthlyBill.findFirst({ where: { id, userId } });
  if (!existing) {
    return { ok: false, summary: "Conta não encontrada", error: "Conta não encontrada." };
  }
  await prisma.monthlyBill.delete({ where: { id: existing.id } });
  invalidateEnsuredMonth(userId);
  return {
    ok: true,
    summary: `Conta "${existing.title}" (${formatBRL(Number(existing.amount))}) deletada`,
  };
}

async function handleDebts(
  userId: string,
  args: Record<string, unknown>
): Promise<ToolExecutionResult> {
  const action = z
    .enum(["list", "create", "update", "delete", "toggle_installment"])
    .parse(args.action);

  if (action === "list") {
    const debts = await prisma.debt.findMany({
      where: { userId },
      include: { installments: { orderBy: { number: "asc" } } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });
    return {
      ok: true,
      summary: `Listadas ${debts.length} dívidas`,
      data: debts.map((d) => ({
        id: d.id,
        creditor: d.creditor,
        description: d.description,
        originalAmount: Number(d.originalAmount),
        agreedAmount: d.agreedAmount ? Number(d.agreedAmount) : null,
        status: d.status,
        installments: d.installments.map((inst) => ({
          id: inst.id,
          number: inst.number,
          amount: Number(inst.amount),
          dueDate: inst.dueDate.toISOString().slice(0, 10),
          isPaid: inst.isPaid,
        })),
      })),
    };
  }

  if (action === "create") {
    const schema = z.object({
      creditor: z.string().trim().min(1).max(120),
      description: z.string().max(240).optional().nullable(),
      originalAmount: z.coerce.number().positive(),
      paymentMode: z.enum(["OPEN", "INSTALLMENTS", "PAID_OFF"]).default("OPEN"),
      agreedAmount: z.coerce.number().positive().optional().nullable(),
      installmentsQty: z.coerce.number().int().min(1).max(120).optional(),
      installmentVal: z.coerce.number().positive().optional(),
      firstDueDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    });
    const parsed = schema.parse(args);

    if (parsed.paymentMode === "INSTALLMENTS") {
      if (!parsed.installmentsQty || !parsed.installmentVal || !parsed.firstDueDate) {
        return {
          ok: false,
          summary: "Dados de parcelamento incompletos",
          error:
            "Para dívida parcelada, informe installmentsQty, installmentVal e firstDueDate (YYYY-MM-DD).",
        };
      }
      const agreed = Number((parsed.installmentsQty * parsed.installmentVal).toFixed(2));
      const created = await prisma.debt.create({
        data: {
          userId,
          creditor: parsed.creditor,
          description: parsed.description ?? null,
          originalAmount: parsed.originalAmount,
          status: "NEGOTIATED",
          agreementType: "INSTALLMENTS",
          agreedAmount: agreed,
          installmentsQty: parsed.installmentsQty,
          installmentVal: parsed.installmentVal,
          installments: {
            create: Array.from({ length: parsed.installmentsQty }, (_, idx) => ({
              number: idx + 1,
              dueDate: addMonthsUTC(parsed.firstDueDate!, idx),
              amount: parsed.installmentVal!,
              isPaid: false,
            })),
          },
        },
      });
      return {
        ok: true,
        summary: `Dívida parcelada "${created.creditor}" (${parsed.installmentsQty}x de ${formatBRL(parsed.installmentVal)}) cadastrada`,
        data: { id: created.id, creditor: created.creditor },
      };
    }

    const isPaidOff = parsed.paymentMode === "PAID_OFF";
    const created = await prisma.debt.create({
      data: {
        userId,
        creditor: parsed.creditor,
        description: parsed.description ?? null,
        originalAmount: parsed.originalAmount,
        status: isPaidOff ? "PAID_OFF" : "OPEN",
        agreementType: isPaidOff ? "CASH" : null,
        agreedAmount: isPaidOff ? parsed.agreedAmount ?? parsed.originalAmount : null,
        paidOffAt: isPaidOff ? new Date() : null,
      },
    });
    return {
      ok: true,
      summary: `Dívida "${created.creditor}" (${formatBRL(Number(created.originalAmount))}) cadastrada`,
      data: { id: created.id, creditor: created.creditor, status: created.status },
    };
  }

  if (action === "update") {
    const schema = z.object({
      id: z.string().min(1),
      creditor: z.string().trim().min(1).max(120).optional(),
      description: z.string().max(240).nullable().optional(),
      originalAmount: z.coerce.number().positive().optional(),
      status: z.enum(["OPEN", "NEGOTIATED", "PAID_OFF"]).optional(),
    });
    const parsed = schema.parse(args);
    const existing = await prisma.debt.findFirst({ where: { id: parsed.id, userId } });
    if (!existing) {
      return { ok: false, summary: "Dívida não encontrada", error: "Dívida não encontrada." };
    }
    const nextStatus = parsed.status ?? existing.status;
    const updated = await prisma.debt.update({
      where: { id: existing.id },
      data: {
        creditor: parsed.creditor ?? existing.creditor,
        description:
          parsed.description !== undefined ? parsed.description : existing.description,
        originalAmount: parsed.originalAmount ?? existing.originalAmount,
        status: nextStatus,
        paidOffAt:
          nextStatus === "PAID_OFF" ? existing.paidOffAt ?? new Date() : null,
      },
    });
    return {
      ok: true,
      summary: `Dívida "${updated.creditor}" atualizada`,
      data: { id: updated.id, creditor: updated.creditor, status: updated.status },
    };
  }

  if (action === "toggle_installment") {
    const id = z.string().min(1).parse(args.id);
    const existing = await prisma.debtInstallment.findFirst({
      where: { id, debt: { userId } },
      include: { debt: true },
    });
    if (!existing) {
      return { ok: false, summary: "Parcela não encontrada", error: "Parcela não encontrada." };
    }
    const nextPaid = !existing.isPaid;
    await prisma.debtInstallment.update({
      where: { id: existing.id },
      data: { isPaid: nextPaid, paidAt: nextPaid ? new Date() : null },
    });
    const pendingCount = await prisma.debtInstallment.count({
      where: { debtId: existing.debtId, isPaid: false },
    });
    await prisma.debt.update({
      where: { id: existing.debtId },
      data: {
        status: pendingCount === 0 ? "PAID_OFF" : "NEGOTIATED",
        paidOffAt: pendingCount === 0 ? new Date() : null,
      },
    });
    return {
      ok: true,
      summary: `Parcela ${existing.number} de "${existing.debt.creditor}" marcada como ${nextPaid ? "PAGA" : "PENDENTE"}`,
    };
  }

  const id = z.string().min(1).parse(args.id);
  const existing = await prisma.debt.findFirst({ where: { id, userId } });
  if (!existing) {
    return { ok: false, summary: "Dívida não encontrada", error: "Dívida não encontrada." };
  }
  await prisma.debt.delete({ where: { id: existing.id } });
  return {
    ok: true,
    summary: `Dívida "${existing.creditor}" deletada`,
  };
}

async function handleInvestments(
  userId: string,
  args: Record<string, unknown>
): Promise<ToolExecutionResult> {
  const action = z.enum(["list", "create", "update", "delete"]).parse(args.action);

  if (action === "list") {
    const items = await prisma.investment.findMany({
      where: { userId },
      orderBy: [{ institution: "asc" }, { currentBalance: "desc" }],
    });
    return {
      ok: true,
      summary: `Listados ${items.length} investimentos`,
      data: items.map((inv) => ({
        id: inv.id,
        name: inv.name,
        type: inv.type,
        institution: inv.institution,
        currentBalance: Number(inv.currentBalance),
        monthlyDeposit: Number(inv.monthlyDeposit),
        expectedAnnualRate: Number(inv.expectedAnnualRate),
        targetMonths: inv.targetMonths,
      })),
    };
  }

  if (action === "create") {
    const schema = z.object({
      name: z.string().trim().min(1).max(120),
      type: z.string().trim().min(1).max(60).default("Renda Fixa"),
      institution: z.string().trim().min(1).max(80).default("Corretora"),
      currentBalance: z.coerce.number().min(0).default(0),
      monthlyDeposit: z.coerce.number().min(0).default(0),
      expectedAnnualRate: z.coerce.number().min(0).max(200).default(10),
      targetMonths: z.coerce.number().int().min(1).max(600).default(12),
    });
    const parsed = schema.parse(args);
    const created = await prisma.investment.create({
      data: { userId, ...parsed },
    });
    return {
      ok: true,
      summary: `Investimento "${created.name}" (${formatBRL(Number(created.currentBalance))}) cadastrado`,
      data: { id: created.id, name: created.name, currentBalance: Number(created.currentBalance) },
    };
  }

  if (action === "update") {
    const schema = z.object({
      id: z.string().min(1),
      name: z.string().trim().min(1).max(120).optional(),
      type: z.string().trim().min(1).max(60).optional(),
      institution: z.string().trim().min(1).max(80).optional(),
      currentBalance: z.coerce.number().min(0).optional(),
      monthlyDeposit: z.coerce.number().min(0).optional(),
      expectedAnnualRate: z.coerce.number().min(0).max(200).optional(),
      targetMonths: z.coerce.number().int().min(1).max(600).optional(),
    });
    const parsed = schema.parse(args);
    const existing = await prisma.investment.findFirst({ where: { id: parsed.id, userId } });
    if (!existing) {
      return { ok: false, summary: "Investimento não encontrado", error: "Investimento não encontrado." };
    }
    const updated = await prisma.investment.update({
      where: { id: existing.id },
      data: {
        name: parsed.name ?? existing.name,
        type: parsed.type ?? existing.type,
        institution: parsed.institution ?? existing.institution,
        currentBalance: parsed.currentBalance ?? existing.currentBalance,
        monthlyDeposit: parsed.monthlyDeposit ?? existing.monthlyDeposit,
        expectedAnnualRate: parsed.expectedAnnualRate ?? existing.expectedAnnualRate,
        targetMonths: parsed.targetMonths ?? existing.targetMonths,
      },
    });
    return {
      ok: true,
      summary: `Investimento "${updated.name}" atualizado (${formatBRL(Number(updated.currentBalance))})`,
      data: { id: updated.id, name: updated.name, currentBalance: Number(updated.currentBalance) },
    };
  }

  const id = z.string().min(1).parse(args.id);
  const existing = await prisma.investment.findFirst({ where: { id, userId } });
  if (!existing) {
    return { ok: false, summary: "Investimento não encontrado", error: "Investimento não encontrado." };
  }
  await prisma.investment.delete({ where: { id: existing.id } });
  return {
    ok: true,
    summary: `Investimento "${existing.name}" deletado`,
  };
}

async function handleGoals(
  userId: string,
  args: Record<string, unknown>
): Promise<ToolExecutionResult> {
  const action = z
    .enum(["list", "create", "update", "delete", "add_transaction"])
    .parse(args.action);

  if (action === "list") {
    const overview = await getGoalsOverview(userId);
    return {
      ok: true,
      summary: `Listadas ${overview.goals.length} metas`,
      data: overview.goals.map((g) => ({
        id: g.id,
        name: g.name,
        category: g.category,
        targetAmount: g.targetAmount,
        currentAmount: g.metrics.accumulatedAmount,
        progressPercent: g.metrics.completionPercent,
        plannedMonthlyDeposit: g.plannedMonthlyDeposit,
        priority: g.priority,
        status: g.status,
      })),
    };
  }

  if (action === "create") {
    const schema = z.object({
      name: z.string().trim().min(1).max(120),
      category: z.string().trim().min(1).max(80).default("Geral"),
      description: z.string().trim().max(500).nullable().optional(),
      targetAmount: z.coerce.number().positive(),
      initialAmount: z.coerce.number().min(0).default(0),
      plannedMonthlyDeposit: z.coerce.number().min(0).default(0),
      targetDate: z.string().nullable().optional(),
      priority: z.enum(["ESSENTIAL", "HIGH", "MEDIUM", "LOW"]).default("MEDIUM"),
    });
    const parsed = schema.parse(args);
    const created = await prisma.financialGoal.create({
      data: {
        userId,
        name: parsed.name,
        category: parsed.category,
        description: parsed.description ?? null,
        targetAmount: parsed.targetAmount,
        initialAmount: parsed.initialAmount,
        plannedMonthlyDeposit: parsed.plannedMonthlyDeposit,
        targetDate: parseDateSafe(parsed.targetDate),
        priority: parsed.priority,
      },
    });
    return {
      ok: true,
      summary: `Meta "${created.name}" (${formatBRL(Number(created.targetAmount))}) cadastrada`,
      data: { id: created.id, name: created.name, targetAmount: Number(created.targetAmount) },
    };
  }

  if (action === "update") {
    const schema = z.object({
      id: z.string().min(1),
      name: z.string().trim().min(1).max(120).optional(),
      category: z.string().trim().min(1).max(80).optional(),
      description: z.string().trim().max(500).nullable().optional(),
      targetAmount: z.coerce.number().positive().optional(),
      plannedMonthlyDeposit: z.coerce.number().min(0).optional(),
      targetDate: z.string().nullable().optional(),
      priority: z.enum(["ESSENTIAL", "HIGH", "MEDIUM", "LOW"]).optional(),
      status: z
        .enum(["IN_PROGRESS", "PAUSED", "COMPLETED", "CANCELLED", "ARCHIVED"])
        .optional(),
    });
    const parsed = schema.parse(args);
    const existing = await prisma.financialGoal.findFirst({
      where: { id: parsed.id, userId },
    });
    if (!existing) {
      return { ok: false, summary: "Meta não encontrada", error: "Meta não encontrada." };
    }
    const updated = await prisma.financialGoal.update({
      where: { id: existing.id },
      data: {
        name: parsed.name ?? existing.name,
        category: parsed.category ?? existing.category,
        description:
          parsed.description !== undefined ? parsed.description : existing.description,
        targetAmount: parsed.targetAmount ?? existing.targetAmount,
        plannedMonthlyDeposit:
          parsed.plannedMonthlyDeposit ?? existing.plannedMonthlyDeposit,
        targetDate:
          parsed.targetDate !== undefined
            ? parseDateSafe(parsed.targetDate)
            : existing.targetDate,
        priority: parsed.priority ?? existing.priority,
        status: parsed.status ?? existing.status,
      },
    });
    return {
      ok: true,
      summary: `Meta "${updated.name}" atualizada`,
      data: { id: updated.id, name: updated.name, status: updated.status },
    };
  }

  if (action === "add_transaction") {
    const schema = z.object({
      id: z.string().min(1),
      transactionType: z
        .enum(["CONTRIBUTION", "WITHDRAWAL", "EXTRAORDINARY", "ADJUSTMENT"])
        .default("CONTRIBUTION"),
      amount: z.coerce.number().positive(),
      description: z.string().max(240).optional(),
    });
    const parsed = schema.parse(args);
    const goal = await prisma.financialGoal.findFirst({
      where: { id: parsed.id, userId },
    });
    if (!goal) {
      return { ok: false, summary: "Meta não encontrada", error: "Meta não encontrada." };
    }
    await prisma.goalTransaction.create({
      data: {
        goalId: goal.id,
        userId,
        type: parsed.transactionType,
        amount: parsed.amount,
        description: parsed.description ?? "Registrado via Consultor IA",
      },
    });
    return {
      ok: true,
      summary: `Movimentação (${parsed.transactionType}) de ${formatBRL(parsed.amount)} na meta "${goal.name}" registrada`,
    };
  }

  const id = z.string().min(1).parse(args.id);
  const existing = await prisma.financialGoal.findFirst({ where: { id, userId } });
  if (!existing) {
    return { ok: false, summary: "Meta não encontrada", error: "Meta não encontrada." };
  }
  await prisma.financialGoal.delete({ where: { id: existing.id } });
  return {
    ok: true,
    summary: `Meta "${existing.name}" deletada`,
  };
}

async function handlePlanning(
  userId: string,
  args: Record<string, unknown>
): Promise<ToolExecutionResult> {
  const action = z
    .enum([
      "get_settings",
      "update_settings",
      "list_scenarios",
      "create_scenario",
      "delete_scenario",
    ])
    .parse(args.action);

  if (action === "get_settings") {
    const settings = await prisma.financialPlanningSettings.findUnique({
      where: { userId },
    });
    return {
      ok: true,
      summary: "Configurações de planejamento carregadas",
      data: settings
        ? {
            initialBalance: settings.initialBalance
              ? Number(settings.initialBalance)
              : null,
            minLiquidityReserve: Number(settings.minLiquidityReserve),
            includeThirteenth: settings.includeThirteenth,
            thirteenthMonth: settings.thirteenthMonth,
          }
        : { message: "Usando padrões do sistema" },
    };
  }

  if (action === "update_settings") {
    const schema = z.object({
      initialBalance: z.coerce.number().nullable().optional(),
      minLiquidityReserve: z.coerce.number().min(0).optional(),
      includeThirteenth: z.boolean().optional(),
      thirteenthMonth: z.coerce.number().int().min(1).max(12).optional(),
    });
    const parsed = schema.parse(args);
    const updated = await prisma.financialPlanningSettings.upsert({
      where: { userId },
      create: {
        userId,
        initialBalance: parsed.initialBalance ?? null,
        minLiquidityReserve: parsed.minLiquidityReserve ?? 0,
        includeThirteenth: parsed.includeThirteenth ?? false,
        thirteenthMonth: parsed.thirteenthMonth ?? 12,
      },
      update: {
        ...(parsed.initialBalance !== undefined
          ? { initialBalance: parsed.initialBalance }
          : {}),
        ...(parsed.minLiquidityReserve !== undefined
          ? { minLiquidityReserve: parsed.minLiquidityReserve }
          : {}),
        ...(parsed.includeThirteenth !== undefined
          ? { includeThirteenth: parsed.includeThirteenth }
          : {}),
        ...(parsed.thirteenthMonth !== undefined
          ? { thirteenthMonth: parsed.thirteenthMonth }
          : {}),
      },
    });
    return {
      ok: true,
      summary: "Configurações de planejamento atualizadas",
      data: {
        minLiquidityReserve: Number(updated.minLiquidityReserve),
        includeThirteenth: updated.includeThirteenth,
      },
    };
  }

  if (action === "list_scenarios") {
    const scenarios = await prisma.financialScenario.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
    return {
      ok: true,
      summary: `Listados ${scenarios.length} cenários`,
      data: scenarios.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        type: s.type,
        isActive: s.isActive,
      })),
    };
  }

  if (action === "create_scenario") {
    const schema = z.object({
      name: z.string().trim().min(1).max(120),
      description: z.string().max(400).optional(),
      scenarioType: z
        .enum(["CUSTOM", "CONSERVATIVE", "INTERMEDIATE", "OPTIMISTIC"])
        .default("CUSTOM"),
    });
    const parsed = schema.parse(args);
    const created = await prisma.financialScenario.create({
      data: {
        userId,
        name: parsed.name,
        description: parsed.description ?? null,
        type: parsed.scenarioType,
      },
    });
    return {
      ok: true,
      summary: `Cenário "${created.name}" criado`,
      data: { id: created.id, name: created.name, type: created.type },
    };
  }

  const id = z.string().min(1).parse(args.id);
  const existing = await prisma.financialScenario.findFirst({
    where: { id, userId },
  });
  if (!existing) {
    return { ok: false, summary: "Cenário não encontrado", error: "Cenário não encontrado." };
  }
  await prisma.financialScenario.delete({ where: { id: existing.id } });
  return {
    ok: true,
    summary: `Cenário "${existing.name}" deletado`,
  };
}

export async function executeAdvisorTool(
  userId: string,
  toolName: string,
  rawArgs: string
): Promise<ToolExecutionResult> {
  let args: Record<string, unknown> = {};
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {};
  } catch {
    return {
      ok: false,
      summary: `Argumentos inválidos em ${toolName}`,
      error: "JSON de argumentos inválido.",
    };
  }

  try {
    switch (toolName) {
      case "manage_expenses":
        return await handleExpenses(userId, args);
      case "manage_incomes":
        return await handleIncomes(userId, args);
      case "manage_bills":
        return await handleBills(userId, args);
      case "manage_debts":
        return await handleDebts(userId, args);
      case "manage_investments":
        return await handleInvestments(userId, args);
      case "manage_goals":
        return await handleGoals(userId, args);
      case "manage_planning":
        return await handlePlanning(userId, args);
      default:
        return {
          ok: false,
          summary: `Ferramenta desconhecida: ${toolName}`,
          error: `Ferramenta "${toolName}" não suportada.`,
        };
    }
  } catch (err) {
    const msg =
      err instanceof z.ZodError
        ? err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
        : err instanceof Error
          ? err.message
          : "Erro ao executar ferramenta";
    return {
      ok: false,
      summary: `Falha em ${toolName}: ${msg}`,
      error: msg,
    };
  }
}
