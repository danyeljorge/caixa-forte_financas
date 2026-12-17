# Caixa Forte — Guia de Configuração e Credenciais

Este documento explica **onde inserir cada credencial** e como configurar o sistema **Caixa Forte** para uso local ou em produção (Vercel).

---

## 1. Onde colocar as credenciais?

### Uso Local (seu computador)
1. Na pasta raiz do projeto, crie um arquivo chamado `.env` copiando o modelo `.env.example`:
   ```bash
   cp .env.example .env
   ```
2. Abra o arquivo `.env` e preencha todas as variáveis abaixo.
3. **Importante:** o arquivo `.env` já está listado no `.gitignore` e **nunca** deve ser enviado para o GitHub.

### Uso em Produção (Vercel)
1. Acesse seu projeto no painel da **Vercel**.
2. Vá em **Settings → Environment Variables**.
3. Adicione uma por uma as mesmas variáveis do `.env` (para os ambientes `Production`, `Preview` e `Development` conforme desejar).
4. Após salvar ou alterar variáveis na Vercel, faça um **Redeploy** para que entrem em vigor.

---

## 2. Explicação de cada credencial

### A. Banco de Dados PostgreSQL (Neon ou Supabase)
```env
DATABASE_URL="postgresql://usuario:senha@host:5432/caixa_forte?sslmode=require&pgbouncer=true"
DIRECT_URL="postgresql://usuario:senha@host:5432/caixa_forte?sslmode=require"
```
- **`DATABASE_URL`**: URL de conexão com *connection pooling* (usada pela aplicação em runtime).
- **`DIRECT_URL`**: URL de conexão direta sem pooling (usada pelo Prisma para criar/atualizar tabelas).
- **Onde pegar:**
  - **Neon:** Dashboard → *Connection Details* (ative *Connection pooling* para `DATABASE_URL` e desative para `DIRECT_URL`).
  - **Supabase:** *Project Settings → Database → Connection string* (*Transaction pooler* para `DATABASE_URL` e *Session/Direct* para `DIRECT_URL`).

---

### B. Autenticação (Login único do administrador)
```env
AUTH_SECRET="cole-aqui-a-chave-gerada"
AUTH_TRUST_HOST="true"
ADMIN_EMAIL="seu-email@exemplo.com"
ADMIN_PASSWORD_HASH="$2b$12$..."
```
- **`AUTH_SECRET`**: Chave secreta usada para assinar o cookie de sessão JWT.
  - Como gerar no terminal:
    ```bash
    openssl rand -base64 32
    ```
- **`AUTH_TRUST_HOST`**: Mantenha `"true"` (necessário em hospedagens como Vercel e proxies reversos).
- **`ADMIN_EMAIL`**: O e-mail que você vai digitar na tela `/login`.
- **`ADMIN_PASSWORD_HASH`**: O hash bcrypt da sua senha (nunca coloque a senha em texto puro no `.env`).
  - Como gerar no terminal (use aspas simples na senha para não dar erro com caracteres especiais):
    ```bash
    node -e "console.log(require('bcryptjs').hashSync('SUA_SENHA_FORTE_AQUI', 12))"
    ```
  - Copie o resultado completo que começa com `$2a$12$...` ou `$2b$12$...` e cole no `.env` entre aspas duplas (ou simples).

---

### C. Consultor Financeiro IA (OpenAI)
```env
OPENAI_API_KEY="sk-proj-..."
```
- **`OPENAI_API_KEY`**: Chave de API da OpenAI usada exclusivamente no servidor (`/api/ai/advisor`) com o modelo `gpt-4o-mini`.
- **Onde pegar:** [platform.openai.com/api-keys](https://platform.openai.com/api-keys) → *Create new secret key*.

---

### D. Lembretes no WhatsApp (Evolution API)
```env
EVOLUTION_API_URL="https://sua-evolution-api.com"
EVOLUTION_INSTANCE_NAME="caixa-forte"
EVOLUTION_API_KEY="sua-api-key-da-evolution"
MY_WHATSAPP_NUMBER="5511999999999"
```
- **`EVOLUTION_API_URL`**: Endereço base do seu servidor Evolution API (sem barra `/` no final).
- **`EVOLUTION_INSTANCE_NAME`**: Nome exato da instância conectada ao seu WhatsApp na Evolution API.
- **`EVOLUTION_API_KEY`**: Chave global ou da instância configurada na Evolution API (enviada no header `apikey`).
- **`MY_WHATSAPP_NUMBER`**: Seu número de WhatsApp no formato DDI + DDD + Número, **apenas dígitos** (ex: `5511999999999`).

---

### E. Segurança do Cron Job (Lembrete diário automático)
```env
CRON_SECRET="cole-aqui-outro-segredo-aleatorio"
```
- **`CRON_SECRET`**: Token usado pela Vercel Cron para autenticar chamadas automáticas à rota `GET /api/cron/reminders` (configurada em `vercel.json` para rodar todo dia às `11:00 UTC` / `08:00 BRT`).
  - Como gerar no terminal:
    ```bash
    openssl rand -hex 32
    ```

---

## 3. Criando as tabelas e rodando o sistema

Depois de preencher o `.env`:

1. **Criar as tabelas no banco PostgreSQL:**
   ```bash
   pnpm prisma db push
   ```
2. **Rodar em modo de desenvolvimento:**
   ```bash
   pnpm dev
   ```
3. Acesse `http://localhost:3000`, faça login com seu `ADMIN_EMAIL` e a senha escolhida, e teste o envio de WhatsApp pelo botão **"Testar envio no WhatsApp"** no Dashboard.
