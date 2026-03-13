import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type AuthNoticeVariant = "error" | "info" | "success";

const variantStyles: Record<AuthNoticeVariant, string> = {
  error: "bg-rose-500/12 text-rose-700 dark:text-rose-200",
  info: "bg-sky-500/12 text-sky-700 dark:text-sky-200",
  success: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-200",
};

export function AuthNotice({
  children,
  variant = "info",
}: {
  children: ReactNode;
  variant?: AuthNoticeVariant;
}) {
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn("rounded-2xl px-4 py-3 text-sm", variantStyles[variant])}
    >
      {children}
    </div>
  );
}
