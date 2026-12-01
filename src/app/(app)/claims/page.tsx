"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  Download,
  Search,
  ShieldAlert,
  ShieldCheck,
  TimerReset,
  Wallet,
} from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { ClaimStatusBadge } from "@/components/ui/status";
import { PlatformMark } from "@/components/platform";
import { useStore } from "@/lib/store";
import { CLAIM_STATUS_LABELS, CLAIM_TYPE_LABELS, PLATFORMS } from "@/lib/domain";
import { daysUntil, downloadFile, formatDate, formatDateTime, money, toCsv } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Claim, ClaimStatus, ClaimType } from "@/lib/types";

function deadlineTone(days: number | null, status: ClaimStatus) {
  if (status === "resolved") return { label: "Closed", tone: "neutral" as const, className: "text-muted" };
  if (days === null) return { label: "No deadline", tone: "neutral" as const, className: "text-muted" };
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, tone: "danger" as const, className: "text-danger" };
  if (days <= 3) return { label: `${days}d left`, tone: "danger" as const, className: "text-danger" };
  if (days <= 7) return { label: `${days}d left`, tone: "warning" as const, className: "text-warning" };
  return { label: `${days}d left`, tone: "neutral" as const, className: "text-slate-600" };
}

function ClaimRow({ claim }: { claim: Claim }) {
  const { scope } = useStore();
  const asset = scope.assets.find((item) => item.id === claim.assetId);
  const days = claim.status === "resolved" || claim.status === "expired" ? null : daysUntil(claim.responseDeadline);
  const deadline = deadlineTone(days, claim.status);
  return (
    <Link
      href={`/claims/${claim.id}`}
      className="group grid grid-cols-1 gap-3 px-4 py-4 transition hover:bg-slate-50/70 sm:grid-cols-[minmax(0,1fr)_150px_130px_120px_90px] sm:items-center sm:px-5"
    >
      <div className="flex min-w-0 items-start gap-3">
        <PlatformMark platform={claim.platform} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink group-hover:text-accent">{claim.claimant}</p>
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {asset?.title ?? "Asset removed"} · {claim.externalId}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone="neutral">{CLAIM_TYPE_LABELS[claim.claimType]}</Badge>
            <ClaimStatusBadge status={claim.status} />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between text-[11px] sm:block">
        <span className="text-muted sm:hidden">Received</span>
        <span className="text-slate-600">{formatDate(claim.receivedAt, "MMM d, yyyy")}</span>
      </div>
      <div className="flex items-center justify-between text-[11px] sm:block">
        <span className="text-muted sm:hidden">Deadline</span>
        <span className={cn("inline-flex items-center gap-1 font-medium", deadline.className)}>
          <CalendarClock className="h-3 w-3" />
          {deadline.label}
        </span>
        <p className="mt-0.5 text-[10px] text-muted">{formatDate(claim.responseDeadline, "MMM d")}</p>
      </div>
      <div className="flex items-center justify-between text-[11px] sm:block">
        <span className="text-muted sm:hidden">Withheld</span>
        <span className={cn("font-semibold tabular-nums", claim.amountWithheldMinor > 0 ? "text-danger" : "text-slate-400")}>
          {claim.amountWithheldMinor > 0 ? money(claim.amountWithheldMinor) : "—"}
        </span>
      </div>
      <div className="hidden justify-end sm:flex">
        <ArrowUpRight className="h-4 w-4 text-slate-300 transition group-hover:text-accent" />
      </div>
    </Link>
  );
}

