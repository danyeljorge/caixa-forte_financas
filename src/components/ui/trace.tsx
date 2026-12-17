"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Trace({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="trace"
      className={cn(
        "flex flex-col gap-1.5 rounded-xl border border-[#D1C4C1]/50 bg-[#FAF9F5]/80 px-3 py-2 text-xs dark:border-[#4E4543]/50 dark:bg-[#171816]/80",
        className
      )}
      {...props}
    />
  );
}

interface TraceCollapsibleContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
}

const TraceCollapsibleContext =
  React.createContext<TraceCollapsibleContextValue | null>(null);

export function TraceCollapsible({
  open: controlledOpen,
  onOpenChange,
  defaultOpen = false,
  children,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  return (
    <TraceCollapsibleContext.Provider value={{ open, setOpen }}>
      <div className="flex flex-col">{children}</div>
    </TraceCollapsibleContext.Provider>
  );
}

export function TraceCollapsibleTrigger({
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const ctx = React.useContext(TraceCollapsibleContext);
  return (
    <button
      type="button"
      onClick={() => ctx?.setOpen(!ctx.open)}
      className={cn(
        "flex w-full items-center justify-between gap-2 text-left transition-opacity hover:opacity-80",
        className
      )}
      {...props}
    >
      <div className="flex items-center gap-2 min-w-0">{children}</div>
      <ChevronRight
        className={cn(
          "h-3.5 w-3.5 shrink-0 text-[#7F7572] transition-transform duration-150",
          ctx?.open && "rotate-90"
        )}
      />
    </button>
  );
}

export function TraceCollapsibleContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const ctx = React.useContext(TraceCollapsibleContext);
  if (!ctx?.open) return null;

  return (
    <div
      className={cn(
        "mt-1.5 border-l border-[#D1C4C1]/70 pl-3 text-[11px] leading-relaxed text-[#4E4543] dark:border-[#4E4543]/70 dark:text-[#9A8E8B]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function TraceLine({
  className,
  status,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  status?: "running" | "error";
}) {
  return (
    <div
      data-status={status}
      className={cn(
        "flex items-center gap-2 text-xs",
        status === "running"
          ? "text-[#0E7C5B] dark:text-[#6EE7B7]"
          : status === "error"
            ? "text-[#BA1A1A] dark:text-[#FFB4AB]"
            : "text-[#4E4543] dark:text-[#9A8E8B]",
        className
      )}
      {...props}
    />
  );
}

export function TraceIcon({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center [&_svg]:h-3.5 [&_svg]:w-3.5",
        className
      )}
      {...props}
    />
  );
}

export function TraceTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn("truncate font-medium", className)} {...props} />
  );
}
