Atue como um engenheiro de software full-stack sênior. Vamos criar um aplicativo web PWA mobile-first de **Gestão Financeira Pessoal** usando **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Shadcn/UI**, **Prisma ORM (PostgreSQL)** e **pnpm**.

Execute a criação completa do projeto seguindo rigorosamente esta arquitetura e requisitos:

### 1. Stack e Configuração Inicial
- Inicialize o projeto com Next.js (App Router), TypeScript, Tailwind CSS e ESLint usando `pnpm`.
- Configure o **PWA** (via `Serwist` ou `@ducanh2912/next-pwa`) com `public/manifest.json` (`display: "standalone"`, tema escuro/limpo, ícones placeholder) para que o app possa ser instalado na tela inicial do celular.
- Configure o **Prisma ORM** com `provider = "postgresql"`, utilizando `url = env("DATABASE_URL")` e `directUrl = env("DIRECT_URL")` para compatibilidade total com hospedagem serverless na Vercel (Neon/Supabase).
- Configure autenticação simples e segura (Auth.js / NextAuth v5 com Credentials Provider) travada para um único usuário (`ADMIN_EMAIL` e `ADMIN_PASSWORD_HASH` via `.env`), protegendo todas as rotas do dashboard e APIs via `middleware.ts` (liberando apenas `/login`, `/api/auth/*` e `/api/cron/reminders` quando acompanhado do header `Authorization: Bearer ${CRON_SECRET}`).

### 2. Modelagem do Banco (`prisma/schema.prisma`)
Crie os seguintes modelos com precisão decimal (`Decimal @db.Decimal(10, 2)`):
- `Income`: receitas mensais (salário, extras), valor, dia previsto do recebimento, flag `isRecurring`.
- `MonthlyBill`: contas mensais (título, valor, dia de vencimento `1..31`, categoria, `isRecurring`) com relação 1:N para `BillPayment`.
- `BillPayment`: controle mensal de pagamento (`billId`, `referenceMonth` YYYY-MM, `isPaid`, `paidAt`, `paidAmount`).
- `Debt`: dívidas/negociações (credor, `originalAmount`, `status`: `OPEN | NEGOTIATED | PAID_OFF`, `agreementType`: `CASH | INSTALLMENTS`, `agreedAmount`, `installmentsQty`, `installmentVal`) com relação 1:N para `DebtInstallment`.
- `DebtInstallment`: parcelas geradas quando houver acordo parcelado (`debtId`, `number`, `dueDate`, `amount`, `isPaid`, `paidAt`).
- `Investment`: carteira de investimentos (`name`, `type` ex: CDI/Selic/FII, `institution` ex: Nubank/PicPay, `currentBalance`, `monthlyDeposit`, `expectedAnnualRate`, `targetMonths`).

### 3. Funcionalidades e Telas (Mobile-First)
Crie uma interface limpa, responsiva (com menu inferior fixo estilo app nativo no mobile e sidebar no desktop) contendo:
1. **Dashboard (`/`)**:
   - Cards com: Receita Total do Mês, Total de Contas + Parcelas de Acordos do Mês, Total já Pago, e **Saldo Livre Real**.
   - Lista rápida das contas e parcelas do mês atual com botão de toggle instantâneo para marcar/desmarcar como **Pago**.
2. **Contas & Salário (`/contas`)**:
   - Cadastro e edição de fontes de renda (salário) e contas mensais recorrentes ou avulsas.
   - Geração automática dos registros `BillPayment` para o mês selecionado caso ainda não existam.
3. **Dívidas & Acordos Serasa (`/dividas`)**:
   - Cadastro de dívidas em aberto.
   - Botão **"Registrar Acordo"** que abre um modal permitindo escolher:
     - **À vista**: informa o valor negociado com desconto e opção de já marcar como quitado (`PAID_OFF`).
     - **Parcelado**: informa valor da parcela, número de parcelas e data da 1ª parcela; no backend, cria automaticamente todas as `DebtInstallment` nas datas mensais subsequentes e muda o status da dívida para `NEGOTIATED`.
   - Permite dar baixa individual em cada parcela paga.
4. **Investimentos & Projeção (`/investimentos`)**:
   - Cadastro de ativos agrupados por **Instituição** e **Tipo**.
   - **Simulador de Projeção**: slider interativo de meses/anos que calcula juros compostos (`saldoAtual` + `aporteMensal` + `taxaAnual`) e exibe o patrimônio projetado e o total ganho em juros.
5. **Consultor Financeiro IA (`/consultor`)**:
   - Endpoint `POST /api/ai/advisor` que lê o resumo financeiro do mês (receitas, contas pendentes, dívidas em aberto e acordos), **sanitiza os dados** (envia apenas valores, categorias, taxas e prazos, sem dados pessoais sensíveis) e consulta a API da OpenAI (`gpt-4o-mini`) no servidor (nunca expondo `OPENAI_API_KEY` no client).
   - Inclui rate limiting simples em memória/banco (ex: máx. 20 consultas/dia) e botões de ação rápida no frontend: *"Analisar meu mês"*, *"O que priorizar se apertar o orçamento?"* e *"Vale a pena quitar dívida ou investir?"*.

### 4. Integração WhatsApp (Evolution API) + Cron
- Crie `src/lib/evolution.ts` com função `sendWhatsAppMessage(text: string)` que envia um `POST` para `${EVOLUTION_API_URL}/message/sendText/${EVOLUTION_INSTANCE_NAME}` usando header `apikey: ${EVOLUTION_API_KEY}` para o número `MY_WHATSAPP_NUMBER`.
- Crie a rota `GET /api/cron/reminders` (protegida por `CRON_SECRET`) que verifica contas (`BillPayment`) e parcelas de acordos (`DebtInstallment`) não pagas que vencem hoje ou nos próximos 2 dias, e envia um resumo organizado no WhatsApp. Inclua um botão "Testar envio no WhatsApp" na interface para validação manual.
- Adicione `vercel.json` com cron job configurado para rodar diariamente às 11:00 UTC (08:00 BRT).

### 5. Entrega
- Gere todos os arquivos necessários, `.env.example`, `prisma/schema.prisma`, rotas de API, componentes e páginas.
- Ao finalizar, rode `pnpm prisma generate` e `pnpm build` (ou checagem de tipos `tsc --noEmit`) para garantir que não há erros de compilação ou tipagem.