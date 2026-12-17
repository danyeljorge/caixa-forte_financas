"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: DialogProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className={cn(
          "w-full max-w-lg rounded-t-3xl border border-[#D1C4C1]/70 bg-white p-6 shadow-2xl sm:rounded-3xl max-h-[90vh] overflow-y-auto dark:border-[#4E4543] dark:bg-[#1B1C1A]",
          className
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-headline text-lg font-bold text-[#1B1C1A] dark:text-[#E3E2DF]">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-xs text-[#4E4543] dark:text-[#9A8E8B]">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#4E4543] hover:bg-[#EFEEEA] hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28] dark:hover:text-[#E3E2DF]"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
