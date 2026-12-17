"use client";

import * as React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

export function Markdown({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "prose-sm max-w-none text-sm leading-relaxed text-[#1B1C1A] dark:text-[#E3E2DF]",
        "[&>p]:mb-2.5 [&>p:last-child]:mb-0",
        "[&>ul]:mb-2.5 [&>ul]:list-disc [&>ul]:pl-5 [&>ul>li]:my-1",
        "[&>ol]:mb-2.5 [&>ol]:list-decimal [&>ol]:pl-5 [&>ol>li]:my-1",
        "[&>h1]:mb-2 [&>h1]:mt-4 [&>h1]:font-headline [&>h1]:text-base [&>h1]:font-bold",
        "[&>h2]:mb-2 [&>h2]:mt-3.5 [&>h2]:font-headline [&>h2]:text-sm [&>h2]:font-bold",
        "[&>h3]:mb-1.5 [&>h3]:mt-3 [&>h3]:font-headline [&>h3]:text-sm [&>h3]:font-semibold",
        "[&>blockquote]:my-2.5 [&>blockquote]:border-l-2 [&>blockquote]:border-[#0E7C5B]/50 [&>blockquote]:pl-3 [&>blockquote]:italic [&>blockquote]:text-[#4E4543] dark:[&>blockquote]:text-[#9A8E8B]",
        "[&_strong]:font-semibold [&_strong]:text-[#1B1C1A] dark:[&_strong]:text-white",
        "[&_a]:text-[#0E7C5B] [&_a]:underline [&_a]:underline-offset-2 dark:[&_a]:text-[#6EE7B7]",
        "[&>table]:my-3 [&>table]:w-full [&>table]:border-collapse [&>table]:text-xs",
        "[&_th]:border [&_th]:border-[#D1C4C1]/60 [&_th]:bg-[#FAF9F5] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold dark:[&_th]:border-[#4E4543]/60 dark:[&_th]:bg-[#252624]",
        "[&_td]:border [&_td]:border-[#D1C4C1]/60 [&_td]:px-2.5 [&_td]:py-1.5 dark:[&_td]:border-[#4E4543]/60",
        className
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className: codeClassName, children: codeChildren, ...props }) {
            const isBlock = Boolean(codeClassName?.includes("language-")) ||
              String(codeChildren).includes("\n");
            if (!isBlock) {
              return (
                <code
                  className="rounded-md bg-[#EFEEEA] px-1.5 py-0.5 font-mono text-[12px] text-[#1B1C1A] dark:bg-[#292A28] dark:text-[#E3E2DF]"
                  {...props}
                >
                  {codeChildren}
                </code>
              );
            }
            return (
              <pre className="my-2.5 overflow-x-auto rounded-xl border border-[#D1C4C1]/60 bg-[#141010] p-3 font-mono text-xs text-[#FAF9F5] dark:border-[#4E4543]/60 dark:bg-[#0D0E0D]">
                <code className={codeClassName} {...props}>
                  {codeChildren}
                </code>
              </pre>
            );
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
