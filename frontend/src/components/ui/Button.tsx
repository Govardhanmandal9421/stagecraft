import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger" | "link";
export type ButtonSize = "default" | "nav" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-ink font-semibold hover:not(:disabled):scale-105 hover:not(:disabled):brightness-105 disabled:bg-accent-disabled disabled:text-accent-ink disabled:cursor-not-allowed",
  secondary:
    "border border-white/20 bg-white/5 text-stage-text font-semibold hover:not(:disabled):bg-white/15 disabled:opacity-50 disabled:cursor-not-allowed",
  quiet:
    "bg-white/10 text-stage-text font-medium hover:not(:disabled):bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed",
  danger:
    "border border-red-400/35 bg-red-500/15 text-red-200 font-semibold hover:not(:disabled):bg-red-600 hover:not(:disabled):text-white disabled:opacity-50 disabled:cursor-not-allowed",
  link: "bg-transparent text-current font-medium hover:not(:disabled):opacity-80 disabled:opacity-50 disabled:cursor-not-allowed",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  default: "min-h-[44px] px-6 text-base",
  nav: "min-h-[36px] px-4 text-sm whitespace-nowrap",
  lg: "min-h-[50px] px-6 w-full text-base",
};

/** Prototype-styled button preserving easing, contrast, and accessible focus targets. */
export function Button({
  variant = "primary",
  size = "default",
  loading = false,
  disabled,
  type = "button",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);
  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-btn transition-[transform,filter,background-color,color,opacity] duration-300 ease-stage active:scale-[0.98] ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
