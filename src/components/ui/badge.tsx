import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
  {
    variants: {
      variant: {
        default:
          "bg-[#E3F5EE] text-[#084C37] dark:bg-[#0E7C5B]/25 dark:text-[#6EE7B7]",
        secondary:
          "bg-[#EFEEEA] text-[#4E4543] dark:bg-[#292A28] dark:text-[#D1C4C1]",
        destructive:
          "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A]/40 dark:text-[#FFB4AB]",
        warning:
          "bg-[#FEF3C7] text-[#78350F] dark:bg-[#B45309]/25 dark:text-[#FCD34D]",
        terracotta:
          "bg-[#FFEDE8] text-[#AC3400] dark:bg-[#B43700]/30 dark:text-[#FFB59D]",
        outline:
          "border border-[#D1C4C1] bg-white text-[#4E4543] dark:border-[#4E4543] dark:bg-[#1F201E] dark:text-[#D1C4C1]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
