import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-[#141010] text-white hover:bg-[#292524] dark:bg-[#E3E2DF] dark:text-[#121412] dark:hover:bg-white shadow-sm",
        emerald:
          "bg-[#E3F5EE] text-[#084C37] border border-[#0E7C5B]/20 hover:bg-[#d2efe4] dark:bg-[#0E7C5B]/20 dark:text-[#6EE7B7] dark:border-[#0E7C5B]/40",
        telegram:
          "bg-[#229ED9] text-white hover:bg-[#1B89BD] dark:bg-[#229ED9] dark:text-white dark:hover:bg-[#1B89BD] shadow-sm",
        destructive:
          "bg-[#BA1A1A] text-white hover:bg-[#93000A] dark:bg-[#93000A] dark:text-[#FFDAD6]",
        outline:
          "border border-[#D1C4C1] bg-white text-[#1B1C1A] hover:bg-[#F5F4F0] dark:border-[#4E4543] dark:bg-[#1B1C1A] dark:text-[#E3E2DF] dark:hover:bg-[#292A28]",
        secondary:
          "bg-[#EFEEEA] text-[#1B1C1A] hover:bg-[#E3E2DF] dark:bg-[#292A28] dark:text-[#E3E2DF] dark:hover:bg-[#343533]",
        ghost:
          "text-[#4E4543] hover:bg-[#EFEEEA] hover:text-[#1B1C1A] dark:text-[#9A8E8B] dark:hover:bg-[#292A28] dark:hover:text-[#E3E2DF]",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-8 px-3.5 text-xs",
        lg: "h-11 px-6 text-sm",
        icon: "h-9 w-9",
        "icon-sm": "h-7 w-7 [&_svg]:h-3.5 [&_svg]:w-3.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = "Button";
