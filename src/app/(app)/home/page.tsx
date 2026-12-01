"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Handshake,
  Library,
  Plus,
  ReceiptText,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import { isSameMonth, parseISO, subMonths } from "date-fns";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { Donut } from "@/components/charts";
import { StatCard } from "@/components/stat-card";
import { PlatformMark } from "@/components/platform";
import { SeverityBadge } from "@/components/ui/status";
import { useStore } from "@/lib/store";
import {
  audienceDelta,
  audienceTotal,
  channelPerformance,
  hoursSaved,
  monthRevenue,
  metricsForChannel,
  revenueMix,
  revenueSummary,
  upcomingCalendar,
} from "@/lib/metrics";
import { nextActions, weeklyDigest } from "@/lib/rules";
import { REVENUE_SOURCE_COLORS, REVENUE_SOURCE_LABELS } from "@/lib/domain";
import {
  compactNumber,
  formatDate,
  money,
  moneyCompact,
  percent,
  relative,
} from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { NextAction } from "@/lib/types";

const actionIcons = {
  claim: ShieldAlert,
  invoice: ReceiptText,
  license: ShieldCheck,
  publish: CalendarDays,
  deliverable: FileText,
  task: CheckCircle2,
};

export default function HomePage() {
  const { state, scope, workspace, loadDemoIntoWorkspace } = useStore();
  const now = new Date();
  const actions = nextActions(scope, now);
  const digest = weeklyDigest(scope, actions, now);
  const summary = revenueSummary(monthRevenue(scope.revenue, now));
  const previous = revenueSummary(
    scope.revenue.filter((entry) => isSameMonth(parseISO(entry.occurredAt), subMonths(now, 1))),
  );
  const revenueDelta = previous.gross ? ((summary.gross - previous.gross) / previous.gross) * 100 : 0;
  const audience = audienceTotal(scope.channels);
  const audienceChange = audienceDelta(scope.channels);
  const channels = channelPerformance(state, scope.channels);
  const mix = revenueMix(monthRevenue(scope.revenue, now));
  const upcoming = upcomingCalendar(scope, 4, now);
  const hours = hoursSaved(scope.outputs, scope.invoices, scope.licenses);
  const reviewJob = scope.jobs.find((job) => job.status === "review");
  const reviewOutputs = reviewJob ? scope.outputs.filter((output) => output.jobId === reviewJob.id) : [];
  const user = state.users.find((item) => item.id === workspace.ownerId);
  const firstName = user?.name.split(" ")[0] ?? "Creator";
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const viewSpark = (() => {
    const map = new Map<string, number>();
    scope.channels.forEach((channel) => {
      metricsForChannel(state, channel.id, 14).forEach((metric) => {
        map.set(metric.date, (map.get(metric.date) ?? 0) + metric.views);
      });
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([, views]) => views);
  })();

  const hasWorkspaceData =
    scope.assets.length + scope.deals.length + scope.claims.length + scope.jobs.length + scope.calendar.length > 0;

  if (!hasWorkspaceData) {
    return (
      <div className="page-wrap">
        <PageHeader
          eyebrow="Command center"
          title={`Welcome, ${firstName}`}
          subtitle="Your workspace is connected to the shared creator data model. Add a channel or load a sample studio to see the command center in action."
        />
        <Card className="mx-auto max-w-3xl overflow-hidden">
          <div className="border-b border-line bg-gradient-to-br from-accent-soft via-white to-white p-6 sm:p-8">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-white shadow-card">
              <Sparkles className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-xl font-semibold tracking-[-0.02em]">Set up {workspace.name}</h2>
            <p className="mt-1 max-w-xl text-sm leading-6 text-muted">
              This demo has no live integrations. Connect a mock channel, then populate the workspace with a realistic
              set of assets, deals, invoices, claims and a repurpose job.
            </p>
          </div>
          <CardBody className="space-y-3">
            {[
              { icon: Users, title: "Connect a mock channel", body: "Mock-connect YouTube, Twitch, a newsletter or a podcast and generate 90 days of analytics.", href: "/settings#channels", cta: "Connect a channel" },
              { icon: Handshake, title: "Add a sponsorship deal", body: "Track a brand from lead to paid with deliverables, a contract and an invoice.", href: "/deals?new=1", cta: "Create a deal" },
              { icon: Library, title: "Stock the Vault", body: "Upload a sample asset, attach a license, and see the rights checks light up.", href: "/vault?upload=1", cta: "Upload an asset" },
            ].map((step, index) => {
              const Icon = step.icon;
              return (
                <div key={step.title} className="flex flex-col gap-3 rounded-lg border border-line p-3 sm:flex-row sm:items-center">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">
                      {index + 1}. {step.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-muted">{step.body}</p>
                  </div>
                  <Link href={step.href} className="shrink-0">
                    <Button variant="secondary" size="sm">
                      {step.cta}
                    </Button>
                  </Link>
                </div>
              );
            })}
            <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-accent/20 bg-accent-soft/60 p-3.5 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-ink">Or load the full sample studio</p>
                <p className="mt-0.5 text-xs text-muted">Adds assets, a claim, six deals, invoices, a calendar and a finished repurpose job.</p>
              </div>
              <Button
                onClick={() => {
                  loadDemoIntoWorkspace(workspace.id);
                  toast({ title: "Sample studio loaded", description: "Your workspace now has a full quarter of mock data." });
                }}
              >
                <Sparkles className="h-4 w-4" /> Load sample data
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow={formatDate(now.toISOString(), "EEEE, MMMM d")}
        title={`${greeting}, ${firstName}`}
        subtitle={`Here is what needs your attention across ${scope.channels.length} channels and ${scope.deals.length} brand relationships.`}
        actions={
          <>
            <Link href="/vault?upload=1">
              <Button variant="secondary">
                <Upload className="h-4 w-4" /> Upload
              </Button>
            </Link>
            <Link href="/studio?new=1">
              <Button>
                <Scissors className="h-4 w-4" /> Repurpose a video
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Revenue MTD"
          value={money(summary.gross)}
          sub={`${money(summary.net)} net after fees`}
          delta={revenueDelta}
          icon={Wallet}
          href="/revenue"
          spark={viewSpark}
        />
        <StatCard
          label="Audience"
          value={compactNumber(audience)}
          sub={`${scope.channels.length} channels synced`}
          delta={audienceChange}
          icon={Users}
          href="/analytics"
          tone="info"
          sparkColor="#0284C7"
        />
        <StatCard
          label="Net after fees"
          value={money(summary.net)}
          sub={`${money(summary.fees)} fees · ${money(summary.pending)} pending`}
          icon={ReceiptText}
          href="/revenue"
          tone="success"
          sparkColor="#059669"
        />
        <StatCard
          label="Hours saved"
          value={`${hours}h`}
          sub={`${scope.outputs.filter((output) => output.status === "approved").length} clips approved`}
          icon={Clock}
          href="/studio"
          tone="warning"
          sparkColor="#D97706"
        />
      </div>

      {reviewJob ? (
        <div className="mt-4 flex flex-col gap-3 rounded-card border border-accent/20 bg-gradient-to-r from-accent-soft via-white to-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-white">
              <Scissors className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">
                {reviewOutputs.length} clips from “{reviewJob.sourceTitle}” are ready for review
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Approve the keepers, then export, schedule or save them to the Vault with inherited licenses.
              </p>
            </div>
          </div>
          <Link href={`/studio/${reviewJob.id}`} className="shrink-0">
            <Button variant="primary" size="sm">
              Review clips <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle
              subtitle="Generated from this week's money, rights and delivery signals."
              action={<Badge tone="accent">Auto summary</Badge>}
            >
              This week at a glance
            </CardTitle>
          </CardHeader>
          <CardBody className="space-y-5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">Wins</p>
              <div className="mt-2 space-y-2.5">
                {digest.wins.map((win) => (
                  <div key={win.title} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-ink">{win.title}</p>
                      <p className="mt-0.5 text-xs leading-5 text-muted">{win.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {digest.risks.length ? (
              <div className="border-t border-line pt-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">Watch</p>
                <div className="mt-2 space-y-2">
                  {digest.risks.map((risk) => (
                    <Link
                      key={risk.id}
                      href={risk.href}
                      className="flex items-center gap-2.5 rounded-lg border border-line/80 px-2.5 py-2 transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      <SeverityBadge severity={risk.severity} />
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-700">{risk.title}</span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
            {digest.action ? (
              <div className="rounded-lg border border-line bg-slate-50/70 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">Do this next</p>
                <p className="mt-1 text-[13px] font-semibold text-ink">{digest.action.title}</p>
                <p className="mt-0.5 text-xs leading-5 text-muted">{digest.action.detail}</p>
                <Link href={digest.action.href} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                  Take action <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            ) : null}
          </CardBody>
        </Card>

        <Card id="next-actions" className="min-w-0 scroll-mt-20">
          <CardHeader>
            <CardTitle
              subtitle="Claims, money, rights and deliveries, sorted by urgency."
              action={<Badge tone={actions.some((action) => action.severity === "critical") ? "danger" : "neutral"}>{actions.length} open</Badge>}
            >
              Next actions
            </CardTitle>
          </CardHeader>
          <div className="divide-y divide-line/70">
            {actions.slice(0, 6).map((action) => (
              <ActionRow key={action.id} action={action} />
            ))}
            {actions.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <CheckCircle2 className="mx-auto h-6 w-6 text-success" />
                <p className="mt-2 text-sm font-medium text-ink">You&apos;re all clear</p>
                <p className="mt-0.5 text-xs text-muted">No urgent claims, invoices or rights issues.</p>
              </div>
            ) : null}
          </div>
          {actions.length > 6 ? (
            <div className="border-t border-line px-4 py-2.5 text-center text-[11px] text-muted">
              +{actions.length - 6} more lower-priority items across the workspace
            </div>
          ) : null}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle
              subtitle="Last 30 days of mock platform analytics."
              action={
                <Link href="/analytics" className="text-xs font-semibold text-accent hover:underline">
                  Open analytics
                </Link>
              }
            >
              Channel performance
            </CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse">
              <thead>
                <tr>
                  <th className="table-th">Channel</th>
                  <th className="table-th text-right">Followers</th>
                  <th className="table-th text-right">30d views</th>
                  <th className="table-th text-right">Engagement</th>
                  <th className="table-th text-right">Revenue</th>
                  <th className="table-th text-right">Trend</th>
                </tr>
              </thead>
              <tbody>
                {channels.map((row) => (
                  <tr key={row.channel.id} className="last:[&>td]:border-b-0">
                    <td className="table-td">
                      <div className="flex items-center gap-2.5">
                        <PlatformMark platform={row.channel.platform} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">{row.channel.displayName}</p>
                          <p className="truncate text-[10px] text-muted">{row.channel.handle}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td text-right num">{compactNumber(row.channel.followerCount)}</td>
                    <td className="table-td text-right num">{compactNumber(row.views)}</td>
                    <td className="table-td text-right num">{percent(row.engagement)}</td>
                    <td className="table-td text-right num">{moneyCompact(row.revenue)}</td>
                    <td className="table-td">
                      <div className="flex justify-end">
                        <SparklineCell values={row.sparkline} color={row.channel.color} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle
              subtitle="Net revenue this month by source."
              action={
                <Link href="/revenue" className="text-xs font-semibold text-accent hover:underline">
                  Ledger
                </Link>
              }
            >
              Revenue mix
            </CardTitle>
          </CardHeader>
          <CardBody>
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <Donut
                segments={mix.map((entry) => ({
                  label: REVENUE_SOURCE_LABELS[entry.source] ?? entry.source,
                  value: entry.amount,
                  color: REVENUE_SOURCE_COLORS[entry.source] ?? "#64748B",
                }))}
                centerLabel={moneyCompact(summary.net)}
                centerSub="net this month"
                size={148}
              />
              <div className="w-full min-w-0 flex-1 space-y-2">
                {mix.map((entry) => (
                  <div key={entry.source} className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: REVENUE_SOURCE_COLORS[entry.source] ?? "#64748B" }}
                    />
                    <span className="min-w-0 flex-1 truncate text-xs text-slate-600">
                      {REVENUE_SOURCE_LABELS[entry.source] ?? entry.source}
                    </span>
                    <span className="text-[11px] font-semibold text-ink num">{money(entry.amount)}</span>
                    <span className="w-9 text-right text-[10px] text-muted num">
                      {summary.net ? `${Math.round((entry.amount / summary.net) * 100)}%` : "0%"}
                    </span>
                  </div>
                ))}
                {mix.length === 0 ? <p className="text-xs text-muted">No revenue logged this month yet.</p> : null}
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle
              subtitle="Scheduled across your connected channels."
              action={
                <Link href="/calendar" className="text-xs font-semibold text-accent hover:underline">
                  Calendar
                </Link>
              }
            >
              Coming up
            </CardTitle>
          </CardHeader>
          <div className="divide-y divide-line/70">
            {upcoming.map((item) => {
              const channel = scope.channels.find((entry) => entry.id === item.channelId);
              return (
                <Link key={item.id} href="/calendar" className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-slate-50">
                  <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg border border-line bg-white">
                    <span className="text-[9px] font-semibold uppercase leading-none text-muted">
                      {formatDate(item.scheduledAt, "MMM")}
                    </span>
                    <span className="text-xs font-semibold leading-tight text-ink">{formatDate(item.scheduledAt, "d")}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ink">{item.title}</p>
                    <p className="mt-0.5 truncate text-[10px] text-muted">
                      {item.format} · {formatDate(item.scheduledAt, "h:mm a")}
                      {channel ? ` · ${channel.displayName}` : ""}
                    </p>
                  </div>
                  {channel ? <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: channel.color }} /> : null}
                </Link>
              );
            })}
            {upcoming.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <CalendarDays className="mx-auto h-5 w-5 text-slate-300" />
                <p className="mt-2 text-xs text-muted">Nothing scheduled yet.</p>
                <Link href="/calendar?new=1" className="mt-2 inline-flex text-xs font-semibold text-accent hover:underline">
                  Schedule a post
                </Link>
              </div>
            ) : null}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle
              subtitle="A shared trail across deals, claims and publishing."
              action={<Badge tone="neutral">Local mock log</Badge>}
            >
              Recent activity
            </CardTitle>
          </CardHeader>
          <div className="divide-y divide-line/70">
            {scope.activities.slice(0, 6).map((event) => {
              const href = event.dealId ? `/deals/${event.dealId}` : event.claimId ? `/claims/${event.claimId}` : null;
              const content = (
                <>
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <Activity className="h-3 w-3" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium leading-5 text-slate-700">{event.message}</span>
                    <span className="block text-[10px] text-muted">{relative(event.at)}</span>
                  </span>
                  {href ? <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300" /> : null}
                </>
              );
              return href ? (
                <Link key={event.id} href={href} className="flex items-start gap-2.5 px-4 py-2.5 transition hover:bg-slate-50">
                  {content}
                </Link>
              ) : (
                <div key={event.id} className="flex items-start gap-2.5 px-4 py-2.5">
                  {content}
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card className="bg-gradient-to-br from-slate-900 to-slate-800 text-white">
          <CardBody className="flex h-full flex-col">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/80">
              <Scissors className="h-3 w-3" /> Repurpose Studio Lite
            </span>
            <h2 className="mt-3 text-lg font-semibold tracking-[-0.01em] text-white">One recording, every format</h2>
            <p className="mt-1 text-xs leading-5 text-white/70">
              Turn a long video, podcast or livestream into 3, 5 or 10 vertical clips. Review captions, approve the
              best ones, then file them in Vault with inherited licenses.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <Link href="/studio?new=1">
                <Button variant="secondary" size="sm" className="border-white/20 bg-white text-slate-900 hover:bg-slate-100">
                  <Plus className="h-3.5 w-3.5" /> New job
                </Button>
              </Link>
              <Link href="/studio" className="text-xs font-medium text-white/80 hover:text-white">
                View history
              </Link>
            </div>
            <div className="mt-auto pt-5">
              <div className="flex items-center justify-between text-[10px] text-white/60">
                <span>{scope.jobs.length} jobs this quarter</span>
                <span>{scope.outputs.filter((output) => output.status === "approved").length} approved clips</span>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-white/80"
                  style={{
                    width: `${Math.min(100, (scope.outputs.filter((output) => output.status === "approved").length / Math.max(1, scope.outputs.length)) * 100)}%`,
                  }}
                />
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle
              subtitle="Rights, claims and money that need a decision."
              action={
                <Link href="/vault" className="text-xs font-semibold text-accent hover:underline">
                  Vault
                </Link>
              }
            >
              Rights radar
            </CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            {scope.licenses
              .filter((license) => license.status !== "active")
              .slice(0, 4)
              .map((license) => {
                const asset = scope.assets.find((item) => item.id === license.assetId);
                if (!asset) return null;
                const days = license.endDate
                  ? Math.round((new Date(license.endDate).getTime() - now.getTime()) / 86400000)
                  : null;
                return (
                  <Link
                    key={license.id}
                    href={`/vault/${asset.id}?tab=licenses${license.status === "missing" ? "&add=1" : ""}`}
                    className="block rounded-lg border border-line p-3 transition hover:border-slate-300 hover:bg-slate-50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-1 text-xs font-semibold text-ink">{asset.title}</p>
                      <Badge tone={license.status === "missing" ? "danger" : license.status === "expired" ? "danger" : "warning"}>
                        {license.status === "missing" ? "Missing" : days !== null && days < 0 ? "Expired" : `${days}d left`}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[10px] text-muted">
                      {license.licensor} · {license.kind}
                    </p>
                    <div className="mt-2">
                      <Progress
                        value={days === null ? 100 : Math.max(4, Math.min(100, (days / 90) * 100))}
                        tone={license.status === "missing" ? "danger" : "warning"}
                      />
                    </div>
                  </Link>
                );
              })}
            {scope.licenses.filter((license) => license.status !== "active").length === 0 ? (
              <div className="py-6 text-center">
                <ShieldCheck className="mx-auto h-6 w-6 text-success" />
                <p className="mt-2 text-xs font-medium text-ink">All licenses are active</p>
                <p className="mt-0.5 text-[11px] text-muted">Nothing expires in the next 30 days.</p>
              </div>
            ) : null}
            <Link href="/claims" className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100">
              <span className="inline-flex items-center gap-2">
                <ShieldAlert className="h-3.5 w-3.5 text-slate-400" />
                {scope.claims.filter((claim) => claim.status === "open").length} open claims to review
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            </Link>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function ActionRow({ action }: { action: NextAction }) {
  const Icon = actionIcons[action.type] ?? CheckCircle2;
  return (
    <Link href={action.href} className="flex items-start gap-2.5 px-4 py-2.5 transition hover:bg-slate-50">
      <span
        className={cn(
          "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
          action.severity === "critical"
            ? "bg-danger-soft text-danger"
            : action.severity === "warning"
              ? "bg-warning-soft text-warning"
              : "bg-info-soft text-info",
        )}
      >
        <Icon className="h-3 w-3" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-ink">{action.title}</span>
        <span className="mt-0.5 block truncate text-[10px] text-muted">{action.detail}</span>
      </span>
      <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300" />
    </Link>
  );
}

function SparklineCell({ values, color }: { values: number[]; color: string }) {
  if (!values.length) return null;
  const width = 64;
  const height = 22;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const points = values
    .map((value, index) => `${(index / Math.max(values.length - 1, 1)) * width},${height - 2 - ((value - min) / span) * (height - 4)}`)
    .join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <polyline points={points} fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
