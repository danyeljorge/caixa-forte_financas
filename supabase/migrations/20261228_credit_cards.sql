-- Módulo de cartões de crédito.
-- Migração somente aditiva e idempotente: não remove nem recria dados existentes.

DO $$ BEGIN
  CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'PIX', 'DEBIT', 'CREDIT_CARD', 'BOLETO', 'TRANSFER', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "CreditCardInvoiceStatus" AS ENUM ('OPEN', 'CLOSED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "CreditCardTransactionType" AS ENUM ('PURCHASE', 'PAYMENT', 'REFUND', 'PARTIAL_REFUND', 'CANCELLATION', 'ADJUSTMENT', 'INTEREST', 'FINE', 'FEE', 'IOF', 'ANNUAL_FEE', 'EXCESS_CREDIT_APPLIED', 'PAYMENT_REVERSAL', 'INITIAL_BALANCE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "CreditCardTransactionDirection" AS ENUM ('DEBIT', 'CREDIT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "MonthlyBill"
  ADD COLUMN IF NOT EXISTS "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'PIX',
  ADD COLUMN IF NOT EXISTS "creditCardId" TEXT,
  ADD COLUMN IF NOT EXISTS "isCardInvoiceBill" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "BillPayment"
  ADD COLUMN IF NOT EXISTS "paidWithCardTransactionId" TEXT;

CREATE TABLE IF NOT EXISTS "CreditCard" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "bankCode" TEXT NOT NULL DEFAULT 'other',
  "institution" TEXT NOT NULL,
  "brand" TEXT,
  "totalLimit" DECIMAL(12,2) NOT NULL,
  "initialUsedLimit" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "closingDay" INTEGER NOT NULL,
  "dueDay" INTEGER NOT NULL,
  "color" TEXT NOT NULL DEFAULT '#820AD1',
  "excessCreditAsLimit" BOOLEAN NOT NULL DEFAULT true,
  "excessCreditBalance" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "isArchived" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CreditCard_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CreditCardInvoice" (
  "id" TEXT NOT NULL,
  "cardId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "referenceMonth" TEXT NOT NULL,
  "cycleStartDate" TIMESTAMP(3) NOT NULL,
  "closingDate" TIMESTAMP(3) NOT NULL,
  "dueDate" TIMESTAMP(3) NOT NULL,
  "purchasesTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "installmentsTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "feesTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "refundsTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "creditsAppliedTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "paymentsTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "remainingBalance" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "status" "CreditCardInvoiceStatus" NOT NULL DEFAULT 'OPEN',
  "linkedBillId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CreditCardInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CreditCardTransaction" (
  "id" TEXT NOT NULL,
  "cardId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "invoiceId" TEXT,
  "type" "CreditCardTransactionType" NOT NULL,
  "direction" "CreditCardTransactionDirection" NOT NULL,
  "description" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'Outros',
  "amount" DECIMAL(12,2) NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "isInstallment" BOOLEAN NOT NULL DEFAULT false,
  "installmentsCount" INTEGER NOT NULL DEFAULT 1,
  "notes" TEXT,
  "idempotencyKey" TEXT,
  "parentTransactionId" TEXT,
  "isReversed" BOOLEAN NOT NULL DEFAULT false,
  "sourceBillId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CreditCardTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CreditCardInstallment" (
  "id" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "cardId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "installmentNumber" INTEGER NOT NULL,
  "totalInstallments" INTEGER NOT NULL,
  "referenceMonth" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "paidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "isPaid" BOOLEAN NOT NULL DEFAULT false,
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CreditCardInstallment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CreditCardPaymentAllocation" (
  "id" TEXT NOT NULL,
  "paymentTransactionId" TEXT NOT NULL,
  "invoiceId" TEXT,
  "userId" TEXT NOT NULL,
  "allocatedAmount" DECIMAL(12,2) NOT NULL,
  "excessCreditAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CreditCardPaymentAllocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CreditCardInvoice_cardId_referenceMonth_key" ON "CreditCardInvoice"("cardId", "referenceMonth");
CREATE UNIQUE INDEX IF NOT EXISTS "CreditCardInvoice_linkedBillId_key" ON "CreditCardInvoice"("linkedBillId");
CREATE UNIQUE INDEX IF NOT EXISTS "CreditCardTransaction_userId_idempotencyKey_key" ON "CreditCardTransaction"("userId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "MonthlyBill_creditCardId_idx" ON "MonthlyBill"("creditCardId");
CREATE INDEX IF NOT EXISTS "CreditCard_userId_isArchived_idx" ON "CreditCard"("userId", "isArchived");
CREATE INDEX IF NOT EXISTS "CreditCardInvoice_userId_referenceMonth_idx" ON "CreditCardInvoice"("userId", "referenceMonth");
CREATE INDEX IF NOT EXISTS "CreditCardInvoice_userId_status_idx" ON "CreditCardInvoice"("userId", "status");
CREATE INDEX IF NOT EXISTS "CreditCardTransaction_cardId_occurredAt_idx" ON "CreditCardTransaction"("cardId", "occurredAt");
CREATE INDEX IF NOT EXISTS "CreditCardTransaction_userId_invoiceId_idx" ON "CreditCardTransaction"("userId", "invoiceId");
CREATE INDEX IF NOT EXISTS "CreditCardInstallment_cardId_referenceMonth_idx" ON "CreditCardInstallment"("cardId", "referenceMonth");
CREATE INDEX IF NOT EXISTS "CreditCardInstallment_invoiceId_idx" ON "CreditCardInstallment"("invoiceId");
CREATE INDEX IF NOT EXISTS "CreditCardInstallment_transactionId_idx" ON "CreditCardInstallment"("transactionId");
CREATE INDEX IF NOT EXISTS "CreditCardPaymentAllocation_paymentTransactionId_idx" ON "CreditCardPaymentAllocation"("paymentTransactionId");
CREATE INDEX IF NOT EXISTS "CreditCardPaymentAllocation_invoiceId_idx" ON "CreditCardPaymentAllocation"("invoiceId");

DO $$ BEGIN
  ALTER TABLE "MonthlyBill" ADD CONSTRAINT "MonthlyBill_creditCardId_fkey" FOREIGN KEY ("creditCardId") REFERENCES "CreditCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "CreditCard" ADD CONSTRAINT "CreditCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "CreditCardInvoice" ADD CONSTRAINT "CreditCardInvoice_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "CreditCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  ALTER TABLE "CreditCardInvoice" ADD CONSTRAINT "CreditCardInvoice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  ALTER TABLE "CreditCardInvoice" ADD CONSTRAINT "CreditCardInvoice_linkedBillId_fkey" FOREIGN KEY ("linkedBillId") REFERENCES "MonthlyBill"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "CreditCardTransaction" ADD CONSTRAINT "CreditCardTransaction_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "CreditCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  ALTER TABLE "CreditCardTransaction" ADD CONSTRAINT "CreditCardTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  ALTER TABLE "CreditCardTransaction" ADD CONSTRAINT "CreditCardTransaction_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "CreditCardInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "CreditCardInstallment" ADD CONSTRAINT "CreditCardInstallment_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "CreditCardTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  ALTER TABLE "CreditCardInstallment" ADD CONSTRAINT "CreditCardInstallment_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "CreditCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  ALTER TABLE "CreditCardInstallment" ADD CONSTRAINT "CreditCardInstallment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  ALTER TABLE "CreditCardInstallment" ADD CONSTRAINT "CreditCardInstallment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "CreditCardInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "CreditCardPaymentAllocation" ADD CONSTRAINT "CreditCardPaymentAllocation_paymentTransactionId_fkey" FOREIGN KEY ("paymentTransactionId") REFERENCES "CreditCardTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  ALTER TABLE "CreditCardPaymentAllocation" ADD CONSTRAINT "CreditCardPaymentAllocation_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "CreditCardInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  ALTER TABLE "CreditCardPaymentAllocation" ADD CONSTRAINT "CreditCardPaymentAllocation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
