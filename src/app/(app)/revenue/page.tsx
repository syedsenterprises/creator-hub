"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { isAfter, isSameMonth, parseISO, subDays, subMonths } from "date-fns";
import { ArrowUpRight, CalendarClock, Download, ReceiptText, Search, Wallet } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { BarList, LineChart } from "@/components/charts";
import { StatCard } from "@/components/stat-card";
import { useStore } from "@/lib/store";
import { monthRevenue, revenueByChannel, revenueMix, revenueSummary } from "@/lib/metrics";
import {
  REVENUE_SOURCE_COLORS,
  REVENUE_SOURCE_LABELS,
} from "@/lib/domain";
import { compactNumber, downloadFile, formatDate, money, moneyCompact, toCsv } from "@/lib/format";
import { toast } from "@/components/ui/toast";

const payoutTone: Record<string, "success" | "info" | "warning"> = {
  paid: "success",
  scheduled: "info",
  pending: "warning",
};

const payoutLabel: Record<string, string> = {
  paid: "Paid",
  scheduled: "Scheduled",
  pending: "Pending",
};

export default function RevenuePage() {
  const { scope } = useStore();
  const now = useMemo(() => new Date(), []);
  const [range, setRange] = useState("90");
  const [source, setSource] = useState("all");
  const [channelId, setChannelId] = useState("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");

  const totals = revenueSummary(scope.revenue);
  const month = revenueSummary(monthRevenue(scope.revenue, now));
  const mix = revenueMix(scope.revenue);
  const byChannel = revenueByChannel(scope, scope.revenue);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scope.revenue
      .filter((entry) => {
        if (range === "month" && !isSameMonth(parseISO(entry.occurredAt), now)) return false;
        if (range === "30" && !isAfter(parseISO(entry.occurredAt), subDays(now, 30))) return false;
        if (range === "90" && !isAfter(parseISO(entry.occurredAt), subDays(now, 90))) return false;
        if (source !== "all" && entry.source !== source) return false;
        if (channelId !== "all" && entry.channelId !== channelId) return false;
        if (status !== "all" && entry.payoutStatus !== status) return false;
        if (q) {
          const deal = scope.deals.find((item) => item.id === entry.dealId);
          const haystack = `${entry.label} ${deal?.brandName ?? ""} ${entry.source}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : -1));
  }, [scope, range, source, channelId, status, query, now]);

  const filteredSummary = revenueSummary(filtered);

  const upcomingPayouts = scope.revenue
    .filter((entry) => entry.payoutStatus !== "paid" && entry.payoutDate)
    .sort((a, b) => (a.payoutDate! < b.payoutDate! ? -1 : 1))
    .slice(0, 6);
  const unscheduled = scope.revenue.filter((entry) => entry.payoutStatus !== "paid" && !entry.payoutDate);

  const months = Array.from({ length: 6 }, (_, index) => subMonths(now, 5 - index));
  const monthSeries = months.map((date) =>
    revenueSummary(scope.revenue.filter((entry) => isSameMonth(parseISO(entry.occurredAt), date))).net,
  );

  const exportCsv = () => {
    const csv = toCsv([
      ["Date", "Label", "Source", "Channel", "Deal", "Gross USD", "Fees USD", "Net USD", "Payout status", "Payout date"],
      ...filtered.map((entry) => {
        const deal = scope.deals.find((item) => item.id === entry.dealId);
        const channel = scope.channels.find((item) => item.id === entry.channelId);
        return [
          entry.occurredAt,
          entry.label,
          entry.source,
          channel?.displayName ?? "",
          deal?.brandName ?? "",
          (entry.grossMinor / 100).toFixed(2),
          ((entry.platformFeeMinor + entry.processingFeeMinor) / 100).toFixed(2),
          (entry.netMinor / 100).toFixed(2),
          entry.payoutStatus,
          entry.payoutDate ?? "",
        ];
      }),
    ]);
    downloadFile("creator-hub-revenue.csv", csv);
    toast({ title: "Revenue CSV exported", description: `${filtered.length} entries, ${money(filteredSummary.net)} net.` });
  };

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow="Command center"
        title="Revenue"
        subtitle="A unified ledger across platform payouts and brand deals, with the fees that actually hit your bank account."
        actions={
          <>
            <Button variant="secondary" onClick={exportCsv}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Link href="/deals">
              <Button>
                <ReceiptText className="h-4 w-4" /> Open deals
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Gross revenue" value={money(totals.gross)} sub={`${money(month.gross)} this month`} icon={Wallet} tone="accent" />
        <StatCard label="Net after fees" value={money(totals.net)} sub={`${money(totals.fees)} platform + processing fees`} icon={Wallet} tone="success" />
        <StatCard label="Pending payouts" value={money(totals.pending)} sub={`${scope.revenue.filter((entry) => entry.payoutStatus !== "paid").length} entries not settled`} icon={CalendarClock} tone="warning" />
        <StatCard label="Sponsor share" value={`${totals.net ? Math.round((mix.filter((item) => item.source === "sponsorship").reduce((sum, item) => sum + item.amount, 0) / totals.net) * 100) : 0}%`} sub="Of all-time net revenue" icon={ReceiptText} tone="info" />
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle
              subtitle="Revenue entries update when invoices are marked paid."
              action={<Badge tone="neutral">{filtered.length} rows</Badge>}
            >
              Revenue ledger
            </CardTitle>
          </CardHeader>
          <div className="flex flex-col gap-2 border-b border-line px-4 py-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search entries or brands…"
                className="h-8 pl-8 text-xs"
                aria-label="Search revenue"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Select value={range} onChange={(event) => setRange(event.target.value)} className="h-8 text-xs" aria-label="Date range">
                <option value="all">All time</option>
                <option value="month">This month</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
              </Select>
              <Select value={source} onChange={(event) => setSource(event.target.value)} className="h-8 text-xs" aria-label="Source">
                <option value="all">All sources</option>
                {Object.entries(REVENUE_SOURCE_LABELS).map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </Select>
              <Select value={channelId} onChange={(event) => setChannelId(event.target.value)} className="h-8 text-xs" aria-label="Channel">
                <option value="all">All channels</option>
                {scope.channels.map((channel) => (
                  <option key={channel.id} value={channel.id}>{channel.displayName}</option>
                ))}
              </Select>
              <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-8 text-xs" aria-label="Payout status">
                <option value="all">Any payout</option>
                <option value="paid">Paid</option>
                <option value="scheduled">Scheduled</option>
                <option value="pending">Pending</option>
              </Select>
            </div>
          </div>
          <div className="flex items-center justify-between border-b border-line bg-slate-50/60 px-4 py-2 text-[11px] text-muted">
            <span>{filtered.length} entries</span>
            <span className="num">
              Gross {money(filteredSummary.gross)} · Net <strong className="text-ink">{money(filteredSummary.net)}</strong>
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr>
                  <th className="table-th">Date</th>
                  <th className="table-th">Entry</th>
                  <th className="table-th">Channel / deal</th>
                  <th className="table-th text-right">Gross</th>
                  <th className="table-th text-right">Fees</th>
                  <th className="table-th text-right">Net</th>
                  <th className="table-th">Payout</th>
                  <th className="table-th" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => {
                  const deal = scope.deals.find((item) => item.id === entry.dealId);
                  const channel = scope.channels.find((item) => item.id === entry.channelId);
                  return (
                    <tr key={entry.id} className="group last:[&>td]:border-b-0">
                      <td className="table-td whitespace-nowrap text-xs text-muted">{formatDate(entry.occurredAt, "MMM d, yyyy")}</td>
                      <td className="table-td">
                        <p className="text-xs font-medium text-ink">{entry.label}</p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-muted">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: REVENUE_SOURCE_COLORS[entry.source] ?? "#64748B" }} />
                          {REVENUE_SOURCE_LABELS[entry.source] ?? entry.source}
                        </p>
                      </td>
                      <td className="table-td text-xs">
                        {deal ? (
                          <Link href={`/deals/${deal.id}?tab=invoice`} className="font-medium text-slate-700 hover:text-accent">
                            {deal.brandName}
                          </Link>
                        ) : (
                          channel?.displayName ?? "—"
                        )}
                        {deal && channel ? <p className="mt-0.5 text-[10px] text-muted">{channel.displayName}</p> : null}
                      </td>
                      <td className="table-td text-right num">{money(entry.grossMinor)}</td>
                      <td className="table-td text-right text-xs text-muted num">
                        {entry.platformFeeMinor + entry.processingFeeMinor ? money(entry.platformFeeMinor + entry.processingFeeMinor) : "—"}
                      </td>
                      <td className="table-td text-right font-medium text-ink num">{money(entry.netMinor)}</td>
                      <td className="table-td">
                        <Badge tone={payoutTone[entry.payoutStatus]} dot>{payoutLabel[entry.payoutStatus]}</Badge>
                        {entry.payoutDate ? <p className="mt-0.5 text-[10px] text-muted">{formatDate(entry.payoutDate, "MMM d")}</p> : null}
                      </td>
                      <td className="table-td text-right">
                        {deal ? (
                          <Link href={`/deals/${deal.id}?tab=invoice`} aria-label={`Open ${deal.brandName} deal`} className="inline-flex rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-accent">
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10">
                      <EmptyState
                        icon={Wallet}
                        title="No revenue matches"
                        description="Loosen the filters or mark an invoice paid to add a ledger entry."
                        primary={
                          <Button size="sm" variant="secondary" onClick={() => { setRange("all"); setSource("all"); setChannelId("all"); setStatus("all"); setQuery(""); }}>
                            Clear filters
                          </Button>
                        }
                        className="py-2"
                      />
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle subtitle="Scheduled by the mock payout engine." action={<Badge tone="info">{upcomingPayouts.length} upcoming</Badge>}>
                Payout calendar
              </CardTitle>
            </CardHeader>
            <div className="divide-y divide-line/70">
              {upcomingPayouts.map((entry) => (
                <div key={entry.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg border border-line">
                    <span className="text-[9px] font-semibold uppercase leading-none text-muted">{formatDate(entry.payoutDate!, "MMM")}</span>
                    <span className="text-xs font-semibold leading-tight">{formatDate(entry.payoutDate!, "d")}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ink">{entry.label}</p>
                    <p className="text-[10px] text-muted">{REVENUE_SOURCE_LABELS[entry.source]} · net payout</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold text-ink num">{money(entry.netMinor)}</p>
                    <Badge tone={payoutTone[entry.payoutStatus]} className="mt-0.5">{payoutLabel[entry.payoutStatus]}</Badge>
                  </div>
                </div>
              ))}
              {upcomingPayouts.length === 0 ? <p className="px-4 py-6 text-center text-xs text-muted">No scheduled payouts.</p> : null}
            </div>
            {unscheduled.length ? (
              <div className="flex items-center justify-between border-t border-line bg-slate-50/70 px-4 py-2 text-[11px] text-muted">
                <span>{unscheduled.length} entries with no payout date</span>
                <span className="font-medium text-slate-700 num">{money(revenueSummary(unscheduled).net)}</span>
              </div>
            ) : null}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="Net revenue for the last six calendar months.">Monthly trend</CardTitle>
            </CardHeader>
            <CardBody>
              <LineChart
                series={[{ id: "net", label: "Net revenue", color: "#059669", values: monthSeries }]}
                labels={months.map((date) => formatDate(date.toISOString(), "MMM"))}
                height={168}
                showLegend={false}
                valueFormat={(value) => moneyCompact(value)}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="Where the money comes from, all time.">Revenue by source</CardTitle>
            </CardHeader>
            <CardBody>
              <BarList
                rows={mix.map((entry) => ({
                  label: REVENUE_SOURCE_LABELS[entry.source] ?? entry.source,
                  value: entry.amount,
                  color: REVENUE_SOURCE_COLORS[entry.source] ?? "#64748B",
                  meta: totals.net ? `${Math.round((entry.amount / totals.net) * 100)}% of net` : undefined,
                }))}
                valueFormat={(value) => moneyCompact(value)}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="Net revenue attributed by channel.">Revenue by channel</CardTitle>
            </CardHeader>
            <CardBody>
              <BarList
                rows={byChannel.map((entry) => {
                  const channel = scope.channels.find((item) => item.id === entry.channelId);
                  return {
                    label: entry.label,
                    value: entry.amount,
                    color: channel?.color ?? "#64748B",
                    meta: `${compactNumber(entry.amount / 100)} USD net`,
                  };
                })}
                valueFormat={(value) => moneyCompact(value)}
              />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
