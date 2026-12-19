"use client";

import * as React from "react";
import { ArrowRightLeft, AlertTriangle, CheckCircle2, Loader2, Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive" | "convert";
  onConfirm: () => Promise<void> | void;
}

interface ConfirmDialogProps {
  state: ConfirmDialogState | null;
  onClose: () => void;
}

export function ConfirmDialog({ state, onClose }: ConfirmDialogProps) {
  const [loading, setLoading] = React.useState(false);

  async function handleConfirm() {
    if (!state || loading) return;
    setLoading(true);
    try {
      await state.onConfirm();
      onClose();
    } finally {
      setLoading(false);
    }
  }

  const variant = state?.variant ?? "default";

  return (
    <Dialog
      open={Boolean(state)}
      onClose={() => {
        if (!loading) onClose();
      }}
      title=""
      className="max-w-md"
    >
      {state && (
        <div className="-mt-6 space-y-4">
          <div className="flex items-start gap-3.5 pr-6">
            <div
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                variant === "destructive"
                  ? "bg-[#FFDAD6] text-[#BA1A1A] dark:bg-[#93000A]/40 dark:text-[#FFB4AB]"
                  : variant === "convert"
                  ? "bg-[#FFF4E5] text-[#B45309] dark:bg-[#2F2414] dark:text-[#FBBF24]"
                  : "bg-[#E3F5EE] text-[#0E7C5B] dark:bg-[#0E7C5B]/20 dark:text-[#6EE7B7]"
              )}
            >
              {variant === "destructive" ? (
                <Trash2 className="h-5 w-5" />
              ) : variant === "convert" ? (
                <ArrowRightLeft className="h-5 w-5" />
              ) : variant === "default" ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
            </div>

            <div className="space-y-1">
              <h3 className="font-headline text-base font-bold text-[#1B1C1A] dark:text-[#E3E2DF] sm:text-lg">
                {state.title}
              </h3>
              <p className="text-xs leading-relaxed text-[#4E4543] dark:text-[#9A8E8B] sm:text-sm">
                {state.description}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={onClose}
            >
              {state.cancelLabel ?? "Cancelar"}
            </Button>
            <Button
              type="button"
              variant={variant === "destructive" ? "destructive" : "default"}
              disabled={loading}
              onClick={handleConfirm}
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {state.confirmLabel ?? "Confirmar"}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
