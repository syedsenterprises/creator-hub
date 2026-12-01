import {
  differenceInCalendarDays,
  isSameMonth,
  isBefore,
  parseISO,
  startOfDay,
} from "date-fns";
import {
  aggregateLicenseStatus,
  CLAIM_TYPE_LABELS,
  effectiveInvoiceStatus,
  licenseDaysLeft,
  PLATFORMS,
  SEVERITY_ORDER,
} from "./domain";
import { deadlineLabel, money } from "./format";
import type { Scope } from "./metrics";
import type { NextAction, Severity } from "./types";

function claimSeverity(days: number): Severity {
  if (days < 0) return "critical";
  if (days <= 7) return "critical";
  if (days <= 14) return "warning";
  return "info";
}

export function nextActions(scope: Scope, now = new Date()): NextAction[] {
  const actions: NextAction[] = [];

  scope.claims
    .filter((claim) => claim.status === "open" || claim.status === "disputed")
    .forEach((claim) => {
      const asset = scope.assets.find((item) => item.id === claim.assetId);
      const days = differenceInCalendarDays(parseISO(claim.responseDeadline), now);
      const severity = claimSeverity(days);
      actions.push({
        id: `claim-${claim.id}`,
        type: "claim",
        title:
          severity === "critical"
            ? `Respond to ${claim.claimant} claim`
            : `Review ${claim.claimant} claim`,
        detail: `${PLATFORMS[claim.platform].label} · ${asset?.title ?? "Asset"} · ${
          CLAIM_TYPE_LABELS[claim.claimType]
        } · ${deadlineLabel(claim.responseDeadline, now)}`,
        severity,
        dueAt: claim.responseDeadline,
        href: `/claims/${claim.id}`,
      });
    });

  scope.invoices.forEach((invoice) => {
    const status = effectiveInvoiceStatus(invoice, now);
    const deal = scope.deals.find((item) => item.id === invoice.dealId);
    if (!deal) return;
    const days = differenceInCalendarDays(parseISO(invoice.dueDate), now);
    if (status === "overdue") {
      actions.push({
        id: `invoice-${invoice.id}`,
        type: "invoice",
        title: `Invoice ${invoice.number} is ${Math.abs(days)} days overdue`,
        detail: `${deal.brandName} · ${money(invoice.amountMinor + invoice.taxMinor)} · send a reminder or mark paid`,
        severity: "critical",
        dueAt: invoice.dueDate,
        href: `/deals/${deal.id}?tab=invoice`,
      });
    } else if (status === "sent" && days <= 5) {
      actions.push({
        id: `invoice-${invoice.id}`,
        type: "invoice",
        title: `Invoice ${invoice.number} ${days <= 0 ? "due today" : `due in ${days} days`}`,
        detail: `${deal.brandName} · ${money(invoice.amountMinor + invoice.taxMinor)}`,
        severity: "info",
        dueAt: invoice.dueDate,
        href: `/deals/${deal.id}?tab=invoice`,
      });
    }
  });

  scope.licenses.forEach((license) => {
    if (license.status === "missing") return;
    const asset = scope.assets.find((item) => item.id === license.assetId);
    if (!asset || asset.status === "archived") return;
    const days = licenseDaysLeft(license);
    if (days === null) return;
    if (days < 0) {
      actions.push({
        id: `license-${license.id}`,
        type: "license",
        title: `${license.licensor} license expired`,
        detail: `${asset.title} · expired ${Math.abs(days)} days ago · renew or stop using`,
        severity: "critical",
        dueAt: license.endDate ?? now.toISOString(),
        href: `/vault/${asset.id}?tab=licenses`,
      });
    } else if (days <= 30) {
      actions.push({
        id: `license-${license.id}`,
        type: "license",
        title: `${license.licensor} license expires in ${days} days`,
        detail: `${asset.title} · ${license.kind.toUpperCase()} · renew before publishing`,
        severity: days <= 7 ? "critical" : "warning",
        dueAt: license.endDate ?? now.toISOString(),
        href: `/vault/${asset.id}?tab=licenses`,
      });
    }
  });

  scope.assets.forEach((asset) => {
    if (asset.status === "archived") return;
    const licenses = scope.licenses.filter((license) => license.assetId === asset.id);
    if (aggregateLicenseStatus(licenses, now) !== "missing") return;
    const usage = scope.usages.find((item) => item.assetId === asset.id);
    if (!usage) return;
    const channel = scope.channels.find((item) => item.id === usage.channelId);
    actions.push({
      id: `missing-${asset.id}`,
      type: "license",
      title: `License missing: ${asset.title}`,
      detail: `Used on ${channel?.displayName ?? "a channel"} · add proof before the next upload`,
      severity: "warning",
      dueAt: now.toISOString(),
      href: `/vault/${asset.id}?tab=licenses&add=1`,
    });
  });

  scope.deliverables.forEach((deliverable) => {
    if (deliverable.status === "delivered") return;
    const deal = scope.deals.find((item) => item.id === deliverable.dealId);
    if (!deal || deal.stage === "paid") return;
    const days = differenceInCalendarDays(parseISO(deliverable.dueDate), now);
    if (days > 3) return;
    actions.push({
      id: `deliverable-${deliverable.id}`,
      type: "deliverable",
      title: deliverable.title,
      detail: `${deal.brandName} · ${days < 0 ? `${Math.abs(days)} days overdue` : deadlineLabel(deliverable.dueDate, now)}`,
      severity: days <= 1 ? "critical" : "warning",
      dueAt: deliverable.dueDate,
      href: `/deals/${deal.id}?tab=deliverables`,
    });
  });

  scope.tasks
    .filter((task) => task.status === "open")
    .forEach((task) => {
      const days = differenceInCalendarDays(parseISO(task.dueAt), now);
      let href = "/calendar";
      if (task.linkedEntityType === "deal" && task.linkedEntityId) {
        href = `/deals/${task.linkedEntityId}`;
      } else if (task.linkedEntityType === "asset" && task.linkedEntityId) {
        href = `/vault/${task.linkedEntityId}?tab=licenses`;
      }
      actions.push({
        id: `task-${task.id}`,
        type: "task",
        title: task.title,
        detail: `${task.type.replace(/_/g, " ")} · ${days < 0 ? `${Math.abs(days)} days overdue` : deadlineLabel(task.dueAt, now)}`,
        severity: task.severity,
        dueAt: task.dueAt,
        href,
      });
    });

  const deduped = new Map<string, NextAction>();
  actions.forEach((action) => {
    const key = `${action.type}:${action.title}:${action.href}`;
    if (!deduped.has(key)) deduped.set(key, action);
  });

  return Array.from(deduped.values()).sort((a, b) => {
    const severity = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (severity !== 0) return severity;
    return a.dueAt < b.dueAt ? -1 : 1;
  });
}

