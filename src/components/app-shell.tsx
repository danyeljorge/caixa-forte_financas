"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  LayoutDashboard,
  Receipt,
  CreditCard,
  Handshake,
  TrendingUp,
  CandlestickChart,
  Wallet,
  Sparkles,
  LogOut,
  Sun,
  Moon,
  MessageSquare,
  Plus,
  Trash2,
  Menu,
  X,
  Target,
  CalendarRange,
  Compass,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/components/providers";
import { PwaInstallButton } from "@/components/pwa-install-button";
import {
  type AdvisorThread,
  THREADS_UPDATED_EVENT,
  deleteAdvisorThread,
  loadAdvisorStore,
} from "@/lib/advisor-history";

const NAV_ITEMS = [
  { href: "/", label: "Início", fullLabel: "Dashboard", icon: LayoutDashboard },
  { href: "/contas", label: "Contas", fullLabel: "Contas & Salário", icon: Receipt },
  { href: "/cartoes", label: "Cartões", fullLabel: "Cartões de Crédito", icon: CreditCard },
  { href: "/dividas", label: "Dívidas", fullLabel: "Dívidas & Serasa", icon: Handshake },
  { href: "/investimentos", label: "Invest.", fullLabel: "Investimentos", icon: TrendingUp },
  { href: "/metas", label: "Plan.", fullLabel: "Planejamento", icon: Compass },
  { href: "/consultor", label: "IA", fullLabel: "Consultor IA", icon: Sparkles, hasDot: true },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const { theme, toggleTheme } = useTheme();
  const [threads, setThreads] = React.useState<AdvisorThread[]>([]);
  const [activeChatId, setActiveChatId] = React.useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const userName = session?.user?.name || "Usuário";
  const userEmail = session?.user?.email || "Plano Pessoal";
  const initials =
    userName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "CF";

  const refreshThreads = React.useCallback(() => {
    const store = loadAdvisorStore(session?.user?.email);
    setThreads(store.threads);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setActiveChatId(params.get("chat"));
    }
  }, [session?.user?.email]);

  React.useEffect(() => {
    refreshThreads();
    const handler = () => refreshThreads();
    window.addEventListener(THREADS_UPDATED_EVENT, handler);
    window.addEventListener("popstate", handler);
    return () => {
      window.removeEventListener(THREADS_UPDATED_EVENT, handler);
      window.removeEventListener("popstate", handler);
    };
  }, [refreshThreads, pathname]);

  React.useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname, activeChatId]);

  React.useEffect(() => {
    if (!mobileMenuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileMenuOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  function renderSidebarContent(isMobile = false) {
    return (
      <>
        <div className="space-y-8 flex flex-col flex-1">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 shadow-sm bg-[#141010]">
                <Image
                  src="/icons/icon-192x192.png"
                  alt="Caixa Forte"
                  width={40}
                  height={40}
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <p className="font-headline text-base font-bold tracking-tight text-[#1B1C1A] dark:text-[#E3E2DF]">
                  CAIXA FORTE
                </p>
                <p className="text-xs font-medium text-[#AC3400] dark:text-[#FFB59D]">
                  Gestão Financeira
                </p>
              </div>
            </div>

            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-full p-2 text-[#4E4543] hover:bg-[#E9E8E4] hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28] dark:hover:text-[#E3E2DF] transition-colors"
                aria-label="Fechar menu"
              >
                <X className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-full p-2 text-[#4E4543] hover:bg-[#E9E8E4] hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28] dark:hover:text-[#E3E2DF] transition-colors"
                title={theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"}
                aria-label="Alternar tema"
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            )}
          </div>

          {/* Primary Navigation */}
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : item.href === "/metas"
                  ? pathname.startsWith("/metas") || pathname.startsWith("/planejamento")
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <div key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => isMobile && setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center justify-between rounded-full px-4 py-2.5 text-[13px] font-semibold transition-all duration-150",
                      isActive
                        ? "bg-[#141010] text-white dark:bg-white dark:text-[#090C15] shadow-sm"
                        : "text-[#4E4543] hover:bg-[#E9E8E4]/70 hover:text-[#1B1C1A] dark:text-[#8E95A8] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F5F8]"
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      <span>{item.fullLabel}</span>
                    </span>
                    {item.hasDot && !isActive && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#AC3400] dark:bg-[#FFB59D]" />
                    )}
                  </Link>

                  {/* Submenu de Investimentos */}
                  {item.href === "/investimentos" && (
                    <div className="mt-1.5 ml-4 pl-3 border-l border-[#D1C4C1]/70 dark:border-[#4E4543]/70 space-y-1">
                      <Link
                        href="/investimentos"
                        onClick={() => isMobile && setMobileMenuOpen(false)}
                        className={cn(
                          "flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[12px] transition-colors",
                          pathname === "/investimentos"
                            ? "bg-[#E9E8E4] text-[#1B1C1A] font-semibold dark:bg-[#292A28] dark:text-[#E3E2DF]"
                            : "text-[#4E4543] hover:bg-[#E9E8E4]/60 hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28]/70 dark:hover:text-[#E3E2DF]"
                        )}
                      >
                        <Wallet className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        <span>Minha Carteira</span>
                      </Link>
                      <Link
                        href="/investimentos/bolsa"
                        onClick={() => isMobile && setMobileMenuOpen(false)}
                        className={cn(
                          "flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[12px] transition-colors",
                          pathname.startsWith("/investimentos/bolsa")
                            ? "bg-[#E9E8E4] text-[#1B1C1A] font-semibold dark:bg-[#292A28] dark:text-[#E3E2DF]"
                            : "text-[#4E4543] hover:bg-[#E9E8E4]/60 hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28]/70 dark:hover:text-[#E3E2DF]"
                        )}
                      >
                        <CandlestickChart className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        <span>Bolsa & Ações</span>
                      </Link>
                    </div>
                  )}

                  {/* Submenu de Planejamento */}
                  {item.href === "/metas" && (
                    <div className="mt-1.5 ml-4 pl-3 border-l border-[#D1C4C1]/70 dark:border-[#4E4543]/70 space-y-1">
                      <Link
                        href="/metas"
                        onClick={() => isMobile && setMobileMenuOpen(false)}
                        className={cn(
                          "flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[12px] transition-colors",
                          pathname.startsWith("/metas")
                            ? "bg-[#E9E8E4] text-[#1B1C1A] font-semibold dark:bg-[#292A28] dark:text-[#E3E2DF]"
                            : "text-[#4E4543] hover:bg-[#E9E8E4]/60 hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28]/70 dark:hover:text-[#E3E2DF]"
                        )}
                      >
                        <Target className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        <span>Metas e Objetivos</span>
                      </Link>
                      <Link
                        href="/planejamento"
                        onClick={() => isMobile && setMobileMenuOpen(false)}
                        className={cn(
                          "flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[12px] transition-colors",
                          pathname.startsWith("/planejamento")
                            ? "bg-[#E9E8E4] text-[#1B1C1A] font-semibold dark:bg-[#292A28] dark:text-[#E3E2DF]"
                            : "text-[#4E4543] hover:bg-[#E9E8E4]/60 hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28]/70 dark:hover:text-[#E3E2DF]"
                        )}
                      >
                        <CalendarRange className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        <span>Previsão Financeira</span>
                      </Link>
                    </div>
                  )}

                  {/* Histórico de Consultas IA (24h) */}
                  {item.href === "/consultor" && threads.length > 0 && (
                    <div className="mt-2 ml-4 pl-3 border-l border-[#D1C4C1]/70 dark:border-[#4E4543]/70 space-y-1">
                      <div className="flex items-center justify-between px-2 py-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7F7572] dark:text-[#9A8E8B]">
                          Recentes (24h)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (isMobile) setMobileMenuOpen(false);
                            router.push(`/consultor?new=${Date.now()}`);
                          }}
                          className="rounded-md p-1 text-[#7F7572] hover:bg-[#E9E8E4] hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28] dark:hover:text-[#E3E2DF] transition-colors"
                          title="Nova consulta"
                          aria-label="Nova consulta"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="space-y-0.5 max-h-48 overflow-y-auto pr-1">
                        {threads.map((thread) => {
                          const isCurrent =
                            pathname === "/consultor" && activeChatId === thread.id;
                          return (
                            <div
                              key={thread.id}
                              className={cn(
                                "group flex items-center justify-between gap-1 rounded-xl px-2.5 py-1.5 text-[12px] transition-colors",
                                isCurrent
                                  ? "bg-[#E9E8E4] text-[#1B1C1A] font-semibold dark:bg-[#292A28] dark:text-[#E3E2DF]"
                                  : "text-[#4E4543] hover:bg-[#E9E8E4]/60 hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28]/70 dark:hover:text-[#E3E2DF]"
                              )}
                            >
                              <Link
                                href={`/consultor?chat=${thread.id}`}
                                onClick={() => isMobile && setMobileMenuOpen(false)}
                                className="flex items-center gap-2 min-w-0 flex-1"
                              >
                                <MessageSquare className="h-3 w-3 shrink-0 opacity-70" />
                                <span className="truncate">{thread.title}</span>
                              </Link>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  deleteAdvisorThread(session?.user?.email, thread.id);
                                  if (isCurrent) {
                                    router.push("/consultor");
                                  }
                                }}
                                className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-[#7F7572] hover:text-[#BA1A1A] dark:text-[#9A8E8B] dark:hover:text-[#FFB4AB] transition-opacity"
                                title="Excluir consulta"
                                aria-label="Excluir consulta"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Footer Profile / Sign out */}
        <div className="mt-6 space-y-3 pt-4 border-t border-[#D1C4C1]/60 dark:border-[#4E4543]/60 shrink-0">
          <PwaInstallButton />
          <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-full bg-[#141010] text-white dark:bg-[#E3E2DF] dark:text-[#121412] flex items-center justify-center text-xs font-bold shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1B1C1A] dark:text-[#E3E2DF] truncate">
                {userName}
              </p>
              <p className="text-[11px] text-[#7F7572] dark:text-[#9A8E8B] truncate">
                {userEmail}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="rounded-full p-2 text-[#4E4543] hover:bg-[#E9E8E4] hover:text-[#BA1A1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28] dark:hover:text-[#FFB4AB] transition-colors"
            title="Sair da conta"
            aria-label="Sair da conta"
          >
            <LogOut className="h-4 w-4" />
          </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#FAF9F5] text-[#1B1C1A] dark:bg-[#090C15] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(99,102,241,0.12),transparent_50%),radial-gradient(ellipse_at_bottom_left,rgba(16,185,129,0.08),transparent_45%)] dark:text-[#F4F5F8] flex flex-col lg:flex-row transition-colors duration-150">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 overflow-y-auto bg-[#F5F4F0] border-r border-[#D1C4C1]/60 dark:bg-[#0D101B]/95 dark:border-white/[0.07] justify-between p-6">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Lateral Drawer (fechado por padrão) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Menu lateral"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col justify-between overflow-y-auto bg-[#F5F4F0] border-r border-[#D1C4C1]/60 dark:bg-[#0D101B] dark:border-white/[0.07] p-6 shadow-xl transition-transform duration-200 ease-out lg:hidden",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {renderSidebarContent(true)}
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#D1C4C1]/60 bg-[#FAF9F5]/95 dark:border-white/[0.07] dark:bg-[#090C15]/90 px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-xl p-2 text-[#1B1C1A] hover:bg-[#EFEEEA] dark:text-[#E3E2DF] dark:hover:bg-[#292A28] transition-colors"
            aria-label="Abrir menu lateral"
            aria-expanded={mobileMenuOpen}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="h-9 w-9 rounded-xl overflow-hidden shrink-0 bg-[#141010]">
            <Image
              src="/icons/icon-192x192.png"
              alt="Caixa Forte"
              width={36}
              height={36}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="leading-tight">
            <span className="font-headline text-sm font-bold tracking-tight text-[#1B1C1A] dark:text-[#E3E2DF] block">
              CAIXA FORTE
            </span>
            <span className="text-[11px] font-medium text-[#AC3400] dark:text-[#FFB59D]">
              Gestão Financeira
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-full p-2 text-[#4E4543] hover:bg-[#EFEEEA] dark:text-[#9A8E8B] dark:hover:bg-[#292A28]"
            aria-label="Alternar tema"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="rounded-full p-2 text-[#4E4543] hover:bg-[#EFEEEA] hover:text-[#BA1A1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28] dark:hover:text-[#FFB4AB]"
            aria-label="Sair"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 lg:pl-64 pb-10">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
