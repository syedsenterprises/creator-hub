import {
  differenceInCalendarDays,
  isAfter,
  isValid,
  parseISO,
  startOfDay,
  addDays,
} from "date-fns";
import type {
  ClaimStatus,
  CreatorType,
  DealStage,
  Invoice,
  InvoiceStatus,
  License,
  LicenseStatus,
  Platform,
  Severity,
} from "./types";

export const PRODUCT_NAME = "Creator Hub";

export const CREATOR_TYPES: {
  id: CreatorType;
  label: string;
  short: string;
  description: string;
  icon: string;
  channels: Platform[];
  kpis: string[];
}[] = [
  {
    id: "video",
    label: "Video / YouTube",
    short: "Video",
    description: "Long-form reviews, vlogs and Shorts across YouTube, TikTok and Instagram.",
    icon: "video",
    channels: ["youtube", "tiktok", "instagram"],
    kpis: ["Watch time", "RPM", "Sponsor slots"],
  },
  {
    id: "newsletter",
    label: "Writer / Newsletter",
    short: "Writer",
    description: "Newsletter issues, essays and a companion podcast or social feed.",
    icon: "pen",
    channels: ["beehiiv", "substack", "spotify"],
    kpis: ["Open rate", "Subscribers", "Sponsor slots"],
  },
  {
    id: "podcast",
    label: "Podcaster",
    short: "Podcast",
    description: "Interview shows and solo episodes distributed across audio and video.",
    icon: "mic",
    channels: ["spotify", "apple", "youtube"],
    kpis: ["Downloads", "Completion", "Ad reads"],
  },
  {
    id: "streaming",
    label: "Streamer",
    short: "Streamer",
    description: "Live shows, VODs, clips and a community built around a schedule.",
    icon: "radio",
    channels: ["twitch", "youtube", "tiktok"],
    kpis: ["CCV", "Watch hours", "Subs"],
  },
  {
    id: "gamedev",
    label: "Game Dev",
    short: "Game Dev",
    description: "Indie launches, devlogs, store pages and a community of playtesters.",
    icon: "gamepad",
    channels: ["steam", "itch", "youtube"],
    kpis: ["Wishlists", "Demo players", "Next Fest"],
  },
  {
    id: "social",
    label: "Designer / Social",
    short: "Designer",
    description: "Design drops, carousels and short-form video across social platforms.",
    icon: "palette",
    channels: ["instagram", "tiktok", "youtube"],
    kpis: ["Reach", "Saves", "License revenue"],
  },
];

export const PLATFORMS: Record<
  Platform,
  { label: string; short: string; color: string; followerLabel: string }
> = {
  youtube: { label: "YouTube", short: "YT", color: "#4F46E5", followerLabel: "subscribers" },
  twitch: { label: "Twitch", short: "TW", color: "#7C3AED", followerLabel: "followers" },
  instagram: { label: "Instagram", short: "IG", color: "#D97706", followerLabel: "followers" },
  tiktok: { label: "TikTok", short: "TT", color: "#0284C7", followerLabel: "followers" },
  substack: { label: "Substack", short: "SS", color: "#EA580C", followerLabel: "subscribers" },
  beehiiv: { label: "beehiiv", short: "BH", color: "#059669", followerLabel: "subscribers" },
  spotify: { label: "Spotify", short: "SP", color: "#16A34A", followerLabel: "listeners" },
  apple: { label: "Apple Podcasts", short: "AP", color: "#6D28D9", followerLabel: "listeners" },
  steam: { label: "Steam", short: "ST", color: "#0F172A", followerLabel: "wishlists" },
  itch: { label: "itch.io", short: "IT", color: "#BE123C", followerLabel: "followers" },
  other: { label: "Other", short: "OT", color: "#64748B", followerLabel: "followers" },
};

export const CHANNEL_CATALOG: {
  platform: Platform;
  displayName: string;
  handle: string;
  followerCount: number;
  suggestedFor: CreatorType[];
}[] = [
  { platform: "youtube", displayName: "YouTube channel", handle: "@yourchannel", followerCount: 24800, suggestedFor: ["video", "podcast", "streaming", "gamedev", "social"] },
  { platform: "tiktok", displayName: "TikTok", handle: "@yourhandle", followerCount: 18200, suggestedFor: ["video", "streaming", "social"] },
  { platform: "instagram", displayName: "Instagram", handle: "@yourhandle", followerCount: 12600, suggestedFor: ["video", "social", "gamedev"] },
  { platform: "beehiiv", displayName: "beehiiv newsletter", handle: "yourletter.beehiiv.com", followerCount: 8400, suggestedFor: ["newsletter", "podcast"] },
  { platform: "substack", displayName: "Substack", handle: "yourletter.substack.com", followerCount: 6100, suggestedFor: ["newsletter"] },
  { platform: "spotify", displayName: "Spotify podcast", handle: "Your Show", followerCount: 4300, suggestedFor: ["podcast", "newsletter"] },
  { platform: "apple", displayName: "Apple Podcasts", handle: "Your Show", followerCount: 2100, suggestedFor: ["podcast"] },
  { platform: "twitch", displayName: "Twitch channel", handle: "yourchannel", followerCount: 15400, suggestedFor: ["streaming", "gamedev"] },
  { platform: "steam", displayName: "Steam page", handle: "Your Game", followerCount: 5200, suggestedFor: ["gamedev"] },
  { platform: "itch", displayName: "itch.io", handle: "yourstudio.itch.io", followerCount: 1800, suggestedFor: ["gamedev"] },
];

