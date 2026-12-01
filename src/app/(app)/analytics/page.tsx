"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { isAfter, isBefore, parseISO, subDays } from "date-fns";
import { ArrowUpRight, Clock, Download, Eye, LineChart as LineChartIcon, Users, Wallet } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/tabs";
import { BarList, LineChart, type ChartSeries } from "@/components/charts";
import { StatCard } from "@/components/stat-card";
import { PlatformMark } from "@/components/platform";
import { useStore } from "@/lib/store";
import { contentRows, contentTotals, metricsForChannel, revenueByChannel, revenueSummary } from "@/lib/metrics";
import { compactNumber, downloadFile, formatDate, money, moneyCompact, percent, toCsv } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const RANGES = [
  { id: "7", label: "7 days" },
  { id: "30", label: "30 days" },
  { id: "90", label: "90 days" },
];

const METRICS = [
  { id: "views", label: "Views" },
  { id: "watch", label: "Watch time" },
  { id: "followers", label: "Followers" },
];

export default function AnalyticsPage() {
  const { state, scope } = useStore();
  const [range, setRange] = useState("30");
  const [metric, setMetric] = useState("views");
  const [indexed, setIndexed] = useState(true);
  const days = Number(range);
  const now = new Date();
  const connected = useMemo(
    () => scope.channels.filter((channel) => channel.status === "mock_connected"),
    [scope.channels],
  );
  const [selected, setSelected] = useState<string[]>(() => connected.slice(0, 3).map((channel) => channel.id));

  useEffect(() => {
    setSelected(connected.slice(0, 3).map((channel) => channel.id));
  }, [connected]);

  const active = selected.filter((id) => connected.some((channel) => channel.id === id));
  const channelSeries = active
    .map((id) => connected.find((channel) => channel.id === id)!)
    .map((channel) => {
      const metrics = metricsForChannel(state, channel.id, days);
      const values = metrics.map((entry) =>
        metric === "views" ? entry.views : metric === "watch" ? Math.round(entry.watchMinutes / 60) : entry.followers,
      );
      return { channel, metrics, values };
    });

  const labels = channelSeries[0]?.metrics.map((entry) => formatDate(entry.date, days > 30 ? "MMM d" : "MMM d")) ?? [];

  const series: ChartSeries[] = channelSeries.map((row) => {
    const first = row.values[0] || 1;
    return {
      id: row.channel.id,
      label: row.channel.displayName,
      color: row.channel.color,
      values: indexed ? row.values.map((value) => Number(((value / first) * 100).toFixed(1))) : row.values,
    };
  });

  const totals = useMemo(() => {
    const views = channelSeries.reduce((sum, row) => sum + row.metrics.reduce((total, entry) => total + entry.views, 0), 0);
    const watchHours = channelSeries.reduce(
      (sum, row) => sum + row.metrics.reduce((total, entry) => total + entry.watchMinutes, 0) / 60,
      0,
    );
    const followerGrowth = channelSeries.reduce((sum, row) => {
      if (!row.metrics.length) return sum;
      return sum + (row.metrics[row.metrics.length - 1].followers - row.metrics[0].followers);
    }, 0);
    return { views, watchHours, followerGrowth };
  }, [channelSeries]);

  const from = subDays(now, days);
  const rangeRevenue = scope.revenue.filter((entry) => isAfter(parseISO(entry.occurredAt), from) && isBefore(parseISO(entry.occurredAt), now));
  const revenue = revenueSummary(rangeRevenue);
  const previousRevenue = revenueSummary(
    scope.revenue.filter((entry) => {
      const at = parseISO(entry.occurredAt);
      return isAfter(at, subDays(now, days * 2)) && isBefore(at, from);
    }),
  );
  const revenueDelta = previousRevenue.gross ? ((revenue.gross - previousRevenue.gross) / previousRevenue.gross) * 100 : 0;
  const rows = contentRows(scope, state, days, now);
  const rowTotals = contentTotals(rows);
  const mix = revenueByChannel(scope, rangeRevenue);
  const topContent = [...rows].sort((a, b) => b.views - a.views).slice(0, 4);

  const toggleChannel = (id: string) => {
    if (active.includes(id)) {
      if (active.length === 1) {
        toast({ title: "Keep at least one channel", description: "Select another channel before removing this one.", variant: "warning" });
        return;
      }
      setSelected(active.filter((entry) => entry !== id));
      return;
    }
    if (active.length >= 4) {
      toast({ title: "Compare up to four channels", description: "Deselect a channel to add another.", variant: "warning" });
      return;
    }
    setSelected([...active, id]);
  };

  const exportCsv = () => {
    const csv = toCsv([
      ["Title", "Type", "Channel", "Published", "Views", "Engagement %", "Sponsor (USD)", "Revenue (USD)"],
      ...rows.map((row) => [
        row.asset.title,
        row.asset.type,
        row.channel?.displayName ?? "Unassigned",
        row.publishedAt,
        row.views,
        row.engagement.toFixed(1),
        (row.sponsorMinor / 100).toFixed(2),
        (row.revenueMinor / 100).toFixed(2),
      ]),
    ]);
    downloadFile(`content-performance-${days}d.csv`, csv);
    toast({ title: "CSV exported", description: `${rows.length} content rows for the last ${days} days.` });
  };

  const valueFormat = (value: number) => {
    if (indexed) return `${Math.round(value)}`;
    if (metric === "watch") return `${compactNumber(value)}h`;
    return compactNumber(value);
  };

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow="Command center"
        title="Analytics"
        subtitle="Cross-channel performance from mock platform data. Compare up to four channels, switch metrics, and follow the revenue each piece of content earns."
        actions={
          <>
            <Button variant="secondary" onClick={exportCsv}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Link href="/revenue">
              <Button variant="secondary">
                <Wallet className="h-4 w-4" /> Revenue ledger
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label={`Views · ${days}d`} value={compactNumber(totals.views)} sub="Across selected channels" icon={Eye} tone="accent" />
        <StatCard label={`Watch time · ${days}d`} value={`${compactNumber(Math.round(totals.watchHours))}h`} sub="Estimated from platform minutes" icon={Clock} tone="info" />
        <StatCard
          label="Follower growth"
          value={`${totals.followerGrowth >= 0 ? "+" : ""}${compactNumber(totals.followerGrowth)}`}
          sub={`Net new across ${active.length} channels`}
          icon={Users}
          tone="success"
        />
        <StatCard
          label="Net revenue"
          value={money(revenue.net)}
          sub={`${money(revenue.gross)} gross in range`}
          delta={revenueDelta}
          icon={Wallet}
          tone="warning"
          href="/revenue"
        />
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle
            subtitle={indexed ? "Each channel indexed to 100 at the start of the range for shape comparison." : "Absolute daily values in the selected metric."}
            action={<Badge tone="accent">{active.length} of 4 channels</Badge>}
          >
            {METRICS.find((item) => item.id === metric)?.label} over time
          </CardTitle>
        </CardHeader>
        <CardBody>
          <div className="flex flex-col gap-3 border-b border-line pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl options={RANGES} value={range} onChange={setRange} ariaLabel="Date range" />
              <SegmentedControl options={METRICS} value={metric} onChange={setMetric} ariaLabel="Metric" />
              <button
                type="button"
                onClick={() => setIndexed((value) => !value)}
                aria-pressed={indexed}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition",
                  indexed ? "border-accent/30 bg-accent-soft text-accent" : "border-line bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                <LineChartIcon className="h-3.5 w-3.5" /> Index to 100
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {connected.map((channel) => {
                const on = active.includes(channel.id);
                return (
                  <button
                    key={channel.id}
                    type="button"
                    onClick={() => toggleChannel(channel.id)}
                    aria-pressed={on}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium transition",
                      on ? "border-slate-300 bg-slate-50 text-ink" : "border-line bg-white text-slate-400 hover:text-slate-600",
                    )}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: on ? channel.color : "#CBD5E1" }} />
                    {channel.displayName}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="pt-4">
            {active.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No channels connected"
                description="Connect a channel in Settings to start collecting mock analytics."
                primary={
                  <Link href="/settings#channels">
                    <Button size="sm">Connect a channel</Button>
                  </Link>
                }
              />
            ) : (
              <LineChart
                series={series}
                labels={labels}
                height={300}
                valueFormat={valueFormat}
                xFormat={(label) => label}
              />
            )}
          </div>
          <div className="mt-3 grid gap-2 border-t border-line pt-3 text-[10px] text-muted sm:grid-cols-3">
            <p>Data source: deterministic mock platform sync, refreshed when the demo loads.</p>
            <p>Revenue attribution splits channel revenue by views and sponsor fees by linked deliverables.</p>
            <p className="sm:text-right">Indexed view starts every series at 100 for the first day.</p>
          </div>
        </CardBody>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle
              subtitle={`${rows.length} published items in range · ${money(rowTotals.revenue)} attributed revenue.`}
              action={
                <Button variant="ghost" size="sm" onClick={exportCsv}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
              }
            >
              Content performance
            </CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr>
                  <th className="table-th">Content</th>
                  <th className="table-th">Channel</th>
                  <th className="table-th">Published</th>
                  <th className="table-th text-right">Views</th>
                  <th className="table-th text-right">Engagement</th>
                  <th className="table-th text-right">Sponsor</th>
                  <th className="table-th text-right">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.asset.id} className="group">
                    <td className="table-td">
                      <Link href={`/vault/${row.asset.id}`} className="flex items-center gap-2">
                        <span className="h-8 w-11 shrink-0 overflow-hidden rounded-md border border-line bg-slate-100">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={row.asset.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                        </span>
                        <span className="min-w-0">
                          <span className="block max-w-[260px] truncate text-xs font-medium text-ink group-hover:text-accent">
                            {row.asset.title}
                          </span>
                          <span className="mt-0.5 block text-[10px] uppercase tracking-wide text-muted">{row.asset.type}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="table-td">
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        {row.channel ? <PlatformMark platform={row.channel.platform} size="xs" /> : null}
                        <span className="max-w-[110px] truncate">{row.channel?.displayName ?? "—"}</span>
                      </span>
                    </td>
                    <td className="table-td whitespace-nowrap text-xs">{formatDate(row.publishedAt, "MMM d")}</td>
                    <td className="table-td text-right num">{compactNumber(row.views)}</td>
                    <td className="table-td text-right num">{percent(row.engagement)}</td>
                    <td className="table-td text-right num">{row.sponsorMinor ? moneyCompact(row.sponsorMinor) : "—"}</td>
                    <td className="table-td text-right font-medium text-ink num">{moneyCompact(row.revenueMinor)}</td>
                  </tr>
                ))}
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-xs text-muted">
                      No content published in the last {days} days. Try a longer range.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle subtitle="Net revenue attributed to each channel in range.">Channel mix</CardTitle>
            </CardHeader>
            <CardBody>
              <BarList
                rows={mix.map((item) => {
                  const channel = scope.channels.find((entry) => entry.id === item.channelId);
                  return {
                    label: item.label,
                    value: item.amount,
                    color: channel?.color ?? "#64748B",
                    meta: revenue.net ? `${Math.round((item.amount / revenue.net) * 100)}% of net revenue` : undefined,
                  };
                })}
                valueFormat={(value) => moneyCompact(value)}
              />
              {mix.length === 0 ? <p className="text-xs text-muted">No revenue logged in this range.</p> : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="Highest reach in range.">Top content</CardTitle>
            </CardHeader>
            <div className="divide-y divide-line/70">
              {topContent.map((row, index) => (
                <Link key={row.asset.id} href={`/vault/${row.asset.id}`} className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-slate-50">
                  <span className="w-4 text-center text-[10px] font-semibold text-slate-400">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ink">{row.asset.title}</p>
                    <p className="text-[10px] text-muted">
                      {compactNumber(row.views)} views · {moneyCompact(row.revenueMinor)}
                    </p>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                </Link>
              ))}
              {topContent.length === 0 ? <p className="px-4 py-6 text-center text-xs text-muted">No published content yet.</p> : null}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