export interface DigestWin {
  title: string;
  detail: string;
  tone: "success" | "info" | "accent";
}

export interface Digest {
  wins: DigestWin[];
  risks: NextAction[];
  action: NextAction | null;
}

export function weeklyDigest(scope: Scope, actions: NextAction[], now = new Date()): Digest {
  const wins: DigestWin[] = [];

  const paidThisMonth = scope.invoices
    .filter((invoice) => invoice.paidAt && isSameMonth(parseISO(invoice.paidAt), now))
    .sort((a, b) => b.amountMinor - a.amountMinor);
  if (paidThisMonth[0]) {
    const deal = scope.deals.find((item) => item.id === paidThisMonth[0].dealId);
    wins.push({
      title: `${deal?.brandName ?? "Sponsor"} paid ${money(paidThisMonth[0].amountMinor)}`,
      detail: `Invoice ${paidThisMonth[0].number} landed in your ledger.`,
      tone: "success",
    });
  }

  const totalAudience = scope.channels.reduce((sum, channel) => sum + channel.followerCount, 0);
  const weighted =
    scope.channels.reduce((sum, channel) => sum + channel.revision30d * channel.followerCount, 0) /
    Math.max(totalAudience, 1);
  wins.push({
    title: `Audience up ${weighted.toFixed(1)}% this month`,
    detail: `${scope.channels.length} channels synced · ${
      scope.channels.reduce((sum, channel) => sum + channel.revision30d, 0) / Math.max(scope.channels.length, 1) > 3
        ? "growth is above your 90-day baseline"
        : "holding steady against your baseline"
    }.`,
    tone: "info",
  });

  const activeRights = scope.assets.filter(
    (asset) => aggregateLicenseStatus(
      scope.licenses.filter((license) => license.assetId === asset.id),
      now,
    ) === "active",
  ).length;
  const approvedOutputs = scope.outputs.filter((output) => output.status === "approved").length;
  wins.push({
    title:
      approvedOutputs > 0
        ? `${approvedOutputs} clips approved for reuse`
        : `${activeRights} assets have rights on file`,
    detail:
      approvedOutputs > 0
        ? "Filed in Vault with parent assets and inherited licenses."
        : `${activeRights} of ${scope.assets.length} assets are fully covered.`,
    tone: "accent",
  });

  const risks = actions.filter((action) => action.severity !== "info").slice(0, 2);
  const action =
    actions.find((item) => item.severity === "critical") ??
    actions.find((item) => item.type === "invoice") ??
    actions[0] ??
    null;

  return { wins, risks, action };
}

export function beforeToday(iso: string, now = new Date()) {
  return isBefore(parseISO(iso), startOfDay(now));
}
