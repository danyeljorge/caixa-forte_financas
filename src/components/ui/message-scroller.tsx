"use client";

import * as React from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface MessageScrollerContextValue {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  isAtBottom: boolean;
  setIsAtBottom: (atBottom: boolean) => void;
  scrollToBottom: (behavior?: ScrollBehavior) => void;
}

const MessageScrollerContext =
  React.createContext<MessageScrollerContextValue | null>(null);

export function MessageScrollerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const [isAtBottom, setIsAtBottom] = React.useState(true);

  const scrollToBottom = React.useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      const el = viewportRef.current;
      if (!el) return;
      el.scrollTo({ top: el.scrollHeight, behavior });
    },
    []
  );

  return (
    <MessageScrollerContext.Provider
      value={{ viewportRef, isAtBottom, setIsAtBottom, scrollToBottom }}
    >
      {children}
    </MessageScrollerContext.Provider>
  );
}

export function MessageScroller({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="message-scroller"
      className={cn("relative flex h-full w-full flex-col overflow-hidden", className)}
      {...props}
    />
  );
}

export function MessageScrollerViewport({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const ctx = React.useContext(MessageScrollerContext);

  const handleScroll = React.useCallback(() => {
    const el = ctx?.viewportRef.current;
    if (!el || !ctx) return;
    const distanceFromBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight;
    ctx.setIsAtBottom(distanceFromBottom < 48);
  }, [ctx]);

  return (
    <div
      ref={ctx?.viewportRef}
      onScroll={handleScroll}
      data-slot="message-scroller-viewport"
      className={cn("flex-1 overflow-y-auto scroll-smooth", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function MessageScrollerContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const ctx = React.useContext(MessageScrollerContext);

  React.useEffect(() => {
    if (ctx?.isAtBottom) {
      ctx.scrollToBottom("smooth");
    }
  }, [children, ctx]);

  return (
    <div
      data-slot="message-scroller-content"
      className={cn("flex flex-col gap-5 py-4", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function MessageScrollerItem({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  messageId?: string;
  scrollAnchor?: boolean;
}) {
  return (
    <div
      data-slot="message-scroller-item"
      className={cn("w-full animate-in fade-in-0 slide-in-from-bottom-2 duration-200", className)}
      {...props}
    />
  );
}

export function MessageScrollerButton({
  className,
}: {
  className?: string;
}) {
  const ctx = React.useContext(MessageScrollerContext);
  if (!ctx || ctx.isAtBottom) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      aria-label="Rolar para o final"
      onClick={() => ctx.scrollToBottom("smooth")}
      className={cn(
        "absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full shadow-md",
        className
      )}
    >
      <ArrowDown className="h-3.5 w-3.5" />
    </Button>
  );
}
