"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

type ButtonVariant = "default" | "secondary" | "danger" | "ghost";

const styles: Record<ButtonVariant, string> = {
  default:
    "bg-primary text-white shadow-[0_16px_30px_rgba(13,95,74,0.22)] hover:bg-primary/90",
  secondary:
    "bg-card text-foreground border border-border hover:bg-accent/50",
  danger:
    "bg-danger text-white shadow-[0_16px_30px_rgba(157,38,38,0.22)] hover:bg-danger/90",
  ghost: "bg-transparent text-foreground hover:bg-accent/40",
};

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex min-h-11 items-center justify-center rounded-2xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
        styles[variant],
        className,
      )}
      {...props}
    />
  ),
);

Button.displayName = "Button";

