import * as React from "react";
import { cn } from "@/lib/utils";

export function Empty({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="empty"
      className={cn(
        "flex flex-col items-center justify-center gap-4 p-6 text-center",
        className
      )}
      {...props}
    />
  );
}

export function EmptyHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="empty-header"
      className={cn("flex max-w-md flex-col items-center gap-2", className)}
      {...props}
    />
  );
}

export function EmptyMedia({
  className,
  variant = "icon",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { variant?: "icon" | "default" }) {
  return (
    <div
      data-slot="empty-media"
      className={cn(
        "mb-1 flex items-center justify-center",
        variant === "icon" &&
          "h-12 w-12 rounded-2xl border border-[#D1C4C1]/60 bg-[#FAF9F5] text-[#AC3400] shadow-sm dark:border-[#4E4543]/60 dark:bg-[#252624] dark:text-[#FFB59D] [&_svg]:h-6 [&_svg]:w-6",
        className
      )}
      {...props}
    />
  );
}

export function EmptyTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      data-slot="empty-title"
      className={cn(
        "font-headline text-base font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]",
        className
      )}
      {...props}
    />
  );
}

export function EmptyDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="empty-description"
      className={cn(
        "text-xs leading-relaxed text-[#4E4543] dark:text-[#9A8E8B] sm:text-sm",
        className
      )}
      {...props}
    />
  );
}
