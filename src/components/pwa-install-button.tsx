"use client";

import * as React from "react";
import { Download, Share, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaInstallButton({ className }: { className?: string }) {
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = React.useState(false);
  const [isIos, setIsIos] = React.useState(false);
  const [showIosTip, setShowIosTip] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const ua = window.navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream;
    setIsIos(ios);

    function handleBeforeInstall(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (isInstalled) return null;
  if (!deferredPrompt && !isIos) return null;

  async function handleInstall() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIos) {
      setShowIosTip((prev) => !prev);
    }
  }

  return (
    <div className={cn("space-y-2", className)}>
      <button
        type="button"
        onClick={handleInstall}
        className="flex w-full items-center justify-center gap-2 rounded-full border border-[#0E7C5B]/30 bg-[#E3F5EE] px-4 py-2 text-xs font-semibold text-[#084C37] transition-colors hover:bg-[#d2efe4] dark:border-[#0E7C5B]/40 dark:bg-[#0E7C5B]/20 dark:text-[#6EE7B7] dark:hover:bg-[#0E7C5B]/30"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>Instalar App no Celular</span>
      </button>

      {showIosTip && (
        <div className="relative rounded-xl border border-[#D1C4C1]/70 bg-white p-3 pr-7 text-[11px] leading-relaxed text-[#4E4543] shadow-sm dark:border-[#4E4543] dark:bg-[#121412] dark:text-[#9A8E8B]">
          <button
            type="button"
            onClick={() => setShowIosTip(false)}
            className="absolute right-2 top-2 rounded p-0.5 hover:bg-[#EFEEEA] dark:hover:bg-[#292A28]"
            aria-label="Fechar dica"
          >
            <X className="h-3 w-3" />
          </button>
          No Safari, toque em{" "}
          <span className="inline-flex items-center gap-0.5 font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
            <Share className="h-3 w-3" /> Compartilhar
          </span>{" "}
          e depois em <strong>&ldquo;Adicionar à Tela de Início&rdquo;</strong>.
        </div>
      )}
    </div>
  );
}
