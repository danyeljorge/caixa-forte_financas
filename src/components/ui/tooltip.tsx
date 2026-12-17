"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface TooltipContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
}

const TooltipContext = React.createContext<TooltipContextValue | null>(null);

export function TooltipProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function Tooltip({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);

  return (
    <TooltipContext.Provider value={{ open, setOpen }}>
      <div className="relative inline-flex items-center">{children}</div>
    </TooltipContext.Provider>
  );
}

export function TooltipTrigger({
  render,
  children,
}: {
  render?: React.ReactElement;
  children?: React.ReactNode;
}) {
  const ctx = React.useContext(TooltipContext);

  const handlers = {
    onMouseEnter: () => ctx?.setOpen(true),
    onMouseLeave: () => ctx?.setOpen(false),
    onFocus: () => ctx?.setOpen(true),
    onBlur: () => ctx?.setOpen(false),
  };

  if (render && React.isValidElement(render)) {
    const existingProps = render.props as Record<string, unknown>;
    return React.cloneElement(render, {
      ...handlers,
      onMouseEnter: (e: React.MouseEvent) => {
        handlers.onMouseEnter();
        if (typeof existingProps.onMouseEnter === "function") {
          existingProps.onMouseEnter(e);
        }
      },
      onMouseLeave: (e: React.MouseEvent) => {
        handlers.onMouseLeave();
        if (typeof existingProps.onMouseLeave === "function") {
          existingProps.onMouseLeave(e);
        }
      },
    } as Record<string, unknown>);
  }

  return (
    <span {...handlers} className="inline-flex">
      {children}
    </span>
  );
}

export function TooltipContent({
  className,
  children,
}: React.HTMLAttributes<HTMLDivElement>) {
  const ctx = React.useContext(TooltipContext);
  if (!ctx?.open) return null;

  return (
    <div
      role="tooltip"
      className={cn(
        "pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#141010] px-2.5 py-1 text-[11px] font-medium text-white shadow-md dark:bg-[#E3E2DF] dark:text-[#121412]",
        className
      )}
    >
      {children}
    </div>
  );
}
