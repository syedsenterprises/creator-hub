import {
  differenceInCalendarDays,
  endOfDay,
  isAfter,
  isBefore,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  subDays,
} from "date-fns";
import { aggregateLicenseStatus } from "./domain";
import type {
  AppState,
  Asset,
  Channel,
  ContentRow,
  Deal,
  Invoice,
  License,
  LinkCard,
  RevenueEntry,
  RepurposeOutput,
  Workspace,
} from "./types";

export interface Scope {
  workspace: Workspace;
  channels: Channel[];
  assets: Asset[];
  licenses: License[];
  usages: AppState["usages"];
  claims: AppState["claims"];
  claimEvidence: AppState["claimEvidence"];
  claimPackets: AppState["claimPackets"];
  deals: Deal[];
  deliverables: AppState["deliverables"];
  contracts: AppState["contracts"];
  invoices: Invoice[];
  revenue: RevenueEntry[];
  tasks: AppState["tasks"];
  ideas: AppState["ideas"];
  calendar: AppState["calendar"];
  jobs: AppState["jobs"];
  outputs: RepurposeOutput[];
  activities: AppState["activities"];
  links: LinkCard[];
}

export function scopeState(state: AppState, workspaceId: string): Scope {
  const workspace = state.workspaces.find((w) => w.id === workspaceId) ?? state.workspaces[0];
  const channels = state.channels.filter((c) => c.workspaceId === workspace.id);
  const assets = state.assets.filter((a) => a.workspaceId === workspace.id);
  const assetIds = new Set(assets.map((a) => a.id));
  const claims = state.claims.filter((c) => c.workspaceId === workspace.id);
  const claimIds = new Set(claims.map((c) => c.id));
  const deals = state.deals.filter((d) => d.workspaceId === workspace.id);
  const dealIds = new Set(deals.map((d) => d.id));
  const jobs = state.jobs.filter((j) => j.workspaceId === workspace.id);
  const jobIds = new Set(jobs.map((j) => j.id));
  return {
    workspace,
    channels,
    assets,
    licenses: state.licenses.filter((l) => assetIds.has(l.assetId)),
    usages: state.usages.filter((u) => assetIds.has(u.assetId)),
    claims,
    claimEvidence: state.claimEvidence.filter((e) => claimIds.has(e.claimId)),
    claimPackets: state.claimPackets.filter((p) => claimIds.has(p.claimId)),
    deals,
    deliverables: state.deliverables.filter((d) => dealIds.has(d.dealId)),
    contracts: state.contracts.filter((c) => dealIds.has(c.dealId)),
    invoices: state.invoices.filter((i) => dealIds.has(i.dealId)),
    revenue: state.revenue.filter((r) => r.workspaceId === workspace.id),
    tasks: state.tasks.filter((t) => t.workspaceId === workspace.id),
    ideas: state.ideas.filter((i) => i.workspaceId === workspace.id),
    calendar: state.calendar.filter((c) => c.workspaceId === workspace.id),
    jobs,
    outputs: state.outputs.filter((o) => jobIds.has(o.jobId)),
    activities: state.activities.filter((a) => a.workspaceId === workspace.id),
    links: (state.links ?? [])
      .filter((l) => l.workspaceId === workspace.id)
      .sort((a, b) => a.sortOrder - b.sortOrder),
  };
}

export function revenueSummary(entries: RevenueEntry[]) {
  return entries.reduce(
    (acc, entry) => {
      acc.gross += entry.grossMinor;
      acc.fees += entry.platformFeeMinor + entry.processingFeeMinor;
      acc.net += entry.netMinor;
      if (entry.payoutStatus !== "paid") acc.pending += entry.netMinor;
      return acc;
    },
    { gross: 0, fees: 0, net: 0, pending: 0 },
  );
}

export function monthRevenue(entries: RevenueEntry[], now = new Date()) {
  return entries.filter((entry) => isSameMonth(parseISO(entry.occurredAt), now));
}

export function audienceTotal(channels: Channel[]) {
  return channels
    .filter((channel) => channel.status === "mock_connected")
    .reduce((sum, channel) => sum + channel.followerCount, 0);
}

