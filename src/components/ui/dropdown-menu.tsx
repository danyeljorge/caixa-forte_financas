"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface DropdownContextValue {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const DropdownContext = React.createContext<DropdownContextValue | null>(null);

export function DropdownMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <DropdownContext.Provider value={{ open, setOpen }}>
      <div ref={containerRef} className="relative inline-flex">
        {children}
      </div>
    </DropdownContext.Provider>
  );
}

export function DropdownMenuTrigger({
  render,
  children,
}: {
  render?: React.ReactElement;
  children?: React.ReactNode;
}) {
  const ctx = React.useContext(DropdownContext);

  function toggle(e: React.MouseEvent) {
    e.stopPropagation();
    ctx?.setOpen((prev) => !prev);
  }

  if (render && React.isValidElement(render)) {
    const existingProps = render.props as Record<string, unknown>;
    return React.cloneElement(render, {
      "aria-expanded": ctx?.open ?? false,
      onClick: (e: React.MouseEvent) => {
        toggle(e);
        if (typeof existingProps.onClick === "function") {
          existingProps.onClick(e);
        }
      },
    } as Record<string, unknown>);
  }

  return (
    <button type="button" onClick={toggle} aria-expanded={ctx?.open ?? false}>
      {children}
    </button>
  );
}

export function DropdownMenuContent({
  className,
  align = "start",
  side = "bottom",
  children,
}: React.HTMLAttributes<HTMLDivElement> & {
  align?: "start" | "end";
  side?: "top" | "bottom";
}) {
  const ctx = React.useContext(DropdownContext);
  if (!ctx?.open) return null;

  return (
    <div
      role="menu"
      className={cn(
        "absolute z-50 min-w-[12rem] rounded-xl border border-[#D1C4C1]/80 bg-white p-1.5 text-sm shadow-lg dark:border-[#4E4543] dark:bg-[#1B1C1A]",
        side === "top" ? "bottom-full mb-2" : "top-full mt-2",
        align === "end" ? "right-0" : "left-0",
        className
      )}
    >
      {children}
    </div>
  );
}

export function DropdownMenuItem({
  className,
  onClick,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const ctx = React.useContext(DropdownContext);

  return (
    <button
      type="button"
      role="menuitem"
      onClick={(e) => {
        onClick?.(e);
        ctx?.setOpen(false);
      }}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#1B1C1A] transition-colors hover:bg-[#EFEEEA] dark:text-[#E3E2DF] dark:hover:bg-[#292A28] [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function DropdownMenuSeparator({
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "my-1 h-px bg-[#D1C4C1]/50 dark:bg-[#4E4543]/50",
        className
      )}
    />
  );
}

export function DropdownMenuLabel({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#7F7572] dark:text-[#9A8E8B]",
        className
      )}
      {...props}
    />
  );
}
