import type { LucideIcon } from "lucide-react";
import {
  CircleDot,
  FileWarning,
  Flag,
  Radio,
  ShieldAlert,
  ShieldCheck,
  TimerReset,
} from "lucide-react";
import { Badge, type BadgeTone } from "./badge";
import {
  CLAIM_STATUS_LABELS,
  DEAL_STAGES,
  LICENSE_KIND_LABELS,
  SEVERITY_LABELS,
} from "@/lib/domain";
import type {
  ClaimStatus,
  DealStage,
  InvoiceStatus,
  LicenseStatus,
  Severity,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export function LicenseBadge({
  status,
  daysLeft,
  showIcon = true,
}: {
  status: LicenseStatus;
  daysLeft?: number | null;
  showIcon?: boolean;
}) {
  const config: Record<LicenseStatus, { tone: BadgeTone; label: string; Icon: LucideIcon }> = {
    active: { tone: "success", label: "License active", Icon: ShieldCheck },
    expiring: {
      tone: "warning",
      label: daysLeft ? `Expires in ${daysLeft}d` : "License expiring",
      Icon: TimerReset,
    },
    expired: { tone: "danger", label: "License expired", Icon: ShieldAlert },
    missing: { tone: "danger", label: "License missing", Icon: FileWarning },
  };
  const { tone, label, Icon } = config[status];
  return (
    <Badge tone={tone} className="gap-1">
      {showIcon ? <Icon className="h-3 w-3" aria-hidden /> : <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {label}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const tones: Record<Severity, BadgeTone> = {
    critical: "danger",
    warning: "warning",
    info: "info",
  };
  return (
    <Badge tone={tones[severity]} dot>
      {SEVERITY_LABELS[severity]}
    </Badge>
  );
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const map: Record<InvoiceStatus, { tone: BadgeTone; label: string }> = {
    draft: { tone: "neutral", label: "Draft" },
    sent: { tone: "info", label: "Sent" },
    paid: { tone: "success", label: "Paid" },
    overdue: { tone: "danger", label: "Overdue" },
  };
  return <Badge tone={map[status].tone} dot>{map[status].label}</Badge>;
}

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const map: Record<ClaimStatus, BadgeTone> = {
    open: "danger",
    disputed: "warning",
    resolved: "success",
    expired: "neutral",
  };
  return <Badge tone={map[status]} dot>{CLAIM_STATUS_LABELS[status]}</Badge>;
}

export function DealStageBadge({ stage }: { stage: DealStage }) {
  const meta = DEAL_STAGES.find((item) => item.id === stage);
  const map: Record<string, BadgeTone> = {
    slate: "slate",
    sky: "info",
    indigo: "accent",
    violet: "violet",
    amber: "warning",
    emerald: "success",
  };
  return <Badge tone={map[meta?.tone ?? "slate"]} dot>{meta?.label ?? stage}</Badge>;
}

export function LicenseKindChip({ kind }: { kind: string }) {
  return <span className="chip">{LICENSE_KIND_LABELS[kind] ?? kind}</span>;
}

export function LiveBadge({ children = "Live now" }: { children?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-100 bg-danger-soft px-2 py-0.5 text-[11px] font-medium text-red-700">
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-danger opacity-60" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-danger" />
      </span>
      {children}
    </span>
  );
}

export function EmptyDot({ className }: { className?: string }) {
  return <CircleDot className={cn("h-3.5 w-3.5 text-slate-300", className)} />;
}

export function TypeIcon({ className }: { className?: string }) {
  return <Radio className={cn("h-4 w-4", className)} />;
}

export function FlagIcon({ className }: { className?: string }) {
  return <Flag className={cn("h-4 w-4", className)} />;
}
