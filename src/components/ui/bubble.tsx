import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const bubbleVariants = cva(
  "inline-block max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words",
  {
    variants: {
      variant: {
        default:
          "bg-[#141010] text-white dark:bg-[#E3E2DF] dark:text-[#121412]",
        muted:
          "bg-[#EFEEEA] text-[#1B1C1A] border border-[#D1C4C1]/60 dark:bg-[#252624] dark:text-[#E3E2DF] dark:border-[#4E4543]/60",
      },
      align: {
        start: "rounded-bl-sm",
        end: "rounded-br-sm",
      },
    },
    defaultVariants: {
      variant: "default",
      align: "start",
    },
  }
);

export interface BubbleProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof bubbleVariants> {}

export function Bubble({
  className,
  variant,
  align,
  ...props
}: BubbleProps) {
  return (
    <div
      data-slot="bubble"
      className={cn(bubbleVariants({ variant, align }), className)}
      {...props}
    />
  );
}

export function BubbleContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="bubble-content"
      className={cn("whitespace-pre-wrap", className)}
      {...props}
    />
  );
}
