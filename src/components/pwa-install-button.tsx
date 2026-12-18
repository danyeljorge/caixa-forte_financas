"use client";

import * as React from "react";
import Image from "next/image";
import { Download, Share, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "caixa-forte-pwa-banner-dismissed";

function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = React.useState(false);
  const [isIos, setIsIos] = React.useState(false);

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
    const ios =
      /iPad|iPhone|iPod/.test(ua) &&
      !(window as Window & { MSStream?: unknown }).MSStream;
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

  async function triggerInstall(): Promise<"prompted" | "ios" | "unavailable"> {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return "prompted";
    }
    if (isIos) {
      return "ios";
    }
    return "unavailable";
  }

  return {
    canInstall: !isInstalled && (Boolean(deferredPrompt) || isIos),
    triggerInstall,
  };
}

export function PwaInstallBanner() {
  const { canInstall, triggerInstall } = usePwaInstall();
  const [dismissed, setDismissed] = React.useState(true);
  const [showIosTip, setShowIosTip] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const wasDismissed = window.sessionStorage.getItem(DISMISS_KEY) === "1";
    setDismissed(wasDismissed);
  }, []);

  if (!canInstall || dismissed) return null;

  function handleDismiss() {
    setDismissed(true);
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    }
  }

  async function handleInstallClick() {
    const result = await triggerInstall();
    if (result === "ios") {
      setShowIosTip((prev) => !prev);
    }
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[400px] animate-in fade-in-0 slide-in-from-bottom-3 duration-200">
      <div className="rounded-2xl border border-[#D1C4C1]/80 bg-white/95 p-3.5 shadow-[0_10px_30px_rgba(20,16,16,0.12)] backdrop-blur-md dark:border-[#4E4543] dark:bg-[#1B1C1A]/95">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[#141010] shadow-sm">
            <Image
              src="/icons/icon-192x192.png"
              alt="Caixa Forte"
              width={44}
              height={44}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1">
            <p className="font-headline text-sm font-bold leading-tight text-[#1B1C1A] dark:text-[#E3E2DF]">
              Instalar Aplicativo
            </p>
            <p className="mt-0.5 text-xs leading-snug text-[#4E4543] dark:text-[#9A8E8B]">
              Acesse com um toque na tela inicial
            </p>
          </div>

          <button
            type="button"
            onClick={handleInstallClick}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0E7C5B] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#084C37]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Instalar</span>
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            className="shrink-0 rounded-lg p-1 text-[#7F7572] transition-colors hover:bg-[#EFEEEA] hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28] dark:hover:text-[#E3E2DF]"
            aria-label="Fechar aviso de instalação"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {showIosTip && (
          <div className="mt-2.5 border-t border-[#D1C4C1]/50 pt-2 text-[11px] leading-relaxed text-[#4E4543] dark:border-[#4E4543]/50 dark:text-[#9A8E8B]">
            No Safari, toque em{" "}
            <span className="inline-flex items-center gap-0.5 font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
              <Share className="h-3 w-3" /> Compartilhar
            </span>{" "}
            e depois em <strong>&ldquo;Adicionar à Tela de Início&rdquo;</strong>.
          </div>
        )}
      </div>
    </div>
  );
}

export function PwaInstallButton({ className }: { className?: string }) {
  const { canInstall, triggerInstall } = usePwaInstall();
  const [showIosTip, setShowIosTip] = React.useState(false);

  if (!canInstall) return null;

  async function handleInstall() {
    const result = await triggerInstall();
    if (result === "ios") {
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