export function audienceDelta(channels: Channel[]) {
  if (!channels.length) return 0;
  const connected = channels.filter((channel) => channel.status === "mock_connected");
  const current = connected.reduce((sum, channel) => sum + channel.followerCount, 0);
  const previous = connected.reduce(
    (sum, channel) => sum + channel.followerCount / (1 + channel.revision30d / 100),
    0,
  );
  if (!previous) return 0;
  return ((current - previous) / previous) * 100;
}

export function metricsForChannel(state: AppState, channelId: string, days = 30) {
  const sorted = state.metrics
    .filter((metric) => metric.channelId === channelId)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return sorted.slice(-days);
}

export function channelPerformance(state: AppState, channels: Channel[]) {
  const now = new Date();
  return channels
    .filter((channel) => channel.status === "mock_connected")
    .map((channel) => {
      const metrics = metricsForChannel(state, channel.id, 30);
      const views = metrics.reduce((sum, metric) => sum + metric.views, 0);
      const watchHours = metrics.reduce((sum, metric) => sum + metric.watchMinutes, 0) / 60;
      const revenue = state.revenue
        .filter(
          (entry) =>
            entry.channelId === channel.id &&
            isAfter(parseISO(entry.occurredAt), subDays(now, 30)),
        )
        .reduce((sum, entry) => sum + entry.netMinor, 0);
      const sparkline = metrics.map((metric) => metric.views);
      return {
        channel,
        views,
        watchHours,
        revenue,
        sparkline,
        engagement:
          metrics.reduce((sum, metric) => sum + metric.engagementRate, 0) /
          Math.max(metrics.length, 1),
      };
    });
}

export function revenueMix(entries: RevenueEntry[]) {
  const map = new Map<string, number>();
  entries.forEach((entry) => {
    map.set(entry.source, (map.get(entry.source) ?? 0) + entry.netMinor);
  });
  return Array.from(map.entries())
    .map(([source, amount]) => ({ source, amount }))
    .sort((a, b) => b.amount - a.amount);
}

function channelForDeal(scope: Scope, dealId: string): string | undefined {
  const deliverable = scope.deliverables.find((d) => d.dealId === dealId && d.channelId);
  return deliverable?.channelId ?? scope.channels[0]?.id;
}