export default function ClaimsPage() {
  const { scope, workspace } = useStore();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<ClaimStatus | "all">("all");
  const [type, setType] = useState<ClaimType | "all">("all");
  const [platform, setPlatform] = useState<"all" | Claim["platform"]>("all");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return scope.claims
      .filter((claim) => {
        if (status !== "all" && claim.status !== status) return false;
        if (type !== "all" && claim.claimType !== type) return false;
        if (platform !== "all" && claim.platform !== platform) return false;
        if (!needle) return true;
        const asset = scope.assets.find((item) => item.id === claim.assetId);
        return `${claim.claimant} ${claim.externalId} ${claim.description} ${asset?.title ?? ""}`
          .toLowerCase()
          .includes(needle);
      })
      .sort((a, b) => {
        if (a.status === "resolved" && b.status !== "resolved") return 1;
        if (b.status === "resolved" && a.status !== "resolved") return -1;
        return a.responseDeadline < b.responseDeadline ? -1 : 1;
      });
  }, [scope.claims, scope.assets, q, status, type, platform]);

  const openClaims = scope.claims.filter((claim) => claim.status === "open" || claim.status === "disputed");
  const withheld = openClaims.reduce((sum, claim) => sum + claim.amountWithheldMinor, 0);
  const dueSoon = openClaims.filter((claim) => {
    const days = daysUntil(claim.responseDeadline);
    return days >= 0 && days <= 7;
  });
  const resolved = scope.claims.filter((claim) => claim.status === "resolved");
  const filtersActive = q !== "" || status !== "all" || type !== "all" || platform !== "all";

  const exportCsv = () => {
    downloadFile(
      `${workspace.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-claims.csv`,
      toCsv([
        ["Claim", "External ID", "Platform", "Type", "Claimant", "Status", "Received", "Deadline", "Withheld", "Currency"],
        ...filtered.map((claim) => [
          claim.id,
          claim.externalId,
          PLATFORMS[claim.platform].label,
          CLAIM_TYPE_LABELS[claim.claimType],
          claim.claimant,
          CLAIM_STATUS_LABELS[claim.status],
          formatDate(claim.receivedAt),
          formatDate(claim.responseDeadline),
          (claim.amountWithheldMinor / 100).toFixed(2),
          "USD",
        ]),
      ]),
    );
  };

  return (
    <div className="page-wrap">
      <PageHeader
        title="Claims & disputes"
        subtitle="Track Content ID matches, strikes and takedowns. Build an evidence packet before the response window closes."
        eyebrow="Rights protection"
        actions={
          <Button variant="secondary" onClick={exportCsv} disabled={filtered.length === 0}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Open claims",
            value: String(openClaims.length),
            sub: openClaims.length === 1 ? "Needs a response" : "Need a response",
            icon: ShieldAlert,
            tone: "bg-red-50 text-danger",
          },
          {
            label: "Revenue withheld",
            value: money(withheld),
            sub: "Across open claims",
            icon: Wallet,
            tone: "bg-amber-50 text-warning",
          },
          {
            label: "Due within 7 days",
            value: String(dueSoon.length),
            sub: dueSoon[0] ? `Next: ${formatDate(dueSoon[0].responseDeadline, "MMM d")}` : "Nothing urgent",
            icon: TimerReset,
            tone: "bg-indigo-50 text-accent",
          },
          {
            label: "Resolved",
            value: String(resolved.length),
            sub: "All time",
            icon: ShieldCheck,
            tone: "bg-emerald-50 text-success",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{item.label}</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums tracking-[-0.02em] text-ink">{item.value}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{item.sub}</p>
                </div>
                <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", item.tone)}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      {dueSoon.length > 0 ? (
        <div className="mb-5 flex flex-col gap-2 rounded-xl border border-amber-100 bg-warning-soft/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-xs font-medium text-amber-800">
            <TimerReset className="h-4 w-4 shrink-0" />
            {dueSoon.length === 1
              ? `${dueSoon[0].claimant} needs a response by ${formatDateTime(dueSoon[0].responseDeadline)}.`
              : `${dueSoon.length} claims close their response window within 7 days.`}
          </p>
          <Link
            href={`/claims/${dueSoon[0].id}`}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-900 hover:underline"
          >
            Open the most urgent <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : null}

      <Card>
        <div className="flex flex-col gap-2 border-b border-line/70 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
          <div className="relative sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search claimant, asset or claim ID"
              className="pl-8"
              aria-label="Search claims"
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <Select
              value={status}
              onChange={(event) => setStatus(event.target.value as ClaimStatus | "all")}
              aria-label="Filter by status"
              className="w-[130px]"
            >
              <option value="all">All statuses</option>
              {(Object.keys(CLAIM_STATUS_LABELS) as ClaimStatus[]).map((key) => (
                <option key={key} value={key}>
                  {CLAIM_STATUS_LABELS[key]}
                </option>
              ))}
            </Select>
            <Select
              value={type}
              onChange={(event) => setType(event.target.value as ClaimType | "all")}
              aria-label="Filter by claim type"
              className="w-[145px]"
            >
              <option value="all">All types</option>
              {(Object.keys(CLAIM_TYPE_LABELS) as ClaimType[]).map((key) => (
                <option key={key} value={key}>
                  {CLAIM_TYPE_LABELS[key]}
                </option>
              ))}
            </Select>
            <Select
              value={platform}
              onChange={(event) => setPlatform(event.target.value as "all" | Claim["platform"])}
              aria-label="Filter by platform"
              className="w-[130px]"
            >
              <option value="all">All platforms</option>
              {scope.channels.map((channel) => (
                <option key={channel.id} value={channel.platform}>
                  {PLATFORMS[channel.platform].label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={filtersActive ? "No claims match these filters" : "No claims right now"}
            description={
              filtersActive
                ? "Try clearing the search or widening the status and platform filters."
                : "When a platform flags your content, the claim shows up here with its response deadline."
            }
            primary={
              filtersActive ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQ("");
                    setStatus("all");
                    setType("all");
                    setPlatform("all");
                  }}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,1fr)_150px_130px_120px_90px] gap-3 border-b border-line/70 bg-slate-50/60 px-5 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted sm:grid">
              <span>Claim</span>
              <span>Received</span>
              <span>Response window</span>
              <span>Withheld</span>
              <span className="text-right">Open</span>
            </div>
            <div className="divide-y divide-line/70">
              {filtered.map((claim) => (
                <ClaimRow key={claim.id} claim={claim} />
              ))}
            </div>
          </>
        )}
        <CardBody className="border-t border-line/70 py-3 text-[11px] text-muted">
          Showing {filtered.length} of {scope.claims.length} claims · Status and notes update instantly across the
          workspace.
        </CardBody>
      </Card>
    </div>
  );
}
