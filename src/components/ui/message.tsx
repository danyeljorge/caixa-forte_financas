import * as React from "react";
import { cn } from "@/lib/utils";

export interface MessageProps extends React.HTMLAttributes<HTMLDivElement> {
  align?: "start" | "end";
}

export function Message({
  className,
  align = "start",
  ...props
}: MessageProps) {
  return (
    <div
      data-slot="message"
      data-align={align}
      className={cn(
        "group/message flex w-full flex-col",
        align === "end" ? "items-end" : "items-start",
        className
      )}
      {...props}
    />
  );
}

export function MessageContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="message-content"
      className={cn(
        "flex w-full flex-col gap-2 group-data-[align=end]/message:items-end",
        className
      )}
      {...props}
    />
  );
}

export function MessageFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="message-footer"
      className={cn(
        "flex items-center gap-0.5 text-muted-foreground opacity-90 transition-opacity group-hover/message:opacity-100",
        className
      )}
      {...props}
    />
  );
}
