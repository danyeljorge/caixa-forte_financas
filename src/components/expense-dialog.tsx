"use client";

import * as React from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EXPENSE_CATEGORIES, getCurrentDateInputSP } from "@/lib/utils";
import { invalidateCache } from "@/lib/client-cache";

export interface ExpenseFormItem {
  id: string;
  title: string;
  amount: number;
  category: string;
  spentAt: string;
}

interface ExpenseDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: (referenceMonth: string) => void | Promise<void>;
  editingExpense?: ExpenseFormItem | null;
}

function toDateInputValue(isoOrDate?: string): string {
  if (!isoOrDate) return getCurrentDateInputSP();
  if (/^\d{4}-\d{2}-\d{2}/.test(isoOrDate)) {
    return isoOrDate.slice(0, 10);
  }
  return getCurrentDateInputSP();
}

export function ExpenseDialog({
  open,
  onClose,
  onSaved,
  editingExpense,
}: ExpenseDialogProps) {
  const [title, setTitle] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [category, setCategory] = React.useState<string>(EXPENSE_CATEGORIES[0]);
  const [spentAt, setSpentAt] = React.useState(getCurrentDateInputSP);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmount(String(editingExpense.amount));
      setCategory(editingExpense.category || EXPENSE_CATEGORIES[0]);
      setSpentAt(toDateInputValue(editingExpense.spentAt));
    } else {
      setTitle("");
      setAmount("");
      setCategory(EXPENSE_CATEGORIES[0]);
      setSpentAt(getCurrentDateInputSP());
    }
  }, [open, editingExpense]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        amount: parseFloat(amount),
        category,
        spentAt,
      };
      const url = editingExpense
        ? `/api/expenses/${editingExpense.id}`
        : "/api/expenses";
      const method = editingExpense ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        referenceMonth?: string;
      };

      if (!res.ok) {
        setError(json.error || "Não foi possível salvar o gasto.");
        return;
      }

      const targetMonth = json.referenceMonth || spentAt.slice(0, 7);
      invalidateCache("dashboard:");
      invalidateCache("expenses:");
      onClose();
      await onSaved(targetMonth);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingExpense ? "Editar Gasto" : "Novo Gasto"}
      description="Lançamento avulso já pago — entra no extrato e é descontado automaticamente do saldo."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] px-3 py-2 text-xs font-medium text-[#93000A]">
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <Label>Descrição do gasto</Label>
          <Input
            required
            placeholder="Ex: Supermercado, Uber, Almoço, Farmácia..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Valor (R$)</Label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="45.90"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Data do gasto</Label>
            <Input
              type="date"
              required
              value={spentAt}
              onChange={(e) => setSpentAt(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Categoria</Label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="flex h-10 w-full rounded-xl border border-[#D1C4C1] bg-[#FAF9F5] px-3.5 py-2 text-sm text-[#1B1C1A] dark:border-[#4E4543] dark:bg-[#121412] dark:text-[#E3E2DF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7C5B]/30"
          >
            {EXPENSE_CATEGORIES.map((cat) => (
              <option
                key={cat}
                value={cat}
                className="bg-white text-[#1B1C1A] dark:bg-[#1B1C1A] dark:text-[#E3E2DF]"
              >
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Salvando..." : "Salvar Gasto"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
