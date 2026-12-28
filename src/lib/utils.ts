import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number | string | null | undefined): string {
  const raw = typeof value === "string" ? parseFloat(value) : Number(value ?? 0);
  const safe = Number.isFinite(raw) ? raw : 0;
  // Evita exibir "-R$ 0,00" para valores negativos próximos de zero
  const normalized = Math.abs(safe) < 0.005 ? 0 : safe;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(normalized);
}

export function formatDateBR(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
  }).format(d);
}

export function getCurrentReferenceMonth(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? String(now.getUTCFullYear());
  const month = parts.find((p) => p.type === "month")?.value ?? String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function getCurrentDaySP(): number {
  const now = new Date();
  const dayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
  }).format(now);
  const parsed = parseInt(dayStr, 10);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 31 ? parsed : now.getUTCDate();
}

export function getCurrentDateInputSP(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function parseExpenseDateInput(dateStr?: string | null): {
  spentAt: Date;
  referenceMonth: string;
} {
  const target =
    dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
      ? dateStr
      : getCurrentDateInputSP();
  return {
    spentAt: new Date(`${target}T12:00:00.000Z`),
    referenceMonth: target.slice(0, 7),
  };
}

export const EXPENSE_CATEGORIES = [
  "Alimentação",
  "Mercado",
  "Transporte",
  "Saúde",
  "Lazer",
  "Moradia",
  "Vestuário",
  "Educação",
  "Assinaturas",
  "Outros",
] as const;

export function formatReferenceMonth(referenceMonth: string): string {
  const [yearStr, monthStr] = referenceMonth.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month) return referenceMonth;

  const date = new Date(Date.UTC(year, month - 1, 1));
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function getMonthDateRange(referenceMonth: string): { start: Date; end: Date } {
  const [yearStr, monthStr] = referenceMonth.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  return { start, end };
}

export function buildDueDateForMonth(referenceMonth: string, day: number): Date {
  const [yearStr, monthStr] = referenceMonth.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const clampedDay = Math.min(Math.max(1, day), lastDay);
  return new Date(Date.UTC(year, month - 1, clampedDay, 12, 0, 0));
}

export function addMonthsUTC(baseDateStr: string, monthsToAdd: number): Date {
  const [yearStr, monthStr, dayStr] = baseDateStr.split("-");
  const baseYear = Number(yearStr);
  const baseMonth = Number(monthStr) - 1;
  const baseDay = Number(dayStr);

  const targetMonthIndex = baseMonth + monthsToAdd;
  const targetYear = baseYear + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;

  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, normalizedMonth + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(baseDay, lastDayOfTargetMonth);

  return new Date(Date.UTC(targetYear, normalizedMonth, clampedDay, 12, 0, 0));
}
