"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Button, type ButtonProps } from "@/components/ui/button";

export function InputGroup({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="input-group"
      className={cn(
        "flex w-full flex-col rounded-2xl border border-[#D1C4C1] bg-[#FAF9F5] px-3.5 py-2.5 shadow-sm transition-colors focus-within:border-[#0E7C5B] focus-within:ring-2 focus-within:ring-[#0E7C5B]/20 dark:border-[#4E4543] dark:bg-[#121412]",
        className
      )}
      {...props}
    />
  );
}

export const InputGroupTextarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    data-slot="input-group-textarea"
    rows={2}
    className={cn(
      "w-full resize-none bg-transparent text-sm text-[#1B1C1A] placeholder:text-[#7F7572] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#E3E2DF] dark:placeholder:text-[#9A8E8B]",
      className
    )}
    {...props}
  />
));
InputGroupTextarea.displayName = "InputGroupTextarea";

export function InputGroupAddon({
  className,
  align = "block-end",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  align?: "block-start" | "block-end";
}) {
  return (
    <div
      data-slot="input-group-addon"
      data-align={align}
      className={cn("flex items-center gap-1.5 pt-2", className)}
      {...props}
    />
  );
}

export const InputGroupButton = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, size = "icon-sm", variant = "ghost", ...props }, ref) => (
    <Button
      ref={ref}
      size={size}
      variant={variant}
      className={cn("shrink-0", className)}
      {...props}
    />
  )
);
InputGroupButton.displayName = "InputGroupButton";