export function revenueByChannel(scope: Scope, entries: RevenueEntry[]) {
  const map = new Map<string, number>();
  entries.forEach((entry) => {
    const channelId =
      entry.channelId ?? (entry.dealId ? channelForDeal(scope, entry.dealId) : undefined);
    const key = channelId ?? "unassigned";
    map.set(key, (map.get(key) ?? 0) + entry.netMinor);
  });
  return Array.from(map.entries())
    .map(([channelId, amount]) => ({
      channelId,
      label:
        channelId === "unassigned"
          ? "Unassigned"
          : scope.channels.find((channel) => channel.id === channelId)?.displayName ?? "Channel",
      amount,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function contentRows(
  scope: Scope,
  state: AppState,
  days: number,
  now = new Date(),
): ContentRow[] {
  const start = startOfDay(subDays(now, days - 1));
  const end = endOfDay(now);
  const content = scope.assets
    .filter(
      (asset) =>
        asset.status !== "archived" &&
        asset.publishedAt &&
        ["video", "audio", "doc"].includes(asset.type) &&
        isAfter(parseISO(asset.publishedAt), start) &&
        isBefore(parseISO(asset.publishedAt), end),
    )
    .sort((a, b) => (a.publishedAt! < b.publishedAt! ? 1 : -1));

  const channelViews = new Map<string, number>();
  const channelPool = new Map<string, number>();
  const rangeRevs = scope.revenue.filter((entry) => {
    const at = parseISO(entry.occurredAt);
    return isAfter(at, start) && isBefore(at, end);
  });

  content.forEach((asset) => {
    if (!asset.channelId) return;
    const channelMetrics = metricsForChannel(state, asset.channelId, 30);
    const views30 = channelMetrics.reduce((sum, metric) => sum + metric.views, 0);
    const factor = views30 > 0 ? days / 30 : 0;
    const views = Math.round((asset.views30d ?? 0) * factor);
    channelViews.set(asset.channelId, (channelViews.get(asset.channelId) ?? 0) + views);
  });

  rangeRevs.forEach((entry) => {
    if (entry.channelId && entry.source !== "sponsorship") {
      channelPool.set(entry.channelId, (channelPool.get(entry.channelId) ?? 0) + entry.netMinor);
    }
  });

  const sponsorByAsset = new Map<string, number>();
  rangeRevs
    .filter((entry) => entry.source === "sponsorship" && entry.dealId)
    .forEach((entry) => {
      const linked = scope.deliverables.filter(
        (deliverable) => deliverable.dealId === entry.dealId && deliverable.assetId,
      );
      if (!linked.length) return;
      const share = entry.netMinor / linked.length;
      linked.forEach((deliverable) => {
        const current = sponsorByAsset.get(deliverable.assetId!) ?? 0;
        sponsorByAsset.set(deliverable.assetId!, current + share);
      });
    });

  return content.map((asset) => {
    const channel = scope.channels.find((c) => c.id === asset.channelId);
    const views = Math.round((asset.views30d ?? 0) * (days / 30));
    const channelTotalViews = asset.channelId ? channelViews.get(asset.channelId) ?? 0 : 0;
    const channelPoolAmount = asset.channelId ? channelPool.get(asset.channelId) ?? 0 : 0;
    const allocated =
      channelTotalViews > 0 ? Math.round((channelPoolAmount * views) / channelTotalViews) : 0;
    const sponsor = sponsorByAsset.get(asset.id) ?? 0;
    return {
      asset,
      channel,
      publishedAt: asset.publishedAt!,
      views,
      engagement: asset.engagementRate ?? 0,
      revenueMinor: allocated + sponsor,
      sponsorMinor: sponsor,
    };
  });
}

export function contentTotals(rows: ContentRow[]) {
  return rows.reduce(
    (acc, row) => {
      acc.views += row.views;
      acc.revenue += row.revenueMinor;
      acc.sponsor += row.sponsorMinor;
      return acc;
    },
    { views: 0, revenue: 0, sponsor: 0 },
  );
}

export function hoursSaved(outputs: RepurposeOutput[], invoices: Invoice[], licenses: License[]) {
  const approved = outputs.filter((output) => output.status === "approved").length;
  const paid = invoices.filter((invoice) => invoice.status === "paid").length;
  return Number((0.75 * approved + 0.5 * paid + 0.25 * licenses.length).toFixed(1));
}

export function upcomingCalendar(scope: Scope, limit = 5, now = new Date()) {
  return scope.calendar
    .filter((item) => isAfter(parseISO(item.scheduledAt), startOfDay(now)))
    .sort((a, b) => (a.scheduledAt > b.scheduledAt ? 1 : -1))
    .slice(0, limit);
}

export function licenseStatuses(scope: Scope) {
  const map = new Map<string, License[]>();
  scope.assets.forEach((asset) => {
    map.set(
      asset.id,
      scope.licenses.filter((license) => license.assetId === asset.id),
    );
  });
  return map;
}

export function assetLicenseStatus(scope: Scope, asset: Asset) {
  return aggregateLicenseStatus(
    scope.licenses.filter((license) => license.assetId === asset.id),
  );
}

export function invoicesForDeal(scope: Scope, dealId: string) {
  return scope.invoices
    .filter((invoice) => invoice.dealId === dealId)
    .sort((a, b) => (a.issueDate < b.issueDate ? 1 : -1));
}

export function dealsAtRisk(scope: Scope) {
  const now = new Date();
  return scope.deals
    .filter((deal) => {
      const days = differenceInCalendarDays(parseISO(deal.dueDate), now);
      return deal.stage !== "paid" && deal.stage !== "lead" && days <= 7;
    })
    .sort((a, b) => (a.dueDate > b.dueDate ? 1 : -1));
}

export function pipelineValue(scope: Scope) {
  return scope.deals
    .filter((deal) => deal.stage !== "paid")
    .reduce((sum, deal) => sum + deal.valueMinor, 0);
}

export function currentMonthRange(now = new Date()) {
  return { start: startOfMonth(now), end: endOfDay(now) };
}

export function invoiceIsOverdue(invoice: Invoice, now = new Date()) {
  return (
    invoice.status === "sent" &&
    isBefore(parseISO(invoice.dueDate), startOfDay(now))
  );
}
