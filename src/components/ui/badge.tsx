import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type BadgeTone =
  | "neutral"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "violet"
  | "slate";

const tones: Record<BadgeTone, { wrap: string; dot: string }> = {
  neutral: { wrap: "border-line bg-slate-50 text-slate-600", dot: "bg-slate-400" },
  accent: { wrap: "border-indigo-100 bg-accent-soft text-accent", dot: "bg-accent" },
  success: { wrap: "border-emerald-100 bg-success-soft text-emerald-700", dot: "bg-success" },
  warning: { wrap: "border-amber-100 bg-warning-soft text-amber-700", dot: "bg-warning" },
  danger: { wrap: "border-red-100 bg-danger-soft text-red-700", dot: "bg-danger" },
  info: { wrap: "border-sky-100 bg-info-soft text-sky-700", dot: "bg-info" },
  violet: { wrap: "border-violet-100 bg-violet-50 text-violet-700", dot: "bg-violet-500" },
  slate: { wrap: "border-slate-200 bg-slate-100 text-slate-700", dot: "bg-slate-500" },
};

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  dot?: boolean;
  children: ReactNode;
}

export function Badge({ tone = "neutral", dot = false, className, children, ...props }: BadgeProps) {
  const value = tones[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4",
        value.wrap,
        className,
      )}
      {...props}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 rounded-full", value.dot)} aria-hidden /> : null}
      {children}
    </span>
  );
}
