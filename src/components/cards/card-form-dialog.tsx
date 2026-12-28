"use client";

import * as React from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BANK_PRESETS, CARD_BRANDS, getBankPreset } from "@/lib/card-brands";
import { BankLogo } from "@/components/cards/bank-badge";
import type { CreditCardItem } from "@/components/cards/credit-card-visual";

interface UnlinkedBill {
  id: string;
  title: string;
  amount: number;
  dueDay: number;
}

interface CardFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingCard: CreditCardItem | null;
  unlinkedBills?: UnlinkedBill[];
  onSaved: () => void;
}

export function CardFormDialog({
  open,
  onOpenChange,
  editingCard,
  unlinkedBills = [],
  onSaved,
}: CardFormDialogProps) {
  const [name, setName] = React.useState("");
  const [bankCode, setBankCode] = React.useState("nubank");
  const [institution, setInstitution] = React.useState("Nubank");
  const [brand, setBrand] = React.useState("Mastercard");
  const [totalLimit, setTotalLimit] = React.useState("");
  const [initialUsedLimit, setInitialUsedLimit] = React.useState("0");
  const [initialOpenInvoiceAmount, setInitialOpenInvoiceAmount] = React.useState("0");
  const [initialExcessCredit, setInitialExcessCredit] = React.useState("0");
  const [closingDay, setClosingDay] = React.useState("8");
  const [dueDay, setDueDay] = React.useState("15");
  const [color, setColor] = React.useState("#820AD1");
  const [excessCreditAsLimit, setExcessCreditAsLimit] = React.useState(true);
  const [isActive, setIsActive] = React.useState(true);
  const [notes, setNotes] = React.useState("");
  const [linkExistingBillId, setLinkExistingBillId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingCard) {
      setName(editingCard.name);
      setBankCode(editingCard.bankCode || "other");
      setInstitution(editingCard.institution);
      setBrand(editingCard.brand || "");
      setTotalLimit(String(editingCard.totalLimit));
      setClosingDay(String(editingCard.closingDay));
      setDueDay(String(editingCard.dueDay));
      setColor(editingCard.color);
      setExcessCreditAsLimit(editingCard.excessCreditAsLimit);
      setIsActive(editingCard.isActive);
      setNotes(editingCard.notes || "");
      setInitialUsedLimit("0");
      setInitialOpenInvoiceAmount("0");
      setInitialExcessCredit("0");
      setLinkExistingBillId("");
    } else {
      const nubank = getBankPreset("nubank");
      setName("");
      setBankCode(nubank.code);
      setInstitution(nubank.name);
      setBrand("Mastercard");
      setTotalLimit("");
      setInitialUsedLimit("0");
      setInitialOpenInvoiceAmount("0");
      setInitialExcessCredit("0");
      setClosingDay("8");
      setDueDay("15");
      setColor(nubank.primaryColor);
      setExcessCreditAsLimit(true);
      setIsActive(true);
      setNotes("");
      setLinkExistingBillId("");
    }
  }, [open, editingCard]);

  function handleSelectBank(code: string) {
    const preset = getBankPreset(code);
    setBankCode(preset.code);
    if (preset.code !== "other") {
      setInstitution(preset.name);
      if (!name.trim()) {
        setName(preset.name);
      }
    }
    setColor(preset.primaryColor);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const url = editingCard
        ? `/api/credit-cards/${editingCard.id}`
        : "/api/credit-cards";
      const method = editingCard ? "PATCH" : "POST";

      const payload = editingCard
        ? {
            name: name.trim(),
            bankCode,
            institution: institution.trim(),
            brand: brand.trim() || null,
            totalLimit: Number(totalLimit),
            closingDay: Number(closingDay),
            dueDay: Number(dueDay),
            color,
            excessCreditAsLimit,
            isActive,
            notes: notes.trim() || null,
          }
        : {
            name: name.trim(),
            bankCode,
            institution: institution.trim(),
            brand: brand.trim() || null,
            totalLimit: Number(totalLimit),
            initialUsedLimit: Number(initialUsedLimit || 0),
            initialOpenInvoiceAmount: Number(initialOpenInvoiceAmount || 0),
            initialExcessCredit: Number(initialExcessCredit || 0),
            closingDay: Number(closingDay),
            dueDay: Number(dueDay),
            color,
            excessCreditAsLimit,
            isActive,
            notes: notes.trim() || null,
            linkExistingBillId: linkExistingBillId || null,
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Erro ao salvar cartão.");
        return;
      }

      onOpenChange(false);
      onSaved();
    } catch {
      setError("Erro de conexão ao salvar cartão.");
    } finally {
      setSaving(false);
    }
  }

  const preset = getBankPreset(bankCode);

  return (
    <Dialog
      open={open}
      onClose={() => onOpenChange(false)}
      title={editingCard ? "Editar Cartão de Crédito" : "Novo Cartão de Crédito"}
      description="Controle financeiro pessoal — nunca solicitamos número do cartão, CVV ou senha."
      className="max-w-2xl max-h-[90vh] overflow-y-auto"
    >

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Seletor de Bancos Personalizados */}
          <div className="space-y-2">
            <Label>Instituição Financeira</Label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {BANK_PRESETS.map((b) => {
                const selected = bankCode === b.code;
                return (
                  <button
                    key={b.code}
                    type="button"
                    onClick={() => handleSelectBank(b.code)}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-xs font-medium transition-all ${
                      selected
                        ? "border-[#AC3400] bg-[#AC3400]/10 dark:border-[#FFB59D] dark:bg-[#FFB59D]/10 ring-2 ring-[#AC3400]/30"
                        : "border-[#E5E2DD] dark:border-white/10 hover:bg-[#F5F4F0] dark:hover:bg-white/5"
                    }`}
                  >
                    <BankLogo bankCode={b.code} className="h-8 w-8" />
                    <span className="truncate w-full text-center">{b.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mini Preview do Cartão */}
          <div
            className="rounded-2xl p-4 text-white flex items-center justify-between shadow-sm"
            style={{
              background: `linear-gradient(135deg, ${color || preset.primaryColor} 0%, ${
                preset.code === "other" ? "#0F172A" : preset.secondaryColor
              } 100%)`,
            }}
          >
            <div className="flex items-center gap-3">
              <BankLogo bankCode={bankCode} className="h-9 w-9" />
              <div>
                <p className="text-[11px] uppercase tracking-wider opacity-80">
                  {institution || preset.name}
                </p>
                <p className="font-bold text-base">
                  {name.trim() || "Apelido do Cartão"}
                </p>
              </div>
            </div>
            {brand && (
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
                {brand}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="card-name">Nome ou Apelido *</Label>
              <Input
                id="card-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Nubank Principal"
                required
              />
            </div>
            <div>
              <Label htmlFor="card-institution">Nome do Banco *</Label>
              <Input
                id="card-institution"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Ex: Nubank"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="card-brand">Bandeira (opcional)</Label>
              <select
                id="card-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-[#D1C4C1] dark:border-white/15 bg-white dark:bg-[#0F1219] px-3 py-2 text-sm"
              >
                <option value="">Sem bandeira</option>
                {CARD_BRANDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="card-limit">Limite Total (R$) *</Label>
              <Input
                id="card-limit"
                type="number"
                step="0.01"
                min="1"
                value={totalLimit}
                onChange={(e) => setTotalLimit(e.target.value)}
                placeholder="1000.00"
                required
              />
            </div>
            <div>
              <Label htmlFor="card-color">Cor do Cartão</Label>
              <div className="flex items-center gap-2">
                <input
                  id="card-color"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-10 w-12 rounded-xl border border-[#D1C4C1] dark:border-white/15 cursor-pointer bg-transparent p-1"
                />
                <Input
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="card-closing">Dia de Fechamento *</Label>
              <Input
                id="card-closing"
                type="number"
                min="1"
                max="31"
                value={closingDay}
                onChange={(e) => setClosingDay(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="card-due">Dia de Vencimento *</Label>
              <Input
                id="card-due"
                type="number"
                min="1"
                max="31"
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                required
              />
            </div>
          </div>

          {!editingCard && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl bg-[#F7F5F2] dark:bg-white/[0.03] p-3 border border-[#E5E2DD] dark:border-white/10">
              <div>
                <Label htmlFor="card-used">Limite Utilizado Inicial (R$)</Label>
                <Input
                  id="card-used"
                  type="number"
                  step="0.01"
                  min="0"
                  value={initialUsedLimit}
                  onChange={(e) => setInitialUsedLimit(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="card-open-inv">Fatura em Aberto Inicial (R$)</Label>
                <Input
                  id="card-open-inv"
                  type="number"
                  step="0.01"
                  min="0"
                  value={initialOpenInvoiceAmount}
                  onChange={(e) => setInitialOpenInvoiceAmount(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="card-excess">Crédito Excedente Inicial (R$)</Label>
                <Input
                  id="card-excess"
                  type="number"
                  step="0.01"
                  min="0"
                  value={initialExcessCredit}
                  onChange={(e) => setInitialExcessCredit(e.target.value)}
                />
              </div>
            </div>
          )}

          {!editingCard && unlinkedBills.length > 0 && (
            <div>
              <Label htmlFor="card-link-bill">
                Vincular conta a pagar existente (opcional — evita duplicidade)
              </Label>
              <select
                id="card-link-bill"
                value={linkExistingBillId}
                onChange={(e) => setLinkExistingBillId(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-[#D1C4C1] dark:border-white/15 bg-white dark:bg-[#0F1219] px-3 py-2 text-sm mt-1"
              >
                <option value="">Não vincular (criar nova fatura automática)</option>
                {unlinkedBills.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} — R$ {b.amount.toFixed(2)} (dia {b.dueDay})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={excessCreditAsLimit}
                onChange={(e) => setExcessCreditAsLimit(e.target.checked)}
                className="rounded border-[#D1C4C1]"
              />
              <span>
                Crédito excedente (pagamento a maior) amplia o limite disponível
              </span>
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-[#D1C4C1]"
              />
              <span>Cartão ativo</span>
            </label>
          </div>

          <div>
            <Label htmlFor="card-notes">Observações (opcional)</Label>
            <Input
              id="card-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Cartão usado para assinaturas e faculdade"
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 font-medium">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Salvando..." : editingCard ? "Salvar Alterações" : "Cadastrar Cartão"}
            </Button>
          </div>
        </form>
    </Dialog>
  );
}