export const DEAL_STAGES: {
  id: DealStage;
  label: string;
  short: string;
  probability: number;
  tone: "slate" | "sky" | "indigo" | "violet" | "amber" | "emerald";
}[] = [
  { id: "lead", label: "Lead", short: "Lead", probability: 10, tone: "slate" },
  { id: "pitched", label: "Pitched", short: "Pitched", probability: 25, tone: "sky" },
  { id: "negotiating", label: "Negotiating", short: "Negotiating", probability: 45, tone: "indigo" },
  { id: "contracted", label: "Contracted", short: "Contracted", probability: 70, tone: "violet" },
  { id: "in_production", label: "In production", short: "In production", probability: 85, tone: "amber" },
  { id: "delivered", label: "Delivered", short: "Delivered", probability: 92, tone: "amber" },
  { id: "invoiced", label: "Invoiced", short: "Invoiced", probability: 96, tone: "sky" },
  { id: "paid", label: "Paid", short: "Paid", probability: 100, tone: "emerald" },
];

export const STAGE_INDEX = Object.fromEntries(DEAL_STAGES.map((s, i) => [s.id, i])) as Record<
  DealStage,
  number
>;

export const ASSET_TYPE_LABELS: Record<string, string> = {
  video: "Video",
  audio: "Audio",
  image: "Image",
  clip: "Clip",
  thumbnail: "Thumbnail",
  doc: "Doc",
};

export const LICENSE_KIND_LABELS: Record<string, string> = {
  music: "Music",
  sfx: "SFX",
  footage: "Footage",
  font: "Font",
  image: "Image",
  software: "Software",
  other: "Other",
};

export const CLAIM_TYPE_LABELS: Record<string, string> = {
  content_id: "Content ID",
  copyright_strike: "Copyright strike",
  dmca: "DMCA",
  takedown: "Takedown",
};

export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  open: "Open",
  disputed: "Disputed",
  resolved: "Resolved",
  expired: "Expired",
};

export const REVENUE_SOURCE_LABELS: Record<string, string> = {
  ads: "Ads",
  sponsorship: "Sponsorship",
  membership: "Membership",
  merch: "Merch",
  affiliate: "Affiliate",
  store: "Store",
  other: "Other",
};

export const REVENUE_SOURCE_COLORS: Record<string, string> = {
  ads: "#4F46E5",
  sponsorship: "#0284C7",
  membership: "#059669",
  merch: "#D97706",
  affiliate: "#7C3AED",
  store: "#BE123C",
  other: "#64748B",
};

export function computeLicenseStatus(endDate: string | null, now = new Date()): LicenseStatus {
  if (!endDate) return "active";
  const end = parseISO(endDate);
  if (!isValid(end)) return "active";
  if (end < startOfDay(now)) return "expired";
  if (end <= addDays(startOfDay(now), 30)) return "expiring";
  return "active";
}

export function licenseStatusFor(license: License, now = new Date()): LicenseStatus {
  if (license.status === "missing") return "missing";
  return computeLicenseStatus(license.endDate, now);
}

export function aggregateLicenseStatus(licenses: License[], now = new Date()): LicenseStatus {
  if (!licenses.length) return "missing";
  const statuses = licenses.map((license) => licenseStatusFor(license, now));
  if (statuses.includes("missing")) return "missing";
  if (statuses.includes("expired")) return "expired";
  if (statuses.includes("expiring")) return "expiring";
  return "active";
}

export function effectiveInvoiceStatus(invoice: Invoice, now = new Date()): InvoiceStatus {
  if (invoice.status === "paid" || invoice.status === "draft") return invoice.status;
  if (invoice.dueDate && parseISO(invoice.dueDate) < startOfDay(now)) return "overdue";
  return invoice.status;
}

export function licenseDaysLeft(license: License) {
  if (!license.endDate) return null;
  return differenceInCalendarDays(parseISO(license.endDate), new Date());
}

export function coversPlatform(
  license: License,
  platform: Platform,
  at: Date,
): boolean {
  const platformOk =
    license.scopePlatforms.length === 0 || license.scopePlatforms.includes(platform);
  if (!platformOk) return false;
  const start = parseISO(license.startDate);
  if (isValid(start) && isAfter(startOfDay(start), startOfDay(at))) return false;
  if (license.endDate) {
    const end = parseISO(license.endDate);
    if (isValid(end) && end < startOfDay(at)) return false;
  }
  return true;
}

export const SEVERITY_ORDER: Record<Severity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: "Critical",
  warning: "Warning",
  info: "Info",
};

export function relativeTone(days: number): Severity {
  if (days < 0) return "critical";
  if (days <= 3) return "critical";
  if (days <= 14) return "warning";
  return "info";
}
