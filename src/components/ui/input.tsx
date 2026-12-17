import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    className={cn(
      "flex h-10 w-full rounded-xl border border-[#D1C4C1] bg-[#FAF9F5] px-3.5 py-2 text-sm text-[#1B1C1A] placeholder:text-[#7F7572] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7C5B]/30 focus-visible:border-[#0E7C5B] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#4E4543] dark:bg-[#121412] dark:text-[#E3E2DF] dark:placeholder:text-[#9A8E8B]",
      className
    )}
    ref={ref}
    {...props}
  />
));
Input.displayName = "Input";
