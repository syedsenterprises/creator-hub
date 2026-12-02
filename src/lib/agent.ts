/**
 * Free, on-device agent helpers.
 *
 * Every helper is deterministic: it reads the workspace data already in the
 * app and drafts text the creator can copy, edit, and send. No API keys, no
 * network calls, no paid services — the output is a starting draft, not a
 * sent message.
 */

import { formatDate, money } from "./format";
import { DEAL_STAGES, PLATFORMS } from "./domain";
import type { Scope } from "./metrics";
import type { Asset, Claim, Deal, Invoice, License, Workspace } from "./types";

export interface ContentIdea {
  title: string;
  notes: string;
  format: string;
  reason: string;
}

function stageLabel(stage: Deal["stage"]): string {
  return DEAL_STAGES.find((item) => item.id === stage)?.label ?? stage;
}

export function draftDealReply(deal: Deal, workspace: Workspace): string {
  const stage = stageLabel(deal.stage);
  const value = money(deal.valueMinor, deal.currency || workspace.currency);
  const lines = [
    `Hi ${deal.contactName},`,
    ``,
    `Thanks for reaching out about working together — I'd love to make this happen.`,
    ``,
  ];
  if (deal.stage === "lead" || deal.stage === "pitched") {
    lines.push(
      `To make sure we're a good fit, here's how I usually work:`,
      `- One dedicated piece for ${deal.brandName}, published on my main channel`,
      `- Usage: ${deal.usageRightsSummary || "organic social, 90 days"}`,
      `- Exclusivity: ${deal.exclusivity || "none — happy to discuss"}`,
      ``,
      `For a package like this my rate is ${value}. If that works on your side, send over a brief and I'll confirm dates and deliverables.`,
    );
  } else if (deal.stage === "negotiating") {
    lines.push(
      `We're currently at ${value} for this package (stage: ${stage}).`,
      ``,
      `I'm flexible on deliverables, but the rate reflects the production time and the usage rights in the brief. If there's room on your side, I can lock in ${deal.dueDate ? `delivery by ${formatDate(deal.dueDate)}` : "delivery this month"} once we agree.`,
    );
  } else {
    lines.push(
      `Quick update on our ${deal.brandName} deal (currently: ${stage}, ${value}):`,
      ``,
      deal.notes ? `Notes on file: ${deal.notes}` : `Everything is on track from my side.`,
      ``,
      `Let me know if anything has changed on your end and I'll adjust.`,
    );
  }
  lines.push(
    ``,
    `Best,`,
    `${workspace.name}`,
  );
  if (workspace.tagline) lines.push(`(${workspace.tagline})`);
  return lines.join("\n");
}

export function summarizeClaim(claim: Claim, asset?: Asset, licenses: License[] = []): string {
  const platform = PLATFORMS[claim.platform]?.label ?? claim.platform;
  const covering = licenses.filter((license) => license.assetId === claim.assetId);
  const owned = covering.some((license) => license.licenseType === "owned");
  const active = covering.filter((license) => license.status === "active");
  const lines = [
    `Claim summary — ${claim.claimant} (${platform})`,
    ``,
    `Type: ${claim.claimType.replace(/_/g, " ")}`,
    `Status: ${claim.status}`,
    `Asset: ${asset?.title ?? "Unknown asset"}`,
    `Claim ID: ${claim.externalId}`,
    `Response deadline: ${formatDate(claim.responseDeadline)}`,
  ];
  if (claim.amountWithheldMinor > 0) {
    lines.push(`Amount withheld: ${money(claim.amountWithheldMinor)}`);
  }
  lines.push(
    ``,
    `What happened: ${claim.description}`,
    ``,
  );
  if (owned) {
    lines.push(`Your position is strong: this asset is owned outright, and ${active.length} license(s) are active on file. Attach the ownership proof and the license records in your dispute.`);
  } else if (active.length > 0) {
    lines.push(`You have ${active.length} active license(s) covering this asset. Cite the licensor and the license scope in your dispute, and attach the proof file from Vault.`);
  } else {
    lines.push(`No active license is on file for this asset. Before disputing, add the license proof in Vault — a dispute without proof is likely to be rejected.`);
  }
  lines.push(
    ``,
    `Suggested next step: ${claim.status === "open" ? "open the claim, generate the evidence packet, and submit the dispute before the deadline." : "review the claim notes and keep the evidence packet on file."}`,
  );
  return lines.join("\n");
}

export function draftInvoiceReminder(invoice: Invoice, deal: Deal, workspace: Workspace): string {
  const total = money(invoice.amountMinor + invoice.taxMinor, invoice.currency || workspace.currency);
  const overdue = new Date(invoice.dueDate).getTime() < Date.now();
  return [
    `Hi ${deal.contactName},`,
    ``,
    overdue
      ? `A gentle nudge — invoice ${invoice.number} for ${total} (${deal.brandName}) was due on ${formatDate(invoice.dueDate)} and is still showing as unpaid.`
      : `A quick heads-up — invoice ${invoice.number} for ${total} (${deal.brandName}) is due on ${formatDate(invoice.dueDate)}.`,
    ``,
    `Payment method on file: ${invoice.paymentMethod}. If it's already on its way, please ignore this — and if anything is wrong with the invoice, tell me and I'll fix it the same day.`,
    ``,
    `Thanks so much,`,
    `${workspace.name}`,
  ].join("\n");
}

export function suggestIdeas(scope: Scope): ContentIdea[] {
  const published = scope.assets
    .filter((asset) => asset.status !== "archived" && asset.publishedAt && (asset.views30d ?? 0) > 0)
    .sort((a, b) => (b.views30d ?? 0) - (a.views30d ?? 0))
    .slice(0, 3);
  const ideas: ContentIdea[] = [];

  published.forEach((asset) => {
    const channel = scope.channels.find((item) => item.id === asset.channelId);
    const where = channel ? ` on ${channel.displayName}` : "";
    ideas.push({
      title: `Follow-up: ${asset.title}`,
      notes: `Your best-performing piece${where}. A sequel or part two keeps the same audience warm.`,
      format: asset.type === "audio" ? "Podcast episode" : asset.type === "doc" ? "Newsletter issue" : "Video",
      reason: `${(asset.views30d ?? 0).toLocaleString()} views in the last 30 days`,
    });
    ideas.push({
      title: `Behind the scenes: ${asset.title}`,
      notes: `Show how "${asset.title}" was made — the process, the mistakes, the tools. Low production cost, high trust.`,
      format: "Short",
      reason: `Reuses a proven topic without repeating the same piece`,
    });
  });

  const topChannel = [...scope.channels].sort((a, b) => b.followerCount - a.followerCount)[0];
  if (topChannel) {
    ideas.push({
      title: `Ask ${topChannel.displayName} what to make next`,
      notes: `Post a poll or community question on your biggest channel and let the audience pick the next topic.`,
      format: "Community post",
      reason: `${topChannel.displayName} is your largest audience (${topChannel.followerCount.toLocaleString()} followers)`,
    });
  }

  const seen = new Set<string>();
  return ideas.filter((idea) => {
    if (seen.has(idea.title)) return false;
    seen.add(idea.title);
    return true;
  }).slice(0, 5);
}
