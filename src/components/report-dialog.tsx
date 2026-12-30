"use client";

import * as React from "react";
import { BarChart3, FileDown, Loader2, Receipt } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ReportDialogProps {
  open: boolean;
  onClose: () => void;
  defaultMonth: string;
}

export function ReportDialog({ open, onClose, defaultMonth }: ReportDialogProps) {
  const [includeAdvisor, setIncludeAdvisor] = React.useState(true);
  const [includeStatement, setIncludeStatement] = React.useState(true);
  const [periodMode, setPeriodMode] = React.useState<"month" | "custom">("month");
  const [from, setFrom] = React.useState(`${defaultMonth}-01`);
  const [to, setTo] = React.useState(`${defaultMonth}-28`);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setFrom(`${defaultMonth}-01`);
    const [year, month] = defaultMonth.split("-").map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    setTo(`${defaultMonth}-${String(lastDay).padStart(2, "0")}`);
  }, [open, defaultMonth]);

  async function handleDownload() {
    if (!includeAdvisor && !includeStatement) {
      setError("Selecione pelo menos um relatório.");
      return;
    }
    const start = periodMode === "month" ? `${defaultMonth}-01` : from;
    const end = periodMode === "month" ? `${defaultMonth}-28` : to;
    if (periodMode === "month") {
      const [year, month] = defaultMonth.split("-").map(Number);
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      // Garante o último dia do mês sem depender do calendário do navegador.
      setTo(`${defaultMonth}-${String(lastDay).padStart(2, "0")}`);
      return download(start, `${defaultMonth}-${String(lastDay).padStart(2, "0")}`);
    }
    if (!from || !to || from > to) {
      setError("Informe um período válido.");
      return;
    }
    return download(start, end);
  }

  async function download(start: string, end: string) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        from: start,
        to: end,
        statement: String(includeStatement),
        advisor: String(includeAdvisor),
      });
      const res = await fetch(`/api/reports/pdf?${params}`);
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setError(json.error || "Não foi possível gerar o relatório.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `relatorio-financeiro-${start}-${end}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      onClose();
    } catch {
      setError("Erro de conexão ao gerar o relatório.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Baixar relatório em PDF" description="Escolha o conteúdo e o período do relatório.">
      <div className="space-y-4">
        {error && <div className="rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] px-3 py-2 text-xs font-medium text-[#93000A]">{error}</div>}

        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => setIncludeAdvisor((v) => !v)} className={cn("rounded-2xl border p-4 text-left transition", includeAdvisor ? "border-[#0E7C5B] bg-[#E3F5EE] dark:bg-[#0E7C5B]/15" : "border-[#D1C4C1] dark:border-white/10")}>
            <BarChart3 className="mb-2 h-5 w-5 text-[#0E7C5B]" />
            <p className="text-sm font-bold">Relatório financeiro</p>
            <p className="mt-1 text-xs text-[#7F7572]">Resumo e indicadores calculados pelo sistema.</p>
          </button>
          <button type="button" onClick={() => setIncludeStatement((v) => !v)} className={cn("rounded-2xl border p-4 text-left transition", includeStatement ? "border-[#0E7C5B] bg-[#E3F5EE] dark:bg-[#0E7C5B]/15" : "border-[#D1C4C1] dark:border-white/10")}>
            <Receipt className="mb-2 h-5 w-5 text-[#0E7C5B]" />
            <p className="text-sm font-bold">Extrato</p>
            <p className="mt-1 text-xs text-[#7F7572]">Movimentações e compras por cartão.</p>
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-semibold">Período</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setPeriodMode("month")} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", periodMode === "month" ? "bg-[#141010] text-white" : "bg-[#EFEEEA] text-[#4E4543]")}>Mês atual</button>
            <button type="button" onClick={() => setPeriodMode("custom")} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", periodMode === "custom" ? "bg-[#141010] text-white" : "bg-[#EFEEEA] text-[#4E4543]")}>Período personalizado</button>
          </div>
          {periodMode === "custom" && <div className="grid grid-cols-2 gap-3"><label className="space-y-1 text-xs font-medium">De<input className="mt-1 h-10 w-full rounded-xl border border-[#D1C4C1] bg-transparent px-3 text-sm" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="space-y-1 text-xs font-medium">Até<input className="mt-1 h-10 w-full rounded-xl border border-[#D1C4C1] bg-transparent px-3 text-sm" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>}
        </div>

        <Button type="button" className="w-full" onClick={handleDownload} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
          {loading ? "Gerando relatório..." : "Gerar e baixar PDF"}
        </Button>
      </div>
    </Dialog>
  );
}
