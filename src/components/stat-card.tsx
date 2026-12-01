import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Sparkline } from "@/components/charts";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  sub,
  delta,
  icon: Icon,
  spark,
  sparkColor = "#4F46E5",
  href,
  tone = "accent",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  delta?: number;
  icon?: LucideIcon;
  spark?: number[];
  sparkColor?: string;
  href?: string;
  tone?: "accent" | "success" | "warning" | "info";
}) {
  const tones = {
    accent: "bg-accent-soft text-accent",
    success: "bg-success-soft text-success",
    warning: "bg-warning-soft text-warning",
    info: "bg-info-soft text-info",
  };
  const body = (
    <Card className={cn("h-full p-4 transition-colors sm:p-5", href && "hover:border-slate-300")}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted">{label}</p>
        {Icon ? (
          <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg", tones[tone])}>
            <Icon className="h-3.5 w-3.5" aria-hidden />
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-[24px] font-semibold leading-tight tracking-[-0.025em] text-ink num">{value}</p>
      <div className="mt-1.5 flex min-h-[18px] items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          {typeof delta === "number" ? (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 text-[11px] font-semibold",
                delta >= 0 ? "text-success" : "text-danger",
              )}
            >
              {delta >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
              {Math.abs(delta).toFixed(1)}%
            </span>
          ) : null}
          {sub ? <span className="text-[11px] leading-tight text-muted">{sub}</span> : null}
        </div>
        {spark && spark.length > 1 ? (
          <Sparkline values={spark} color={sparkColor} width={64} height={22} className="shrink-0" />
        ) : null}
      </div>
    </Card>
  );
  return href ? (
    <Link href={href} className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
      {body}
    </Link>
  ) : (
    body
  );
}
