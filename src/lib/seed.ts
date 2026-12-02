import { addDays, format, startOfDay, subDays } from "date-fns";
import {
  computeLicenseStatus,
  DEAL_STAGES,
  PLATFORMS,
} from "./domain";
import type {
  AppState,
  Asset,
  CalendarItem,
  Channel,
  Claim,
  Contract,
  Deal,
  Deliverable,
  Invoice,
  License,
  LinkCard,
  MetricDaily,
  RepurposeJob,
  RepurposeOutput,
  RepurposeSettings,
  RevenueEntry,
  RevenueSource,
  Usage,
  Workspace,
} from "./types";

export const STATE_VERSION = 2;

function pad(n: number) {
  return String(n).padStart(3, "0");
}

function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function at(base: Date, days: number, hour = 10, minute = 0) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function monthFirst(base: Date, monthOffset = 0, hour = 9) {
  const d = new Date(base.getFullYear(), base.getMonth() + monthOffset, 1, hour, 0, 0, 0);
  return d.toISOString();
}

function monthDay(base: Date, monthOffset: number, day: number, hour = 10) {
  const d = new Date(base.getFullYear(), base.getMonth() + monthOffset, day, hour, 0, 0, 0);
  return d.toISOString();
}

function dateOnly(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).toISOString();
}

interface ChannelSeed {
  channel: Channel;
  baseViews: number;
  watchRatio: number;
  growth: number;
  engagement: number;
}

interface Builder {
  now: Date;
  state: AppState;
}

function push<T>(target: T[], value: T) {
  target.push(value);
}

function makeAsset(
  wsId: string,
  id: string,
  seq: number,
  p: Partial<Asset> & Pick<Asset, "title" | "type">,
): Asset {
  const { thumbnailUrl, tags, createdAt, status, ...rest } = p;
  return {
    id,
    workspaceId: wsId,
    status: status ?? "ready",
    thumbnailUrl: thumbnailUrl ?? `/placeholders/gradient-${(seq % 8) + 1}.svg`,
    tags: tags ?? [],
    createdAt: createdAt ?? new Date().toISOString(),
    ...rest,
  };
}

function makeLicense(
  b: Builder,
  id: string,
  assetId: string,
  p: Partial<License> & Pick<License, "kind" | "licensor" | "licenseType">,
): License {
  const endDate = p.endDate ?? null;
  const status =
    p.status === "missing" ? "missing" : computeLicenseStatus(endDate, b.now);
  return {
    id,
    assetId,
    kind: p.kind,
    licensor: p.licensor,
    licenseType: p.licenseType,
    scopePlatforms: p.scopePlatforms ?? ["youtube", "tiktok", "instagram", "twitch"],
    scopeTerritory: p.scopeTerritory ?? ["Worldwide"],
    monetizationAllowed: p.monetizationAllowed ?? true,
    startDate: p.startDate ?? dateOnly("2024-01-01"),
    endDate,
    proofFileUrl: p.proofFileUrl ?? `/placeholders/gradient-${(Number(id.slice(-1)) % 8) + 1}.svg`,
    status,
    note: p.note,
    sourceLicenseId: p.sourceLicenseId,
  };
}

function makeDeal(
  ws: Workspace,
  id: string,
  p: Partial<Deal> & Pick<Deal, "brandName" | "stage" | "valueMinor">,
): Deal {
  return {
    id,
    workspaceId: ws.id,
    brandName: p.brandName,
    contactName: p.contactName ?? "Partnerships team",
    contactEmail: p.contactEmail ?? "partners@example.com",
    stage: p.stage,
    valueMinor: p.valueMinor,
    currency: "USD",
    probability: p.probability ?? DEAL_STAGES.find((s) => s.id === p.stage)?.probability ?? 20,
    source: p.source ?? "Inbound",
    exclusivity: p.exclusivity ?? "Category exclusive — 30 days",
    usageRightsSummary: p.usageRightsSummary ?? "Organic social + one paid boost, 12 months, worldwide.",
    startDate: p.startDate ?? new Date().toISOString(),
    dueDate: p.dueDate ?? new Date().toISOString(),
    notes: p.notes ?? "",
    ownerId: p.ownerId ?? ws.ownerId,
    logoColor: p.logoColor ?? "#4F46E5",
    createdAt: p.createdAt ?? new Date().toISOString(),
  };
}

function makeInvoice(id: string, dealId: string, p: Partial<Invoice> & Pick<Invoice, "number" | "amountMinor" | "status">): Invoice {
  return {
    id,
    dealId,
    number: p.number,
    amountMinor: p.amountMinor,
    taxMinor: p.taxMinor ?? 0,
    currency: "USD",
    issueDate: p.issueDate ?? new Date().toISOString(),
    dueDate: p.dueDate ?? addDays(new Date(), 14).toISOString(),
    paidAt: p.paidAt ?? null,
    status: p.status,
    paymentMethod: p.paymentMethod ?? "ACH transfer",
  };
}

function makeRevenue(
  wsId: string,
  id: string,
  p: Partial<RevenueEntry> & Pick<RevenueEntry, "source" | "grossMinor" | "occurredAt" | "label">,
): RevenueEntry {
  const platformFee = p.platformFeeMinor ?? 0;
  const processingFee = p.processingFeeMinor ?? 0;
  return {
    id,
    workspaceId: wsId,
    channelId: p.channelId,
    dealId: p.dealId,
    invoiceId: p.invoiceId,
    source: p.source,
    grossMinor: p.grossMinor,
    platformFeeMinor: platformFee,
    processingFeeMinor: processingFee,
    netMinor: p.netMinor ?? p.grossMinor - platformFee - processingFee,
    currency: "USD",
    fxRateToUsd: 1,
    occurredAt: p.occurredAt,
    label: p.label,
    payoutStatus: p.payoutStatus ?? "pending",
    payoutDate: p.payoutDate ?? null,
  };
}

function makeChannel(
  wsId: string,
  id: string,
  platform: Channel["platform"],
  displayName: string,
  handle: string,
  followerCount: number,
  revision30d: number,
  b: Builder,
  followerLabel?: string,
): Channel {
  return {
    id,
    workspaceId: wsId,
    platform,
    handle,
    displayName: `${displayName} · ${PLATFORMS[platform].label}`,
    avatarUrl: `/placeholders/gradient-${(id.length % 8) + 1}.svg`,
    followerCount,
    followerLabel: followerLabel ?? PLATFORMS[platform].followerLabel,
    color: PLATFORMS[platform].color,
    status: "mock_connected",
    lastSyncedAt: at(b.now, 0, 7, 45),
    revision30d,
  };
}

function buildMetrics(seeds: ChannelSeed[], b: Builder): MetricDaily[] {
  const out: MetricDaily[] = [];
  const weekday = [0.82, 1.0, 1.06, 1.03, 0.99, 0.87, 0.76];
  seeds.forEach((seed, index) => {
    const rng = makeRng(9100 + index * 137);
    for (let i = 89; i >= 0; i--) {
      const day = startOfDay(subDays(b.now, i));
      const dow = day.getDay();
      const trend = 1 + (89 - i) * 0.0016;
      const views = Math.max(
        40,
        Math.round(seed.baseViews * weekday[dow] * trend * (0.88 + rng() * 0.26)),
      );
      const watchMinutes = Math.round(views * seed.watchRatio * (0.9 + rng() * 0.2));
      const followerPct = 1 - seed.growth * (i / 30);
      const followers =
        i === 0
          ? seed.channel.followerCount
          : Math.round(seed.channel.followerCount * Math.max(0.62, followerPct));
      const publishedCount = dow === 2 || dow === 5 ? 1 : 0;
      out.push({
        id: `${seed.channel.id}-${format(day, "yyyyMMdd")}`,
        channelId: seed.channel.id,
        date: day.toISOString(),
        views,
        watchMinutes,
        followers,
        engagementRate: Number((seed.engagement * (0.92 + rng() * 0.16)).toFixed(2)),
        publishedCount,
      });
    }
  });
  return out;
}

function baseWorkspace(
  id: string,
  ownerId: string,
  name: string,
  creatorType: Workspace["creatorType"],
  timezone: string,
  tagline: string,
  presetLabel: string,
  logoText: string,
  accentColor: string,
): Workspace {
  return {
    id,
    ownerId,
    name,
    creatorType,
    currency: "USD",
    timezone,
    createdAt: new Date().toISOString(),
    tagline,
    demoLoaded: true,
    brandKit: { accentColor, font: "Inter", logoText },
    presetLabel,
    sponsorHandle: "syedsenterprises",
  };
}

function autoLicenses(b: Builder, wsId: string, prefix: string) {
  const missingAssets = new Set<string>();
  const covered = new Set<string>();
  b.state.licenses.forEach((license) => {
    if (license.status === "missing") missingAssets.add(license.assetId);
    else covered.add(license.assetId);
  });
  let counter = 1;
  b.state.assets
    .filter((asset) => asset.workspaceId === wsId)
    .forEach((asset) => {
      if (covered.has(asset.id) || missingAssets.has(asset.id)) return;
      const kind =
        asset.type === "video" || asset.type === "clip"
          ? "music"
          : asset.type === "audio"
            ? "music"
            : asset.type === "image" || asset.type === "thumbnail"
              ? "image"
              : "owned";
      push(
        b.state.licenses,
        makeLicense(b, `${prefix}-auto-${pad(counter++)}`, asset.id, {
          kind: kind as License["kind"],
          licensor: "Original work",
          licenseType: "owned",
          note: "Owned outright. Auto-filed during demo setup.",
        }),
      );
    });
}

function addUsage(
  b: Builder,
  id: string,
  assetId: string,
  channelId: string,
  startDate: string,
  usageType: Usage["usageType"] = "published",
) {
  push(b.state.usages, {
    id,
    assetId,
    channelId,
    usageType,
    territory: "Worldwide",
    startDate,
    endDate: null,
    status: "active",
  });
}

function makeLinkCard(
  wsId: string,
  id: string,
  title: string,
  url: string,
  description: string,
  platform: LinkCard["platform"],
  sortOrder: number,
  clickCount: number,
): LinkCard {
  return {
    id,
    workspaceId: wsId,
    title,
    url,
    description,
    platform,
    sortOrder,
    visible: true,
    clickCount,
    createdAt: new Date().toISOString(),
  };
}

interface SeedLinkInput {
  title: string;
  url: string;
  description: string;
  platform: LinkCard["platform"];
  clickCount?: number;
}

function seedLinks(b: Builder, wsId: string, prefix: string, cards: SeedLinkInput[]) {
  cards.forEach((card, index) => {
    push(
      b.state.links,
      makeLinkCard(
        wsId,
        `${prefix}-link-${index + 1}`,
        card.title,
        card.url,
        card.description,
        card.platform,
        index,
        card.clickCount ?? 0,
      ),
    );
  });
}

function activity(
  b: Builder,
  wsId: string,
  message: string,
  when: string,
  type: string,
  dealId?: string,
  claimId?: string,
) {
  push(b.state.activities, {
    id: `act-${b.state.activities.length + 1}`,
    workspaceId: wsId,
    dealId,
    claimId,
    type,
    message,
    at: when,
  });
}

function makeCalendar(
  wsId: string,
  id: string,
  p: Partial<CalendarItem> & Pick<CalendarItem, "title" | "format" | "scheduledAt">,
): CalendarItem {
  return {
    id,
    workspaceId: wsId,
    channelId: p.channelId,
    ideaId: p.ideaId,
    assetId: p.assetId,
    repurposeJobId: p.repurposeJobId,
    platform: p.platform,
    title: p.title,
    format: p.format,
    scheduledAt: p.scheduledAt,
    status: p.status ?? "scheduled",
  };
}

function makeOutput(
  jobId: string,
  index: number,
  p: Partial<RepurposeOutput> & Pick<RepurposeOutput, "title" | "startSec" | "endSec" | "score" | "hook" | "captionText">,
): RepurposeOutput {
  return {
    id: `${jobId}-out-${index + 1}`,
    jobId,
    assetId: p.assetId ?? null,
    title: p.title,
    startSec: p.startSec,
    endSec: p.endSec,
    score: p.score,
    hook: p.hook,
    captionText: p.captionText,
    platformCopy: p.platformCopy ?? {},
    status: p.status ?? "pending",
    thumbnailUrl: p.thumbnailUrl ?? `/placeholders/gradient-${((index + 2) % 8) + 1}.svg`,
    scheduled: p.scheduled,
  };
}

function defaultSettings(accent = "#4F46E5", font = "Inter"): RepurposeSettings {
  return {
    outputCount: 5,
    clipLength: "30-60",
    aspects: ["9:16"],
    captionStyle: "Bold",
    platforms: ["youtube_shorts", "tiktok", "reels"],
    brandColor: accent,
    brandFont: font,
  };
}

// ---------------------------------------------------------------------------
// Maya Chen — video / YouTube
// ---------------------------------------------------------------------------

function buildMaya(b: Builder) {
  const ws = baseWorkspace(
    "ws-maya",
    "user-maya",
    "Maya Chen",
    "video",
    "America/Los_Angeles",
    "Tech reviews with a point of view",
    "Video · YouTube",
    "MC",
    "#4F46E5",
  );
  push(b.state.workspaces, ws);
  push(b.state.users, {
    id: "user-maya",
    name: "Maya Chen",
    email: "maya@creatorhub.demo",
    avatarUrl: "/placeholders/gradient-1.svg",
    role: "Creator",
  });

  const yt = makeChannel(ws.id, "maya-yt", "youtube", "Maya Chen", "@mayachen", 482000, 3.4, b);
  const tt = makeChannel(ws.id, "maya-tt", "tiktok", "Maya Chen", "@mayachen", 96400, 6.2, b);
  const ig = makeChannel(ws.id, "maya-ig", "instagram", "Maya Chen", "@mayachen", 38200, 1.8, b);
  [yt, tt, ig].forEach((channel) => push(b.state.channels, channel));

  b.state.metrics.push(
    ...buildMetrics(
      [
        { channel: yt, baseViews: 63400, watchRatio: 9.0, growth: 0.034, engagement: 6.2 },
        { channel: tt, baseViews: 12700, watchRatio: 0.35, growth: 0.062, engagement: 8.4 },
        { channel: ig, baseViews: 4000, watchRatio: 0.5, growth: 0.018, engagement: 4.1 },
      ],
      b,
    ),
  );

  const videos = [
    { title: "Best Budget Laptops 2026", channel: yt.id, days: -12, duration: 1104, views: 684000, engagement: 6.8, tags: ["laptops", "buying guide"] },
    { title: "iPhone 18 Pro — 30 Days Later", channel: yt.id, days: -21, duration: 842, views: 512000, engagement: 5.9, tags: ["iphone", "review"] },
    { title: "The $200 Mechanical Keyboard That Beats $500", channel: yt.id, days: -7, duration: 706, views: 398000, engagement: 7.4, tags: ["keyboards", "review"] },
    { title: "I Built a Silent PC (It Was a Mistake)", channel: yt.id, days: -34, duration: 1150, views: 441000, engagement: 6.1, tags: ["pc build", "experiment"] },
    { title: "M4 MacBook Air vs Surface Laptop 8", channel: yt.id, days: -48, duration: 980, views: 615000, engagement: 5.4, tags: ["laptops", "comparison"] },
    { title: "Noise-Cancelling Earbuds Ranked", channel: yt.id, days: -16, duration: 758, views: 286000, engagement: 6.6, tags: ["audio", "ranking"] },
    { title: "My 2026 Desk Setup Tour", channel: yt.id, days: -5, duration: 552, views: 174000, engagement: 8.2, tags: ["desk setup", "gear"] },
    { title: "Why Your Monitor Looks Bad (Fix It)", channel: yt.id, days: -60, duration: 785, views: 322000, engagement: 7.1, tags: ["monitors", "how-to"] },
  ];
  videos.forEach((video, i) => {
    push(
      b.state.assets,
      makeAsset(ws.id, `m-a-${pad(i + 1)}`, i + 1, {
        title: video.title,
        type: "video",
        channelId: video.channel,
        publishedAt: at(b.now, video.days, 9),
        durationSec: video.duration,
        width: 3840,
        height: 2160,
        sizeBytes: 640 * 1024 * 1024 + i * 11 * 1024 * 1024,
        tags: video.tags,
        views30d: video.views,
        engagementRate: video.engagement,
        status: "ready",
        createdAt: at(b.now, video.days - 3, 14),
      }),
    );
    addUsage(b, `m-u-${pad(i + 1)}`, `m-a-${pad(i + 1)}`, video.channel, at(b.now, video.days, 9));
  });

  push(
    b.state.assets,
    makeAsset(ws.id, "m-a-009", 9, {
      title: "B-roll: Studio desk & gear",
      type: "video",
      channelId: yt.id,
      durationSec: 384,
      width: 3840,
      height: 2160,
      sizeBytes: 210 * 1024 * 1024,
      tags: ["b-roll", "studio"],
      createdAt: at(b.now, -26, 16),
    }),
  );

  const thumbSeeds = [
    { title: "Best Budget Laptops 2026 — thumbnail", parent: "m-a-001", days: -12 },
    { title: "iPhone 18 Pro — thumbnail A", parent: "m-a-002", days: -21 },
    { title: "Mechanical keyboard — thumbnail", parent: "m-a-003", days: -7 },
    { title: "Silent PC — thumbnail", parent: "m-a-004", days: -34 },
  ];
  thumbSeeds.forEach((thumb, i) => {
    push(
      b.state.assets,
      makeAsset(ws.id, `m-a-${pad(i + 10)}`, i + 10, {
        title: thumb.title,
        type: "thumbnail",
        channelId: yt.id,
        parentAssetId: thumb.parent,
        publishedAt: at(b.now, thumb.days, 9),
        width: 1280,
        height: 720,
        sizeBytes: 1.6 * 1024 * 1024,
        tags: ["thumbnail", "youtube"],
        createdAt: at(b.now, thumb.days - 1, 11),
      }),
    );
    addUsage(b, `m-u-${pad(i + 10)}`, `m-a-${pad(i + 10)}`, yt.id, at(b.now, thumb.days, 9));
  });

  push(b.state.licenses, makeLicense(b, "m-l-010", "m-a-010", {
    kind: "image", licensor: "Unsplash+", licenseType: "one_time", endDate: null,
    status: "active", note: "Commercial use, attribution not required.",
  }));
  push(b.state.licenses, makeLicense(b, "m-l-011", "m-a-011", {
    kind: "image", licensor: "Unsplash+", licenseType: "one_time", endDate: null,
    status: "active", note: "Commercial use, attribution not required.",
  }));
  push(b.state.licenses, makeLicense(b, "m-l-012", "m-a-012", {
    kind: "font", licensor: "Söhne Foundry", licenseType: "one_time", status: "missing",
    endDate: null, proofFileUrl: undefined,
    note: "Font used in the thumbnail has no recorded license.",
  }));
  push(b.state.licenses, makeLicense(b, "m-l-013", "m-a-013", {
    kind: "image", licensor: "Unknown stock source", licenseType: "one_time", status: "missing",
    endDate: null, proofFileUrl: undefined,
    note: "Image provenance missing. Add a license before the next upload.",
  }));

  const clips = [
    { title: "Budget laptop buying rules", parent: "m-a-001", days: -11, duration: 38, channel: tt.id, hook: "Stop buying laptops for specs." },
    { title: "The 3 laptops actually worth it", parent: "m-a-001", days: -10, duration: 47, channel: yt.id, hook: "Three laptops. Zero regrets." },
    { title: "iPhone 18 Pro: the honest take", parent: "m-a-002", days: -19, duration: 52, channel: tt.id, hook: "30 days later, I'm conflicted." },
    { title: "This keyboard is unfair", parent: "m-a-003", days: -6, duration: 29, channel: tt.id, hook: "It sounds like $500. It costs $200." },
    { title: "Don't build a silent PC", parent: "m-a-004", days: -32, duration: 44, channel: yt.id, hook: "The quietest mistake I've made." },
    { title: "MacBook vs Surface in 30 seconds", parent: "m-a-005", days: -46, duration: 35, channel: yt.id, hook: "One wins for most people." },
    { title: "Best earbuds under $150", parent: "m-a-006", days: -15, duration: 58, channel: tt.id, hook: "Ranked by someone who returned half of them." },
    { title: "Desk tour: 3 upgrades", parent: "m-a-007", days: -4, duration: 41, channel: ig.id, hook: "The three things I'd buy again." },
    { title: "Your monitor is the problem", parent: "m-a-008", days: -55, duration: 33, channel: yt.id, hook: "It's not your eyes. It's your settings." },
    { title: "Laptop battery myths", parent: "m-a-001", days: -9, duration: 27, channel: tt.id, hook: "Your battery habits are outdated." },
    { title: "M4 Air: who should buy", parent: "m-a-005", days: -44, duration: 49, channel: yt.id, hook: "Skip it if you do this one thing." },
    { title: "My camera setup (2026)", parent: "m-a-007", days: -3, duration: 36, channel: ig.id, hook: "The camera isn't the upgrade." },
  ];
  clips.forEach((clip, i) => {
    const index = i + 14;
    const id = `m-a-${pad(index)}`;
    push(b.state.assets, makeAsset(ws.id, id, index, {
      title: clip.title,
      type: "clip",
      channelId: clip.channel,
      parentAssetId: clip.parent,
      publishedAt: at(b.now, clip.days, 18),
      durationSec: clip.duration,
      width: 1080,
      height: 1920,
      sizeBytes: 18 * 1024 * 1024 + i * 1024 * 1024,
      tags: ["clip", "short"],
      views30d: Math.round(60000 + i * 8300),
      engagementRate: Number((7 + (i % 4) * 0.6).toFixed(1)),
      createdAt: at(b.now, clip.days - 1, 12),
    }));
    addUsage(b, `m-u-${pad(index)}`, id, clip.channel, at(b.now, clip.days, 18));
  });

  push(b.state.licenses, makeLicense(b, "m-l-001", "m-a-001", {
    kind: "music", licensor: "Epidemic Sound", licenseType: "subscription",
    endDate: dateOnly("2027-03-31"), status: "active",
    scopePlatforms: ["youtube", "tiktok", "instagram"],
    note: "Personal subscription. Covers monetized channel content.",
  }));
  push(b.state.licenses, makeLicense(b, "m-l-006", "m-a-006", {
    kind: "music", licensor: "Epidemic Sound", licenseType: "subscription",
    endDate: dateOnly("2027-03-31"), status: "active",
    scopePlatforms: ["youtube", "tiktok", "instagram"],
  }));
  push(b.state.licenses, makeLicense(b, "m-l-004", "m-a-004", {
    kind: "sfx", licensor: "Artlist", licenseType: "one_time", endDate: null,
    status: "active", note: "Perpetual SFX pack license.",
  }));
  push(b.state.licenses, makeLicense(b, "m-l-009", "m-a-009", {
    kind: "footage", licensor: "Horizon Stock", licenseType: "subscription",
    endDate: at(b.now, 18, 12), status: "expiring",
    scopePlatforms: ["youtube", "tiktok", "instagram"],
    note: "Auto-renews on the workspace card. Cancel or renew before expiry.",
  }));
  push(b.state.licenses, makeLicense(b, "m-l-014", "m-a-014", {
    kind: "music", licensor: "Epidemic Sound", licenseType: "subscription",
    endDate: dateOnly("2027-03-31"), status: "active", sourceLicenseId: "m-l-001",
    note: "Inherited from the parent video.",
  }));

  // Deals
  const nova = makeDeal(ws, "m-d-001", {
    brandName: "NovaBuds", contactName: "Priya Shah", contactEmail: "priya@novabuds.example",
    stage: "paid", valueMinor: 750000, probability: 100, source: "Repeat client",
    exclusivity: "Audio category exclusive — 30 days", dueDate: at(b.now, -14, 17),
    startDate: at(b.now, -45, 9), logoColor: "#0284C7",
    usageRightsSummary: "One long-form review + two Shorts. Organic and paid social, 12 months, worldwide.",
    notes: "Best-performing sponsor slot of Q4. Ask about a Q1 renewal.",
    createdAt: at(b.now, -52, 10),
  });
  const skill = makeDeal(ws, "m-d-002", {
    brandName: "SkillStack", contactName: "Marco Ruiz", contactEmail: "marco@skillstack.example",
    stage: "contracted", valueMinor: 400000, probability: 92, source: "Inbound",
    exclusivity: "Learning category — 14 days", dueDate: at(b.now, 2, 17),
    startDate: at(b.now, -28, 9), logoColor: "#7C3AED",
    usageRightsSummary: "Dedicated budget laptop review with a 60-second mid-roll.",
    notes: "Invoice is overdue. Deliverable due in 2 days — confirm the cut with Marco.",
    createdAt: at(b.now, -26, 11),
  });
  const lumen = makeDeal(ws, "m-d-003", {
    brandName: "Lumen", contactName: "Dana Lee", contactEmail: "dana@lumen.example",
    stage: "pitched", valueMinor: 250000, probability: 30, source: "Outbound",
    exclusivity: "Monitor category — 30 days", dueDate: at(b.now, 18, 17),
    startDate: at(b.now, 8, 9), logoColor: "#D97706",
    usageRightsSummary: "Sponsored segment in an existing monitor video, 6-month usage.",
    notes: "Pitched a 90-second integration. Waiting on budget confirmation.",
    createdAt: at(b.now, -6, 15),
  });
  const orbit = makeDeal(ws, "m-d-004", {
    brandName: "Orbit Audio", stage: "lead", valueMinor: 180000, probability: 10,
    source: "Referral", dueDate: at(b.now, 35, 17), logoColor: "#059669",
    notes: "Introduced by NovaBuds. Wants a back-to-school bundle.",
    createdAt: at(b.now, -3, 9), usageRightsSummary: "Two dedicated Shorts, 3-month usage.",
  });
  const kite = makeDeal(ws, "m-d-005", {
    brandName: "Kite & Co", stage: "negotiating", valueMinor: 320000, probability: 45,
    source: "Inbound", dueDate: at(b.now, 24, 17), logoColor: "#BE123C",
    notes: "Negotiating exclusivity down from 90 to 30 days.",
    createdAt: at(b.now, -12, 9), usageRightsSummary: "Long-form review + product photos.",
  });
  const aurora = makeDeal(ws, "m-d-006", {
    brandName: "Aurora Displays", contactName: "Sam Okafor", contactEmail: "sam@aurora.example",
    stage: "in_production", valueMinor: 240000, probability: 85, source: "Repeat client",
    exclusivity: "Monitor category — 30 days", dueDate: at(b.now, 3, 17),
    startDate: at(b.now, -14, 9), logoColor: "#4F46E5",
    notes: "Review cut is locked. Waiting on a final spec confirmation from Sam.",
    createdAt: at(b.now, -18, 9), usageRightsSummary: "One long-form review, organic only, 12 months.",
  });
  const tempo = makeDeal(ws, "m-d-007", {
    brandName: "Tempo Watches", stage: "delivered", valueMinor: 200000, probability: 92,
    source: "Inbound", dueDate: at(b.now, -3, 17), logoColor: "#0F172A",
    notes: "Client approved the desk feature. Invoice sent.",
    createdAt: at(b.now, -34, 9), usageRightsSummary: "60-second integration + one still image.",
  });
  const fable = makeDeal(ws, "m-d-008", {
    brandName: "Fable Coffee", stage: "invoiced", valueMinor: 120000, probability: 96,
    source: "Inbound", dueDate: at(b.now, 8, 17), logoColor: "#B45309",
    notes: "Small integration in the desk tour. Invoice drafted, not sent.",
    createdAt: at(b.now, -22, 9), usageRightsSummary: "30-second integration, organic social.",
  });
  [nova, skill, lumen, orbit, kite, aurora, tempo, fable].forEach((deal) => push(b.state.deals, deal));

  const deliverables: Deliverable[] = [
    { id: "m-dl-001", dealId: nova.id, title: "Noise-Cancelling Earbuds Ranked — full review", assetId: "m-a-006", channelId: yt.id, dueDate: at(b.now, -14, 17), status: "delivered", approvalStatus: "approved", publishedUrl: "https://youtube.example/watch?v=demo-6" },
    { id: "m-dl-002", dealId: nova.id, title: "Best earbuds under $150 — Short", assetId: "m-a-020", channelId: tt.id, dueDate: at(b.now, -10, 17), status: "delivered", approvalStatus: "approved", publishedUrl: "https://tiktok.example/@mayachen/video/demo-20" },
    { id: "m-dl-003", dealId: skill.id, title: "Best Budget Laptops 2026 — dedicated review", assetId: "m-a-001", channelId: yt.id, dueDate: at(b.now, 2, 17), status: "in_progress", approvalStatus: "pending" },
    { id: "m-dl-004", dealId: lumen.id, title: "Lumen V2 — sponsored segment", channelId: yt.id, dueDate: at(b.now, 20, 17), status: "pending", approvalStatus: "pending" },
    { id: "m-dl-005", dealId: aurora.id, title: "Aurora 4K monitor review", channelId: yt.id, dueDate: at(b.now, 3, 17), status: "in_progress", approvalStatus: "pending" },
    { id: "m-dl-006", dealId: tempo.id, title: "Tempo desk feature", assetId: "m-a-007", channelId: yt.id, dueDate: at(b.now, -3, 17), status: "delivered", approvalStatus: "approved", publishedUrl: "https://youtube.example/watch?v=demo-7" },
    { id: "m-dl-007", dealId: fable.id, title: "Fable Coffee integration", assetId: "m-a-007", channelId: yt.id, dueDate: at(b.now, -1, 17), status: "delivered", approvalStatus: "approved" },
  ];
  deliverables.forEach((deliverable) => push(b.state.deliverables, deliverable));

  const contracts: Contract[] = [
    { id: "m-c-001", dealId: nova.id, templateId: "sponsorship", status: "signed", signedAt: at(b.now, -40, 11), signerName: "Priya Shah" },
    { id: "m-c-002", dealId: skill.id, templateId: "sponsorship", status: "signed", signedAt: at(b.now, -21, 14), signerName: "Marco Ruiz" },
    { id: "m-c-003", dealId: aurora.id, templateId: "ugc_usage", status: "signed", signedAt: at(b.now, -12, 10), signerName: "Sam Okafor" },
    { id: "m-c-004", dealId: tempo.id, templateId: "sponsorship", status: "signed", signedAt: at(b.now, -30, 16), signerName: "Tempo Partnerships" },
    { id: "m-c-005", dealId: fable.id, templateId: "sponsorship", status: "sent", signedAt: null },
  ];
  contracts.forEach((contract) => push(b.state.contracts, contract));

  const invoices: Invoice[] = [
    makeInvoice("m-i-001", nova.id, { number: "INV-2026-014", amountMinor: 750000, status: "paid", issueDate: at(b.now, -28, 9), dueDate: at(b.now, -14, 9), paidAt: at(b.now, 0, 8), paymentMethod: "ACH transfer" }),
    makeInvoice("m-i-002", skill.id, { number: "INV-2026-015", amountMinor: 400000, status: "sent", issueDate: at(b.now, -18, 9), dueDate: at(b.now, -5, 9), paymentMethod: "ACH transfer" }),
    makeInvoice("m-i-003", tempo.id, { number: "INV-2026-016", amountMinor: 200000, status: "sent", issueDate: at(b.now, -4, 9), dueDate: at(b.now, 9, 9) }),
    makeInvoice("m-i-004", fable.id, { number: "INV-2026-017", amountMinor: 120000, status: "draft", issueDate: at(b.now, 0, 9), dueDate: at(b.now, 18, 9) }),
    makeInvoice("m-i-005", aurora.id, { number: "INV-2026-018", amountMinor: 120000, status: "draft", issueDate: at(b.now, 0, 9), dueDate: at(b.now, 21, 9) }),
  ];
  invoices.forEach((invoice) => push(b.state.invoices, invoice));

  const revs: RevenueEntry[] = [
    makeRevenue(ws.id, "m-r-001", { source: "ads", channelId: yt.id, grossMinor: 560000, platformFeeMinor: 56000, processingFeeMinor: 4000, occurredAt: monthFirst(b.now, 0, 9), label: "YouTube ad revenue — November settlement", payoutStatus: "scheduled", payoutDate: at(b.now, 12, 12) }),
    makeRevenue(ws.id, "m-r-002", { source: "ads", channelId: tt.id, grossMinor: 90000, platformFeeMinor: 9000, processingFeeMinor: 1000, occurredAt: monthFirst(b.now, 0, 10), label: "TikTok Creator Rewards", payoutStatus: "paid", payoutDate: at(b.now, -1, 12) }),
    makeRevenue(ws.id, "m-r-003", { source: "ads", channelId: ig.id, grossMinor: 35000, platformFeeMinor: 2500, processingFeeMinor: 500, occurredAt: monthFirst(b.now, 0, 11), label: "Instagram bonuses", payoutStatus: "scheduled", payoutDate: at(b.now, 12, 12) }),
    makeRevenue(ws.id, "m-r-004", { source: "sponsorship", dealId: nova.id, invoiceId: "m-i-001", grossMinor: 750000, occurredAt: at(b.now, 0, 8), label: "NovaBuds — earbuds review", payoutStatus: "paid", payoutDate: at(b.now, 0, 8) }),
    makeRevenue(ws.id, "m-r-005", { source: "affiliate", channelId: yt.id, grossMinor: 80000, occurredAt: monthFirst(b.now, 0, 12), label: "Amazon Associates", payoutStatus: "pending", payoutDate: null }),
    makeRevenue(ws.id, "m-r-006", { source: "affiliate", channelId: yt.id, grossMinor: 40000, occurredAt: monthFirst(b.now, 0, 12), label: "Epidemic Sound referrals", payoutStatus: "paid", payoutDate: at(b.now, -2, 12) }),
  ];
  const mayaHistory: { source: RevenueSource; gross: number; fee: number; day: number; label: string }[] = [
    { source: "ads", gross: 498000, fee: 41000, day: 14, label: "YouTube ad revenue — October settlement" },
    { source: "sponsorship", gross: 350000, fee: 0, day: 18, label: "Kite & Co — pilot integration" },
    { source: "affiliate", gross: 96000, fee: 0, day: 22, label: "Amazon Associates" },
    { source: "ads", gross: 468000, fee: 39000, day: 12, label: "YouTube ad revenue — September settlement" },
    { source: "sponsorship", gross: 280000, fee: 0, day: 19, label: "Aurora Displays — launch video" },
    { source: "affiliate", gross: 72000, fee: 0, day: 24, label: "Amazon Associates" },
  ];
  mayaHistory.forEach((item, i) => {
    const offset = i < 3 ? -1 : -2;
    push(b.state.revenue, makeRevenue(ws.id, `m-r-h${i + 1}`, {
      source: item.source,
      grossMinor: item.gross,
      platformFeeMinor: item.fee,
      occurredAt: monthDay(b.now, offset, item.day, 10),
      label: item.label,
      payoutStatus: "paid",
      payoutDate: monthDay(b.now, offset, item.day + 4, 10),
    }));
  });
  revs.forEach((entry) => push(b.state.revenue, entry));

  const claim: Claim = {
    id: "m-cl-001",
    workspaceId: ws.id,
    platform: "youtube",
    assetId: "m-a-001",
    externalId: "CID-88412-MAYA",
    claimType: "content_id",
    claimant: "AudioNetwork",
    description:
      "Content ID matched a 42-second music cue in “Best Budget Laptops 2026”. The cue was licensed through Epidemic Sound before publication. No revenue has been withheld yet, but the claim is blocking monetization on the video.",
    amountWithheldMinor: 0,
    receivedAt: at(b.now, -2, 8),
    responseDeadline: at(b.now, 6, 17),
    status: "open",
    notes: "Epidemic license proof attached. Ask for claim release, not a dispute escalation.",
  };
  push(b.state.claims, claim);
  push(b.state.claimEvidence, { id: "m-ce-001", claimId: claim.id, licenseId: "m-l-001", kind: "license", label: "Epidemic Sound subscription license", note: "Covers YouTube and monetized content." });
  push(b.state.claimEvidence, { id: "m-ce-002", claimId: claim.id, licenseId: null, kind: "timestamp", label: "Publish timestamp", note: "Video published before the claimed match window." });

  push(b.state.tasks, { id: "m-t-001", workspaceId: ws.id, type: "custom", title: "Refresh media kit with Q1 rates", dueAt: at(b.now, 4, 17), status: "open", severity: "info" });
  push(b.state.tasks, { id: "m-t-002", workspaceId: ws.id, type: "deliverable", title: "Confirm Aurora review cut with Sam", dueAt: at(b.now, 1, 17), status: "open", linkedEntityType: "deal", linkedEntityId: aurora.id, severity: "warning" });

  const cal: CalendarItem[] = [
    makeCalendar(ws.id, "m-cal-001", { title: "3 laptops worth buying", format: "Short", scheduledAt: at(b.now, 1, 9), channelId: tt.id, status: "scheduled" }),
    makeCalendar(ws.id, "m-cal-002", { title: "Holiday tech gift guide", format: "Long-form", scheduledAt: at(b.now, 3, 10), channelId: yt.id, status: "scheduled", assetId: "m-a-005" }),
    makeCalendar(ws.id, "m-cal-003", { title: "Silent PC follow-up", format: "Short", scheduledAt: at(b.now, 5, 18), channelId: yt.id, status: "draft" }),
    makeCalendar(ws.id, "m-cal-004", { title: "Best Budget Laptops 2026", format: "Long-form", scheduledAt: at(b.now, -12, 9), channelId: yt.id, status: "published", assetId: "m-a-001" }),
    makeCalendar(ws.id, "m-cal-005", { title: "Noise-Cancelling Earbuds Ranked", format: "Long-form", scheduledAt: at(b.now, -16, 9), channelId: yt.id, status: "published", assetId: "m-a-006" }),
    makeCalendar(ws.id, "m-cal-006", { title: "Desk tour: 3 upgrades", format: "Short", scheduledAt: at(b.now, -4, 18), channelId: ig.id, status: "published", assetId: "m-a-021" }),
    makeCalendar(ws.id, "m-cal-007", { title: "Community Q&A + gear giveaway", format: "Live", scheduledAt: at(b.now, 8, 17), channelId: yt.id, status: "scheduled" }),
    makeCalendar(ws.id, "m-cal-008", { title: "Best earbuds under $150", format: "Short", scheduledAt: at(b.now, -15, 18), channelId: tt.id, status: "published", assetId: "m-a-020" }),
  ];
  cal.forEach((item) => push(b.state.calendar, item));

  push(b.state.ideas, { id: "m-id-001", workspaceId: ws.id, title: "Budget laptop roundup, part 2", notes: "Focus on refurbished units under $600.", source: "Comments", format: "Long-form", status: "inbox" });
  push(b.state.ideas, { id: "m-id-002", workspaceId: ws.id, title: "Monitor calibration myths", notes: "Follow-up to the settings video.", source: "Analytics", format: "Short", status: "planned" });

  // Completed repurpose job
  const job: RepurposeJob = {
    id: "m-job-001",
    workspaceId: ws.id,
    sourceAssetId: "m-a-003",
    sourceTitle: "The $200 Mechanical Keyboard That Beats $500",
    sourceType: "long_video",
    sourceDurationSec: 706,
    sourceLanguage: "English (US)",
    status: "exported",
    settings: defaultSettings(ws.brandKit.accentColor, ws.brandKit.font),
    stageIndex: 4,
    creditsSpent: 18,
    createdAt: at(b.now, -4, 14),
    completedAt: at(b.now, -3, 9),
    savedAt: at(b.now, -3, 9),
  };
  push(b.state.jobs, job);
  push(b.state.assets, makeAsset(ws.id, "m-a-026", 26, {
    title: "This keyboard sounds expensive (clip)", type: "clip", parentAssetId: "m-a-003",
    channelId: yt.id, publishedAt: at(b.now, -2, 18), durationSec: 42, width: 1080, height: 1920,
    sizeBytes: 26 * 1024 * 1024, tags: ["repurpose", "keyboard", "short"],
    views30d: 48200, engagementRate: 8.1, createdAt: at(b.now, -3, 9),
  }));
  addUsage(b, "m-u-026", "m-a-026", yt.id, at(b.now, -2, 18));
  push(b.state.assets, makeAsset(ws.id, "m-a-027", 27, {
    title: "The $200 keyboard test (clip)", type: "clip", parentAssetId: "m-a-003",
    channelId: tt.id, publishedAt: at(b.now, -1, 18), durationSec: 36, width: 1080, height: 1920,
    sizeBytes: 22 * 1024 * 1024, tags: ["repurpose", "keyboard", "short"],
    views30d: 71900, engagementRate: 9.4, createdAt: at(b.now, -3, 9),
  }));
  addUsage(b, "m-u-027", "m-a-027", tt.id, at(b.now, -1, 18));
  push(b.state.assets, makeAsset(ws.id, "m-a-028", 28, {
    title: "Typing sound check (clip)", type: "clip", parentAssetId: "m-a-003",
    channelId: tt.id, durationSec: 31, width: 1080, height: 1920,
    sizeBytes: 19 * 1024 * 1024, tags: ["repurpose", "keyboard", "asmr"],
    createdAt: at(b.now, -3, 9),
  }));
  push(b.state.licenses, makeLicense(b, "m-l-026", "m-a-026", {
    kind: "music", licensor: "Epidemic Sound", licenseType: "subscription",
    endDate: dateOnly("2027-03-31"), status: "active", sourceLicenseId: "m-l-006",
  }));
  push(b.state.licenses, makeLicense(b, "m-l-027", "m-a-027", {
    kind: "music", licensor: "Epidemic Sound", licenseType: "subscription",
    endDate: dateOnly("2027-03-31"), status: "active", sourceLicenseId: "m-l-006",
  }));
  const mayaOutputs: RepurposeOutput[] = [
    makeOutput(job.id, 0, { title: "It sounds like $500", assetId: "m-a-026", startSec: 182, endSec: 224, score: 91, hook: "This $200 keyboard sounds expensive.", captionText: "I tested 14 mechanical keyboards this year. This is the one I kept coming back to. The sound, the feel, the price — it shouldn't be this good.", status: "approved", scheduled: true, platformCopy: { youtube_shorts: "The $200 keyboard that beats $500 setups. #keyboards #tech", tiktok: "POV: your $200 keyboard sounds like a $500 build #keyboard #tech", reels: "The budget keyboard that sounds premium. #techreview" } }),
    makeOutput(job.id, 1, { title: "The 60-second typing test", assetId: "m-a-027", startSec: 96, endSec: 158, score: 87, hook: "Turn your volume up for this one.", captionText: "No music. No edits. Just the raw sound of the $200 board everyone keeps asking about.", status: "approved", scheduled: true, platformCopy: { youtube_shorts: "Raw typing sound check. Headphones on. #keyboards", tiktok: "Sound on — the typing test you asked for #keyboardtok", reels: "The sound test that sold me. #tech" } }),
    makeOutput(job.id, 2, { title: "Skip the $500 board", assetId: "m-a-028", startSec: 402, endSec: 433, score: 84, hook: "Don't buy the $500 keyboard.", captionText: "Unless you need hot-swap, wireless, and a knob, this is the smarter buy. I explain why in the full review.", status: "approved", platformCopy: { youtube_shorts: "The $500 keyboard is a trap. #tech", tiktok: "Stop overpaying for keyboards #techdeals", reels: "Budget keyboard vs premium: the honest answer." } }),
    makeOutput(job.id, 3, { title: "Three mods under $20", startSec: 510, endSec: 566, score: 78, hook: "Three mods, twenty dollars.", captionText: "Foam, lube, and a tape mod. That's it. The full build is in the long-form video.", status: "pending", platformCopy: { youtube_shorts: "3 keyboard mods for under $20 #keyboardmods", tiktok: "Cheap keyboard mods that actually work #tech" } }),
    makeOutput(job.id, 4, { title: "The one spec that matters", startSec: 620, endSec: 674, score: 72, hook: "Ignore the spec sheet.", captionText: "Most keyboard specs are noise. This is the one number that changes how it feels.", status: "rejected", platformCopy: { youtube_shorts: "The only keyboard spec that matters #tech" } }),
  ];
  mayaOutputs.forEach((output) => push(b.state.outputs, output));

  push(b.state.calendar, makeCalendar(ws.id, "m-cal-009", { title: "It sounds like $500", format: "Short", scheduledAt: at(b.now, 2, 18), channelId: tt.id, status: "scheduled", repurposeJobId: job.id, assetId: "m-a-026", platform: "tiktok" }));

  activity(b, ws.id, "NovaBuds invoice marked paid — $7,500", at(b.now, 0, 8), "invoice_paid", nova.id);
  activity(b, ws.id, "SkillStack contract signed", at(b.now, -21, 14), "contract_signed", skill.id);
  activity(b, ws.id, "SkillStack invoice sent — due in 14 days", at(b.now, -18, 9), "invoice_sent", skill.id);
  activity(b, ws.id, "Content ID claim received from AudioNetwork", at(b.now, -2, 8), "claim_received", undefined, claim.id);
  activity(b, ws.id, "Repurpose job completed — 5 clips", at(b.now, -3, 9), "job_completed");

  seedLinks(b, ws.id, "m", [
    { title: "Latest video", url: "https://www.youtube.com/@mayachen", description: "Watch the newest review", platform: "youtube", clickCount: 184 },
    { title: "TikTok", url: "https://www.tiktok.com/@mayachen", description: "Shorts and quick takes", platform: "tiktok", clickCount: 96 },
    { title: "Instagram", url: "https://www.instagram.com/mayachen", description: "Behind the scenes", platform: "instagram", clickCount: 61 },
  ]);

  autoLicenses(b, ws.id, "m");
}

// ---------------------------------------------------------------------------
// Diego Ramos — newsletter + podcast
// ---------------------------------------------------------------------------

function buildDiego(b: Builder) {
  const ws = baseWorkspace(
    "ws-diego",
    "user-diego",
    "The Quiet Portfolio",
    "newsletter",
    "America/New_York",
    "Personal finance, minus the hype",
    "Writer · Newsletter + podcast",
    "QP",
    "#059669",
  );
  push(b.state.workspaces, ws);
  push(b.state.users, {
    id: "user-diego",
    name: "Diego Ramos",
    email: "diego@creatorhub.demo",
    avatarUrl: "/placeholders/gradient-4.svg",
    role: "Writer & host",
  });

  const bee = makeChannel(ws.id, "diego-bee", "beehiiv", "The Quiet Portfolio", "thequietportfolio.beehiiv.com", 18400, 4.1, b);
  const spot = makeChannel(ws.id, "diego-spotify", "spotify", "The Quiet Portfolio", "The Quiet Portfolio", 7200, 2.6, b);
  const yt = makeChannel(ws.id, "diego-yt", "youtube", "The Quiet Portfolio", "@quietportfolio", 12100, 3.1, b);
  [bee, spot, yt].forEach((channel) => push(b.state.channels, channel));

  b.state.metrics.push(
    ...buildMetrics(
      [
        { channel: bee, baseViews: 8200, watchRatio: 2.4, growth: 0.041, engagement: 38 },
        { channel: spot, baseViews: 6100, watchRatio: 22, growth: 0.026, engagement: 62 },
        { channel: yt, baseViews: 2500, watchRatio: 4, growth: 0.031, engagement: 5.2 },
      ],
      b,
    ),
  );

  push(b.state.assets, makeAsset(ws.id, "d-a-001", 1, {
    title: "Issue #85 — The 4% Rule Is Broken", type: "doc", channelId: bee.id,
    publishedAt: at(b.now, -3, 6), tags: ["newsletter", "withdrawal"], views30d: 14200,
    engagementRate: 41.2, createdAt: at(b.now, -5, 14), sizeBytes: 480000,
    notes: "Sponsored issue. Fintool placement in the second section.",
  }));
  push(b.state.assets, makeAsset(ws.id, "d-a-002", 2, {
    title: "Issue #84 — Tax Season Checklist", type: "doc", channelId: bee.id,
    publishedAt: at(b.now, -10, 6), tags: ["newsletter", "taxes"], views30d: 12800,
    engagementRate: 39.6, createdAt: at(b.now, -12, 14), sizeBytes: 450000,
  }));
  [ "d-a-001", "d-a-002" ].forEach((id, i) => addUsage(b, `d-u-00${i + 1}`, id, bee.id, at(b.now, i === 0 ? -3 : -10, 6)));

  const images = [
    "4% rule — chart", "Withdrawal rate scenarios", "Tax deadline calendar", "Portfolio allocation",
    "Guest portrait — Priya Shah", "Episode 42 cover art", "Fintool sponsor creative", "Newsletter header — winter",
  ];
  images.forEach((title, i) => {
    const index = i + 3;
    push(b.state.assets, makeAsset(ws.id, `d-a-${pad(index)}`, index, {
      title, type: "image", channelId: i < 7 ? bee.id : spot.id,
      publishedAt: at(b.now, -8 - i * 2, 7), tags: i === 4 ? ["guest", "headshot"] : ["newsletter", "illustration"],
      width: 1600, height: 900, sizeBytes: 380000, createdAt: at(b.now, -14, 15),
      views30d: 3000 + i * 410, engagementRate: 12 + i,
    }));
    addUsage(b, `d-u-${pad(index)}`, `d-a-${pad(index)}`, i < 7 ? bee.id : spot.id, at(b.now, -8 - i * 2, 7));
  });

  const episodes = [
    "Ep. 42 — Is the 4% rule dead?",
    "Ep. 41 — Roth vs 401(k) in 2026",
    "Ep. 40 — The real cost of a financial advisor",
    "Ep. 39 — Cash is not trash",
    "Ep. 38 — How Priya paid off $48K",
    "Ep. 37 — Index funds, explained slowly",
  ];
  episodes.forEach((title, i) => {
    const index = i + 11;
    push(b.state.assets, makeAsset(ws.id, `d-a-${pad(index)}`, index, {
      title, type: "audio", channelId: spot.id, publishedAt: at(b.now, -3 - i * 7, 6),
      durationSec: 2400 + i * 90, tags: ["podcast", "episode"], views30d: 7200 - i * 420,
      engagementRate: 64 - i * 1.5, createdAt: at(b.now, -5 - i * 7, 14), sizeBytes: 48 * 1024 * 1024,
    }));
    addUsage(b, `d-u-${pad(index)}`, `d-a-${pad(index)}`, spot.id, at(b.now, -3 - i * 7, 6));
  });

  const audiograms = [
    { title: "Audiogram — 4% rule cold open", parent: "d-a-011", days: -2 },
    { title: "Audiogram — Priya's payoff story", parent: "d-a-015", days: -9 },
    { title: "Audiogram — Roth vs 401(k)", parent: "d-a-012", days: -16 },
  ];
  audiograms.forEach((item, i) => {
    const index = i + 17;
    push(b.state.assets, makeAsset(ws.id, `d-a-${pad(index)}`, index, {
      title: item.title, type: "clip", channelId: yt.id, parentAssetId: item.parent,
      publishedAt: at(b.now, item.days, 9), durationSec: 45 + i * 4, width: 1080, height: 1080,
      sizeBytes: 14 * 1024 * 1024, tags: ["audiogram", "podcast", "clip"],
      views30d: 3200 + i * 700, engagementRate: 6.8 + i, createdAt: at(b.now, item.days - 1, 12),
    }));
    addUsage(b, `d-u-${pad(index)}`, `d-a-${pad(index)}`, yt.id, at(b.now, item.days, 9));
  });

  push(b.state.assets, makeAsset(ws.id, "d-a-020", 20, {
    title: "Show notes — Ep. 42", type: "doc", channelId: spot.id,
    publishedAt: at(b.now, -3, 6), tags: ["podcast", "show notes"], sizeBytes: 120000,
    createdAt: at(b.now, -4, 11), views30d: 5400, engagementRate: 22,
  }));
  addUsage(b, "d-u-020", "d-a-020", spot.id, at(b.now, -3, 6));

  push(b.state.licenses, makeLicense(b, "d-l-001", "d-a-011", {
    kind: "music", licensor: "Soundstripe", licenseType: "subscription",
    endDate: at(b.now, 11, 12), status: "expiring",
    scopePlatforms: ["spotify", "apple", "youtube"],
    note: "Music bed for the show. Renews monthly — card on file expires soon.",
  }));
  push(b.state.licenses, makeLicense(b, "d-l-002", "d-a-011", {
    kind: "other", licensor: "Guest release — Priya Shah", licenseType: "one_time",
    status: "missing", endDate: null, proofFileUrl: undefined,
    note: "Signed release not received. Requested twice; needed before repurposing the episode.",
  }));
  push(b.state.licenses, makeLicense(b, "d-l-003", "d-a-003", {
    kind: "image", licensor: "Unsplash", licenseType: "creative_commons",
    endDate: null, status: "active", note: "Attribution required in the issue footer.",
  }));
  push(b.state.licenses, makeLicense(b, "d-l-004", "d-a-005", {
    kind: "image", licensor: "Unsplash", licenseType: "creative_commons",
    endDate: null, status: "active", note: "Attribution required in the issue footer.",
  }));
  push(b.state.licenses, makeLicense(b, "d-l-005", "d-a-012", {
    kind: "music", licensor: "Soundstripe", licenseType: "subscription",
    endDate: at(b.now, 11, 12), status: "expiring",
    scopePlatforms: ["spotify", "apple", "youtube"],
  }));

  const mintly = makeDeal(ws, "d-d-001", {
    brandName: "Mintly", contactName: "Alex Kim", contactEmail: "alex@mintly.example",
    stage: "paid", valueMinor: 500000, probability: 100, source: "Repeat client",
    exclusivity: "Budgeting apps — 21 days", dueDate: at(b.now, -6, 17),
    startDate: at(b.now, -38, 9), logoColor: "#059669",
    usageRightsSummary: "One sponsored deep-dive issue + one audio read, 6 months, worldwide.",
    notes: "Paid on time. Renewal conversation scheduled for January.",
    createdAt: at(b.now, -42, 10),
  });
  const fintool = makeDeal(ws, "d-d-002", {
    brandName: "Fintool", contactName: "Nina Patel", contactEmail: "nina@fintool.example",
    stage: "delivered", valueMinor: 280000, probability: 92, source: "Inbound",
    exclusivity: "Investing tools — 14 days", dueDate: at(b.now, -3, 17),
    startDate: at(b.now, -24, 9), logoColor: "#4F46E5",
    usageRightsSummary: "Sponsored section in Issue #85 + 30-day archive placement.",
    notes: "Delivered. Invoice due in 4 days. Nina confirmed the copy.",
    createdAt: at(b.now, -27, 11),
  });
  const ledgerly = makeDeal(ws, "d-d-003", {
    brandName: "Ledgerly", contactName: "Tom Hayes", contactEmail: "tom@ledgerly.example",
    stage: "negotiating", valueMinor: 320000, probability: 45, source: "Referral",
    exclusivity: "Accounting software — 30 days", dueDate: at(b.now, 15, 17),
    startDate: at(b.now, 5, 9), logoColor: "#7C3AED",
    usageRightsSummary: "Two sponsored issues + one podcast read.",
    notes: "Wants a two-issue package at $3.2K. Countered with $3.6K.",
    createdAt: at(b.now, -9, 9),
  });
  const slate = makeDeal(ws, "d-d-004", {
    brandName: "Slate Bank", stage: "lead", valueMinor: 150000, probability: 10,
    source: "Conference", dueDate: at(b.now, 30, 17), logoColor: "#0284C7",
    notes: "Met at a finance creator meetup. Wants a Q1 campaign.",
    createdAt: at(b.now, -5, 9), usageRightsSummary: "One sponsored issue.",
  });
  const pennant = makeDeal(ws, "d-d-005", {
    brandName: "Pennant", stage: "pitched", valueMinor: 220000, probability: 30,
    source: "Outbound", dueDate: at(b.now, 21, 17), logoColor: "#D97706",
    notes: "Pitched a retirement-themed issue for January.",
    createdAt: at(b.now, -4, 9), usageRightsSummary: "One sponsored issue + social carousel.",
  });
  const courier = makeDeal(ws, "d-d-006", {
    brandName: "Courier", stage: "in_production", valueMinor: 90000, probability: 85,
    source: "Inbound", dueDate: at(b.now, 8, 17), logoColor: "#BE123C",
    notes: "Audiogram series for the referral campaign.",
    createdAt: at(b.now, -11, 9), usageRightsSummary: "Three audiograms, 3-month usage.",
  });
  [mintly, fintool, ledgerly, slate, pennant, courier].forEach((deal) => push(b.state.deals, deal));

  [
    { id: "d-dl-001", dealId: mintly.id, title: "Issue #84 — Mintly tax-season feature", assetId: "d-a-002", channelId: bee.id, dueDate: at(b.now, -12, 17), status: "delivered" as const, approvalStatus: "approved" as const, publishedUrl: "https://thequietportfolio.example/issues/83" },
    { id: "d-dl-002", dealId: fintool.id, title: "Issue #85 — Fintool sponsored section", assetId: "d-a-001", channelId: bee.id, dueDate: at(b.now, -3, 17), status: "delivered" as const, approvalStatus: "approved" as const, publishedUrl: "https://thequietportfolio.example/issues/85" },
    { id: "d-dl-003", dealId: courier.id, title: "Episode 42 audiogram set", channelId: yt.id, dueDate: at(b.now, 8, 17), status: "in_progress" as const, approvalStatus: "pending" as const },
  ].forEach((deliverable) => push(b.state.deliverables, deliverable));

  push(b.state.contracts, { id: "d-c-001", dealId: mintly.id, templateId: "sponsorship", status: "signed", signedAt: at(b.now, -36, 11), signerName: "Alex Kim" });
  push(b.state.contracts, { id: "d-c-002", dealId: fintool.id, templateId: "sponsorship", status: "signed", signedAt: at(b.now, -21, 15), signerName: "Nina Patel" });
  push(b.state.contracts, { id: "d-c-003", dealId: courier.id, templateId: "ugc_usage", status: "sent", signedAt: null });

  push(b.state.invoices, makeInvoice("d-i-001", mintly.id, { number: "TQP-2026-021", amountMinor: 500000, status: "paid", issueDate: at(b.now, -24, 9), dueDate: at(b.now, -10, 9), paidAt: at(b.now, 0, 9) }));
  push(b.state.invoices, makeInvoice("d-i-002", fintool.id, { number: "TQP-2026-022", amountMinor: 280000, status: "sent", issueDate: at(b.now, -3, 9), dueDate: at(b.now, 4, 9), paymentMethod: "Bank transfer" }));

  push(b.state.revenue, makeRevenue(ws.id, "d-r-001", {
    source: "sponsorship", dealId: mintly.id, invoiceId: "d-i-001", grossMinor: 500000,
    occurredAt: at(b.now, 0, 9), label: "Mintly — sponsored deep dive", payoutStatus: "paid", payoutDate: at(b.now, 0, 9),
  }));
  push(b.state.revenue, makeRevenue(ws.id, "d-r-002", {
    source: "membership", channelId: bee.id, grossMinor: 100000, platformFeeMinor: 5000,
    occurredAt: monthFirst(b.now, 0, 9), label: "beehiiv paid subscriptions", payoutStatus: "scheduled", payoutDate: at(b.now, 9, 12),
  }));
  push(b.state.revenue, makeRevenue(ws.id, "d-r-003", {
    source: "affiliate", channelId: bee.id, grossMinor: 50000, occurredAt: monthFirst(b.now, 0, 10),
    label: "Brokerage referral program", payoutStatus: "pending", payoutDate: null,
  }));
  const diegoHistory = [
    { source: "sponsorship" as const, gross: 350000, fee: 0, day: 8, label: "Fintool — October sponsored issue" },
    { source: "membership" as const, gross: 92000, fee: 4600, day: 12, label: "beehiiv paid subscriptions" },
    { source: "affiliate" as const, gross: 41000, fee: 0, day: 20, label: "Brokerage referral program" },
    { source: "sponsorship" as const, gross: 280000, fee: 0, day: 10, label: "Mintly — September issue" },
    { source: "membership" as const, gross: 88000, fee: 4400, day: 14, label: "beehiiv paid subscriptions" },
  ];
  diegoHistory.forEach((item, i) => {
    const offset = i < 3 ? -1 : -2;
    push(b.state.revenue, makeRevenue(ws.id, `d-r-h${i + 1}`, {
      source: item.source, grossMinor: item.gross, platformFeeMinor: item.fee,
      occurredAt: monthDay(b.now, offset, item.day, 10), label: item.label,
      payoutStatus: "paid", payoutDate: monthDay(b.now, offset, item.day + 3, 10),
    }));
  });

  push(b.state.tasks, { id: "d-t-001", workspaceId: ws.id, type: "custom", title: "Get guest release for Ep. 42", dueAt: at(b.now, 2, 17), status: "open", linkedEntityType: "asset", linkedEntityId: "d-a-011", severity: "warning" });
  push(b.state.tasks, { id: "d-t-002", workspaceId: ws.id, type: "invoice_followup", title: "Confirm Fintool invoice received", dueAt: at(b.now, 4, 17), status: "open", linkedEntityType: "deal", linkedEntityId: fintool.id, severity: "info" });

  [
    { id: "d-cal-001", title: "The Quiet Portfolio — new episode", format: "Podcast", at: at(b.now, 1, 6), channelId: spot.id, status: "scheduled" as const },
    { id: "d-cal-002", title: "Issue #86 — The cash question", format: "Newsletter", at: at(b.now, 3, 9), channelId: bee.id, status: "scheduled" as const },
    { id: "d-cal-003", title: "Guest interview — Priya Shah", format: "Recording", at: at(b.now, 2, 14), channelId: spot.id, status: "scheduled" as const },
    { id: "d-cal-004", title: "Audiogram — 4% rule", format: "Audiogram", at: at(b.now, 1, 12), channelId: yt.id, status: "scheduled" as const },
    { id: "d-cal-005", title: "The Quiet Portfolio — new episode", format: "Podcast", at: at(b.now, 8, 6), channelId: spot.id, status: "scheduled" as const },
    { id: "d-cal-006", title: "Issue #87 — Year-end tax moves", format: "Newsletter", at: at(b.now, 10, 9), channelId: bee.id, status: "draft" as const },
    { id: "d-cal-007", title: "The Quiet Portfolio — new episode", format: "Podcast", at: at(b.now, 15, 6), channelId: spot.id, status: "scheduled" as const },
    { id: "d-cal-008", title: "Issue #85 — The 4% Rule Is Broken", format: "Newsletter", at: at(b.now, -3, 6), channelId: bee.id, status: "published" as const, assetId: "d-a-001" },
  ].forEach((item) => push(b.state.calendar, makeCalendar(ws.id, item.id, {
    title: item.title, format: item.format, scheduledAt: item.at, channelId: item.channelId,
    status: item.status, assetId: "assetId" in item ? item.assetId : undefined,
  })));

  push(b.state.ideas, { id: "d-id-001", workspaceId: ws.id, title: "The cash question: how much is too much?", notes: "Possible guest: a treasury analyst.", source: "Listener email", format: "Newsletter", status: "planned" });
  push(b.state.ideas, { id: "d-id-002", workspaceId: ws.id, title: "Roth conversion window explainer", notes: "Short audiogram + issue section.", source: "Search console", format: "Audiogram", status: "inbox" });

  const job: RepurposeJob = {
    id: "d-job-001",
    workspaceId: ws.id,
    sourceAssetId: "d-a-011",
    sourceTitle: "Ep. 42 — Is the 4% rule dead?",
    sourceType: "podcast",
    sourceDurationSec: 2460,
    sourceLanguage: "English (US)",
    status: "review",
    settings: { ...defaultSettings(ws.brandKit.accentColor, ws.brandKit.font), outputCount: 3, captionStyle: "Clean", platforms: ["youtube_shorts", "tiktok", "reels"] },
    stageIndex: 3,
    creditsSpent: 11,
    createdAt: at(b.now, -1, 15),
    completedAt: at(b.now, -1, 15),
  };
  push(b.state.jobs, job);
  [
    makeOutput(job.id, 0, { title: "The 4% rule was built for a different world", startSec: 412, endSec: 470, score: 92, hook: "The 4% rule assumes a world that no longer exists.", captionText: "The 4% rule came from a 1994 study with a very specific set of assumptions. Here's what changed — and what to do instead.", platformCopy: { youtube_shorts: "The 4% rule, explained honestly. #personalfinance", tiktok: "Why the 4% rule might not fit your retirement #money", reels: "The retirement rule everyone quotes is outdated." } }),
    makeOutput(job.id, 1, { title: "Three levers you actually control", startSec: 780, endSec: 842, score: 86, hook: "You can't control returns. You can control these three things.", captionText: "Savings rate, spending flexibility, and time horizon. Those three levers matter more than any forecast.", platformCopy: { youtube_shorts: "3 retirement levers you control. #finance", tiktok: "Forget market forecasts. Focus here. #personalfinance" } }),
    makeOutput(job.id, 2, { title: "A simpler withdrawal plan", startSec: 1500, endSec: 1566, score: 81, hook: "Here's the plan I'd actually use.", captionText: "A guardrail-style withdrawal plan is easier to live with than a fixed percentage. I walk through the numbers.", platformCopy: { youtube_shorts: "A simpler retirement withdrawal plan #finance", reels: "The withdrawal plan I'd actually use." } }),
  ].forEach((output) => push(b.state.outputs, output));

  activity(b, ws.id, "Mintly invoice marked paid — $5,000", at(b.now, 0, 9), "invoice_paid", mintly.id);
  activity(b, ws.id, "Fintool issue delivered", at(b.now, -3, 17), "deliverable_delivered", fintool.id);
  activity(b, ws.id, "Fintool invoice sent", at(b.now, -3, 9), "invoice_sent", fintool.id);
  activity(b, ws.id, "Repurpose job ready for review — Ep. 42", at(b.now, -1, 15), "job_review");

  seedLinks(b, ws.id, "d", [
    { title: "Read the newsletter", url: "https://thequietportfolio.beehiiv.com", description: "The Quiet Portfolio — weekly, no hype", platform: "beehiiv", clickCount: 212 },
    { title: "Listen on Spotify", url: "https://open.spotify.com/search/The%20Quiet%20Portfolio", description: "The podcast version of each issue", platform: "spotify", clickCount: 88 },
    { title: "YouTube", url: "https://www.youtube.com/@quietportfolio", description: "Charts, explained on camera", platform: "youtube", clickCount: 47 },
  ]);

  autoLicenses(b, ws.id, "d");
}

// ---------------------------------------------------------------------------
// Aria "PixelWitch" — streamer + indie dev
// ---------------------------------------------------------------------------

function buildAria(b: Builder) {
  const ws = baseWorkspace(
    "ws-aria",
    "user-aria",
    "PixelWitch / Northlight Games",
    "streaming",
    "Europe/London",
    "Cozy chaos, boss fights, and indie games",
    "Streamer · Twitch + game dev",
    "PW",
    "#7C3AED",
  );
  push(b.state.workspaces, ws);
  push(b.state.users, {
    id: "user-aria",
    name: "Aria “PixelWitch”",
    email: "aria@creatorhub.demo",
    avatarUrl: "/placeholders/gradient-8.svg",
    role: "Streamer & game dev",
  });

  const tw = makeChannel(ws.id, "aria-twitch", "twitch", "PixelWitch", "pixelwitch", 128000, 5.2, b);
  const yt = makeChannel(ws.id, "aria-yt", "youtube", "PixelWitch", "@pixelwitch", 41300, 2.9, b);
  const steam = makeChannel(ws.id, "aria-steam", "steam", "Northlight", "Northlight — Steam page", 9800, 8.4, b, "wishlists");
  [tw, yt, steam].forEach((channel) => push(b.state.channels, channel));

  b.state.metrics.push(
    ...buildMetrics(
      [
        { channel: tw, baseViews: 22000, watchRatio: 18, growth: 0.052, engagement: 9.1 },
        { channel: yt, baseViews: 5000, watchRatio: 3.5, growth: 0.029, engagement: 4.8 },
        { channel: steam, baseViews: 1200, watchRatio: 1, growth: 0.084, engagement: 12 },
      ],
      b,
    ),
  );

  const vods = [
    { title: "Northlight — boss rush, no-hit attempt", channel: tw.id, days: -2, duration: 12300, views: 84200 },
    { title: "Cozy game night: Moonstone Market", channel: tw.id, days: -5, duration: 10800, views: 61800 },
    { title: "Building the Northlight demo (part 3)", channel: tw.id, days: -9, duration: 9600, views: 47200 },
    { title: "First look: Ashen Vale", channel: tw.id, days: -12, duration: 8400, views: 39100 },
    { title: "Community boss design stream", channel: tw.id, days: -16, duration: 7800, views: 33800 },
    { title: "Speedrun practice — any%", channel: tw.id, days: -19, duration: 7200, views: 29400 },
    { title: "Northlight devlog — combat feel", channel: yt.id, days: -22, duration: 1420, views: 88200 },
    { title: "Trailer reaction + Q&A", channel: yt.id, days: -28, duration: 2100, views: 54100 },
    { title: "Indie horror night: three demos", channel: tw.id, days: -33, duration: 10200, views: 41000 },
    { title: "Steam Next Fest prep stream", channel: tw.id, days: -40, duration: 9000, views: 36700 },
  ];
  vods.forEach((vod, i) => {
    const index = i + 1;
    push(b.state.assets, makeAsset(ws.id, `a-a-${pad(index)}`, index, {
      title: vod.title, type: "video", channelId: vod.channel,
      publishedAt: at(b.now, vod.days, 19), durationSec: vod.duration,
      width: 1920, height: 1080, sizeBytes: 820 * 1024 * 1024 + i * 22 * 1024 * 1024,
      tags: i % 2 === 0 ? ["vod", "northlight", "stream"] : ["vod", "stream"],
      views30d: vod.views, engagementRate: Number((7.4 + (i % 5) * 0.5).toFixed(1)),
      createdAt: at(b.now, vod.days - 1, 12),
    }));
    addUsage(b, `a-u-${pad(index)}`, `a-a-${pad(index)}`, vod.channel, at(b.now, vod.days, 19));
  });

  const clips = [
    { title: "Boss fight — first try", parent: "a-a-001", days: -2, channel: yt.id },
    { title: "The jump that broke chat", parent: "a-a-002", days: -4, channel: tw.id },
    { title: "Northlight combat in 30 seconds", parent: "a-a-003", days: -8, channel: yt.id },
    { title: "Chat designed this boss", parent: "a-a-005", days: -15, channel: tw.id },
  ];
  clips.forEach((clip, i) => {
    const index = i + 11;
    push(b.state.assets, makeAsset(ws.id, `a-a-${pad(index)}`, index, {
      title: clip.title, type: "clip", channelId: clip.channel, parentAssetId: clip.parent,
      publishedAt: at(b.now, clip.days, 21), durationSec: 32 + i * 6, width: 1080, height: 1920,
      sizeBytes: 24 * 1024 * 1024, tags: ["clip", "stream", "northlight"],
      views30d: 96000 - i * 12000, engagementRate: 9.2 - i * 0.4,
      createdAt: at(b.now, clip.days - 1, 12),
    }));
    addUsage(b, `a-u-${pad(index)}`, `a-a-${pad(index)}`, clip.channel, at(b.now, clip.days, 21));
  });

  const overlays = [
    ["Overlay — game day", "a-u-015"],
    ["Overlay — starting soon", "a-u-016"],
    ["Overlay — boss rush", "a-u-017"],
  ];
  overlays.forEach(([title], i) => {
    const index = i + 15;
    push(b.state.assets, makeAsset(ws.id, `a-a-${pad(index)}`, index, {
      title, type: "image", channelId: tw.id, publishedAt: at(b.now, -20 - i * 4, 19),
      width: 1920, height: 1080, sizeBytes: 4.2 * 1024 * 1024,
      tags: ["overlay", "brand"], createdAt: at(b.now, -22 - i * 4, 12),
      views30d: 0, engagementRate: 0,
    }));
    addUsage(b, `a-u-${pad(index)}`, `a-a-${pad(index)}`, tw.id, at(b.now, -20 - i * 4, 19));
  });

  ["Capsule art — v1", "Capsule art — v2 (final)"].forEach((title, i) => {
    const index = i + 18;
    push(b.state.assets, makeAsset(ws.id, `a-a-${pad(index)}`, index, {
      title, type: "image", channelId: steam.id, publishedAt: at(b.now, -35 + i * 6, 12),
      width: 1232, height: 706, sizeBytes: 2.1 * 1024 * 1024,
      tags: ["capsule", "steam", "northlight"], createdAt: at(b.now, -40 + i * 6, 12),
      views30d: 0, engagementRate: 0,
    }));
    addUsage(b, `a-u-${pad(index)}`, `a-a-${pad(index)}`, steam.id, at(b.now, -35 + i * 6, 12));
  });

  push(b.state.assets, makeAsset(ws.id, "a-a-020", 20, {
    title: "Northlight — announcement trailer", type: "video", channelId: yt.id,
    publishedAt: at(b.now, -30, 15), durationSec: 94, width: 1920, height: 1080,
    sizeBytes: 96 * 1024 * 1024, tags: ["trailer", "northlight", "launch"],
    views30d: 142000, engagementRate: 11.2, createdAt: at(b.now, -34, 12),
  }));
  addUsage(b, "a-u-020", "a-a-020", yt.id, at(b.now, -30, 15));

  push(b.state.licenses, makeLicense(b, "a-l-001", "a-a-001", {
    kind: "music", licensor: "Soundtrack Pro", licenseType: "subscription",
    endDate: at(b.now, 27, 12), status: "expiring",
    scopePlatforms: ["twitch", "youtube"],
    note: "Stream-safe catalog. Covers live and VODs on Twitch and YouTube.",
  }));
  push(b.state.licenses, makeLicense(b, "a-l-002", "a-a-002", {
    kind: "music", licensor: "Soundtrack Pro", licenseType: "subscription",
    endDate: at(b.now, 27, 12), status: "expiring",
    scopePlatforms: ["twitch", "youtube"],
  }));
  push(b.state.licenses, makeLicense(b, "a-l-003", "a-a-003", {
    kind: "music", licensor: "Soundtrack Pro", licenseType: "subscription",
    endDate: at(b.now, 27, 12), status: "expiring",
    scopePlatforms: ["twitch", "youtube"],
  }));
  push(b.state.licenses, makeLicense(b, "a-l-004", "a-a-015", {
    kind: "other", licensor: "Overlay asset pack", licenseType: "one_time",
    status: "missing", endDate: null, proofFileUrl: undefined,
    note: "Overlay uses a paid asset-store pack. Receipt was never filed.",
  }));
  push(b.state.licenses, makeLicense(b, "a-l-005", "a-a-016", {
    kind: "font", licensor: "Sora Type Foundry", licenseType: "one_time",
    endDate: null, status: "active", note: "Desktop + broadcast license.",
  }));
  push(b.state.licenses, makeLicense(b, "a-l-006", "a-a-017", {
    kind: "font", licensor: "Sora Type Foundry", licenseType: "one_time",
    endDate: null, status: "active",
  }));
  push(b.state.licenses, makeLicense(b, "a-l-007", "a-a-018", {
    kind: "software", licensor: "Godot Engine", licenseType: "owned",
    endDate: null, status: "active", note: "MIT license. Commercial use permitted.",
  }));
  push(b.state.licenses, makeLicense(b, "a-l-008", "a-a-019", {
    kind: "software", licensor: "Godot Engine", licenseType: "owned",
    endDate: null, status: "active",
  }));
  push(b.state.licenses, makeLicense(b, "a-l-009", "a-a-021", {
    kind: "music", licensor: "Soundtrack Pro", licenseType: "subscription",
    endDate: at(b.now, 27, 12), status: "expiring", sourceLicenseId: "a-l-001",
  }));

  const razer = makeDeal(ws, "a-d-001", {
    brandName: "Razer", contactName: "Jordan Blake", contactEmail: "jordan@razer.example",
    stage: "paid", valueMinor: 350000, probability: 100, source: "Repeat client",
    exclusivity: "Peripherals — 30 days", dueDate: at(b.now, -9, 17), startDate: at(b.now, -40, 9),
    logoColor: "#059669", notes: "Paid in full. Stream takeover performed well with the boss-rush segment.",
    createdAt: at(b.now, -44, 10), usageRightsSummary: "Two stream takeovers + one highlight clip, 6 months, worldwide.",
  });
  const indie = makeDeal(ws, "a-d-002", {
    brandName: "IndiePub", contactName: "Marta Silva", contactEmail: "marta@indiepub.example",
    stage: "contracted", valueMinor: 500000, probability: 92, source: "Inbound",
    exclusivity: "Publishing — launch window", dueDate: at(b.now, 5, 17), startDate: at(b.now, -20, 9),
    logoColor: "#4F46E5", notes: "Two launch deliverables. Trailer is due in 2 days; capsule art follows.",
    createdAt: at(b.now, -24, 11), usageRightsSummary: "Launch trailer + Steam page capsule art for Northlight.",
  });
  const hyperion = makeDeal(ws, "a-d-003", {
    brandName: "Hyperion Peripherals", contactName: "Lee Chen", contactEmail: "lee@hyperion.example",
    stage: "in_production", valueMinor: 400000, probability: 85, source: "Inbound",
    exclusivity: "Keyboards — 21 days", dueDate: at(b.now, 6, 17), startDate: at(b.now, -15, 9),
    logoColor: "#D97706", notes: "Reveal stream scheduled for Friday. Product arrives Thursday.",
    createdAt: at(b.now, -18, 9), usageRightsSummary: "One sponsored reveal stream + two Shorts.",
  });
  const nebula = makeDeal(ws, "a-d-004", {
    brandName: "Nebula Energy", stage: "negotiating", valueMinor: 200000, probability: 45,
    source: "Inbound", dueDate: at(b.now, 22, 17), logoColor: "#0284C7",
    notes: "Wants an energy-drink segment during marathon streams. Fit is still unclear.",
    createdAt: at(b.now, -10, 9), usageRightsSummary: "Three stream segments, 3-month usage.",
  });
  const arcade = makeDeal(ws, "a-d-005", {
    brandName: "Arcade Threads", stage: "lead", valueMinor: 120000, probability: 10,
    source: "Referral", dueDate: at(b.now, 40, 17), logoColor: "#BE123C",
    notes: "Merch collab idea from a community member. Early conversation.",
    createdAt: at(b.now, -2, 9), usageRightsSummary: "Limited merch drop + stream announcement.",
  });
  [razer, indie, hyperion, nebula, arcade].forEach((deal) => push(b.state.deals, deal));

  [
    { id: "a-dl-001", dealId: razer.id, title: "Boss-rush stream takeover", assetId: "a-a-001", channelId: tw.id, dueDate: at(b.now, -12, 17), status: "delivered" as const, approvalStatus: "approved" as const, publishedUrl: "https://twitch.example/pixelwitch/v/1001" },
    { id: "a-dl-002", dealId: razer.id, title: "Highlight clip — first try", assetId: "a-a-011", channelId: yt.id, dueDate: at(b.now, -9, 17), status: "delivered" as const, approvalStatus: "approved" as const, publishedUrl: "https://youtube.example/shorts/demo-11" },
    { id: "a-dl-003", dealId: indie.id, title: "Northlight launch trailer", channelId: yt.id, dueDate: at(b.now, 2, 17), status: "in_progress" as const, approvalStatus: "pending" as const },
    { id: "a-dl-004", dealId: indie.id, title: "Steam page capsule art", assetId: "a-a-019", channelId: steam.id, dueDate: at(b.now, 5, 17), status: "in_progress" as const, approvalStatus: "revision" as const },
    { id: "a-dl-005", dealId: hyperion.id, title: "Peripheral reveal stream", channelId: tw.id, dueDate: at(b.now, 6, 17), status: "pending" as const, approvalStatus: "pending" as const },
  ].forEach((deliverable) => push(b.state.deliverables, deliverable));

  push(b.state.contracts, { id: "a-c-001", dealId: razer.id, templateId: "sponsorship", status: "signed", signedAt: at(b.now, -36, 11), signerName: "Jordan Blake" });
  push(b.state.contracts, { id: "a-c-002", dealId: indie.id, templateId: "ugc_usage", status: "signed", signedAt: at(b.now, -18, 14), signerName: "Marta Silva" });
  push(b.state.contracts, { id: "a-c-003", dealId: hyperion.id, templateId: "sponsorship", status: "signed", signedAt: at(b.now, -12, 10), signerName: "Lee Chen" });
  push(b.state.contracts, { id: "a-c-004", dealId: nebula.id, templateId: "sponsorship", status: "draft", signedAt: null });

  push(b.state.invoices, makeInvoice("a-i-001", razer.id, { number: "PW-2026-031", amountMinor: 350000, status: "paid", issueDate: at(b.now, -23, 9), dueDate: at(b.now, -9, 9), paidAt: at(b.now, 0, 10) }));
  push(b.state.invoices, makeInvoice("a-i-002", indie.id, { number: "PW-2026-032", amountMinor: 250000, status: "sent", issueDate: at(b.now, 0, 9), dueDate: at(b.now, 12, 9), paymentMethod: "Wire transfer" }));
  push(b.state.invoices, makeInvoice("a-i-003", hyperion.id, { number: "PW-2026-033", amountMinor: 200000, status: "draft", issueDate: at(b.now, 0, 9), dueDate: at(b.now, 21, 9) }));

  push(b.state.revenue, makeRevenue(ws.id, "a-r-001", {
    source: "membership", channelId: tw.id, grossMinor: 330000, platformFeeMinor: 20000,
    occurredAt: monthFirst(b.now, 0, 9), label: "Twitch subscriptions", payoutStatus: "scheduled", payoutDate: at(b.now, 14, 12),
  }));
  push(b.state.revenue, makeRevenue(ws.id, "a-r-002", {
    source: "other", channelId: tw.id, grossMinor: 140000, platformFeeMinor: 15000,
    occurredAt: monthFirst(b.now, 0, 9), label: "Tips & donations", payoutStatus: "paid", payoutDate: at(b.now, -1, 12),
  }));
  push(b.state.revenue, makeRevenue(ws.id, "a-r-003", {
    source: "sponsorship", dealId: razer.id, invoiceId: "a-i-001", grossMinor: 350000,
    occurredAt: at(b.now, 0, 10), label: "Razer — boss-rush takeover", payoutStatus: "paid", payoutDate: at(b.now, 0, 10),
  }));
  push(b.state.revenue, makeRevenue(ws.id, "a-r-004", {
    source: "merch", channelId: steam.id, grossMinor: 145000, occurredAt: monthFirst(b.now, 0, 11),
    label: "Northlight store — capsule drop", payoutStatus: "pending", payoutDate: null,
  }));
  const ariaHistory = [
    { source: "membership" as const, gross: 318000, fee: 19000, day: 9, label: "Twitch subscriptions" },
    { source: "sponsorship" as const, gross: 300000, fee: 0, day: 14, label: "Hyperion — pilot stream" },
    { source: "merch" as const, gross: 132000, fee: 0, day: 18, label: "Northlight store" },
    { source: "membership" as const, gross: 305000, fee: 18000, day: 11, label: "Twitch subscriptions" },
    { source: "other" as const, gross: 128000, fee: 13000, day: 20, label: "Tips & donations" },
  ];
  ariaHistory.forEach((item, i) => {
    const offset = i < 3 ? -1 : -2;
    push(b.state.revenue, makeRevenue(ws.id, `a-r-h${i + 1}`, {
      source: item.source, grossMinor: item.gross, platformFeeMinor: item.fee,
      occurredAt: monthDay(b.now, offset, item.day, 10), label: item.label,
      payoutStatus: "paid", payoutDate: monthDay(b.now, offset, item.day + 5, 10),
    }));
  });

  const claim1: Claim = {
    id: "a-cl-001",
    workspaceId: ws.id,
    platform: "youtube",
    assetId: "a-a-011",
    externalId: "DMCA-PW-4471",
    claimType: "dmca",
    claimant: "Retro Soundtracks Ltd",
    description:
      "DMCA claim on “Boss fight — first try”. Claimant says the clip contains 18 seconds of a track from their catalog. The stream used the Soundtrack Pro catalog; the license covers Twitch and YouTube, but the specific track attribution needs review.",
    amountWithheldMinor: 8400,
    receivedAt: at(b.now, -4, 8),
    responseDeadline: at(b.now, 9, 17),
    status: "open",
    notes: "Attach the Soundtrack Pro license and the VOD timestamp. Check whether the track is in the catalog exclusion list.",
  };
  const claim2: Claim = {
    id: "a-cl-002",
    workspaceId: ws.id,
    platform: "twitch",
    assetId: "a-a-004",
    externalId: "TW-MUTE-1190",
    claimType: "takedown",
    claimant: "Twitch Audio Recognition",
    description:
      "A 2-minute segment of the VOD “First look: Ashen Vale” was muted by audio recognition. No strike was issued and no revenue was withheld. The segment has been replaced in the highlight edit.",
    amountWithheldMinor: 0,
    receivedAt: at(b.now, -18, 8),
    responseDeadline: at(b.now, -5, 17),
    status: "resolved",
    notes: "Resolved by trimming the muted segment. No further action.",
  };
  [claim1, claim2].forEach((claim) => push(b.state.claims, claim));

  push(b.state.claimEvidence, { id: "a-ce-001", claimId: claim1.id, licenseId: "a-l-001", kind: "license", label: "Soundtrack Pro — stream & VOD license", note: "Covers Twitch and YouTube; check track-level exclusions." });
  push(b.state.claimEvidence, { id: "a-ce-002", claimId: claim1.id, licenseId: null, kind: "timestamp", label: "VOD timestamp 01:42:18", note: "Shows the licensed track playing during the segment." });
  push(b.state.claimEvidence, { id: "a-ce-003", claimId: claim2.id, licenseId: "a-l-002", kind: "license", label: "Soundtrack Pro — stream & VOD license" });
  push(b.state.claimEvidence, { id: "a-ce-004", claimId: claim2.id, licenseId: null, kind: "timestamp", label: "VOD timestamp 00:38:10" });
  push(b.state.claimPackets, { id: "a-cp-001", claimId: claim2.id, generatedAt: at(b.now, -10, 11), fileUrl: "/samples/sample-clip.mp4", statement: "The muted segment was removed from the published VOD. The underlying music is covered by our Soundtrack Pro license." });

  push(b.state.tasks, { id: "a-t-001", workspaceId: ws.id, type: "deliverable", title: "Finalize Northlight trailer for IndiePub", dueAt: at(b.now, 2, 17), status: "open", linkedEntityType: "deal", linkedEntityId: indie.id, severity: "critical" });
  push(b.state.tasks, { id: "a-t-002", workspaceId: ws.id, type: "custom", title: "Submit Steam Next Fest demo build", dueAt: at(b.now, 10, 17), status: "open", severity: "warning" });

  [
    { id: "a-cal-001", title: "Northlight dev stream", format: "Stream", at: at(b.now, 1, 19), channelId: tw.id, status: "scheduled" as const },
    { id: "a-cal-002", title: "Boss rush + community challenge", format: "Stream", at: at(b.now, 3, 19), channelId: tw.id, status: "scheduled" as const },
    { id: "a-cal-003", title: "Hyperion reveal stream", format: "Sponsored stream", at: at(b.now, 5, 19), channelId: tw.id, status: "scheduled" as const },
    { id: "a-cal-004", title: "Northlight launch trailer", format: "Trailer", at: at(b.now, 10, 15), channelId: yt.id, status: "scheduled" as const },
    { id: "a-cal-005", title: "Steam Next Fest begins", format: "Milestone", at: at(b.now, 45, 10), channelId: steam.id, status: "scheduled" as const },
    { id: "a-cal-006", title: "Capsule art revision due", format: "Deliverable", at: at(b.now, 5, 12), channelId: steam.id, status: "draft" as const },
    { id: "a-cal-007", title: "Community game night", format: "Stream", at: at(b.now, 8, 20), channelId: tw.id, status: "scheduled" as const },
    { id: "a-cal-008", title: "Boss fight — first try", format: "Short", at: at(b.now, -2, 21), channelId: yt.id, status: "published" as const, assetId: "a-a-011" },
  ].forEach((item) => push(b.state.calendar, makeCalendar(ws.id, item.id, {
    title: item.title, format: item.format, scheduledAt: item.at, channelId: item.channelId,
    status: item.status, assetId: "assetId" in item ? item.assetId : undefined,
  })));

  push(b.state.ideas, { id: "a-id-001", workspaceId: ws.id, title: "Next Fest press kit refresh", notes: "Capsule art, GIFs, 3-line pitch, dev bio.", source: "Launch checklist", format: "Press kit", status: "planned" });
  push(b.state.ideas, { id: "a-id-002", workspaceId: ws.id, title: "Boss design retrospective", notes: "Devlog video using chat clips.", source: "Stream chat", format: "Devlog", status: "inbox" });

  const job: RepurposeJob = {
    id: "a-job-001",
    workspaceId: ws.id,
    sourceAssetId: "a-a-001",
    sourceTitle: "Northlight — boss rush, no-hit attempt",
    sourceType: "livestream",
    sourceDurationSec: 12300,
    sourceLanguage: "English (UK)",
    status: "exported",
    settings: { ...defaultSettings(ws.brandKit.accentColor, ws.brandKit.font), outputCount: 5, clipLength: "15-30", captionStyle: "Karaoke", platforms: ["youtube_shorts", "tiktok"] },
    stageIndex: 4,
    creditsSpent: 20,
    createdAt: at(b.now, -2, 23),
    completedAt: at(b.now, -1, 1),
    savedAt: at(b.now, -1, 1),
  };
  push(b.state.jobs, job);
  push(b.state.assets, makeAsset(ws.id, "a-a-021", 21, {
    title: "No-hit boss rush — the final phase", type: "clip", parentAssetId: "a-a-001",
    channelId: yt.id, publishedAt: at(b.now, -1, 12), durationSec: 28, width: 1080, height: 1920,
    sizeBytes: 21 * 1024 * 1024, tags: ["repurpose", "clip", "boss"], views30d: 38200,
    engagementRate: 10.4, createdAt: at(b.now, -1, 1),
  }));
  addUsage(b, "a-u-021", "a-a-021", yt.id, at(b.now, -1, 12));
  push(b.state.licenses, makeLicense(b, "a-l-010", "a-a-021", {
    kind: "music", licensor: "Soundtrack Pro", licenseType: "subscription",
    endDate: at(b.now, 27, 12), status: "expiring", sourceLicenseId: "a-l-001",
  }));
  [
    makeOutput(job.id, 0, { title: "The final phase, no-hit", assetId: "a-a-021", startSec: 11040, endSec: 11068, score: 94, hook: "One hit and the run is over.", captionText: "Final phase. No hits. Chat went completely silent. This is the run.", status: "approved", scheduled: true, platformCopy: { youtube_shorts: "No-hit final phase. Chat went silent. #northlight", tiktok: "The no-hit run finale #indiegame #bossfight" } }),
    makeOutput(job.id, 1, { title: "Chat called the dodge", startSec: 9320, endSec: 9338, score: 88, hook: "Chat called it before it happened.", captionText: "I said I'd dodge left. Chat said right. Chat was right.", status: "approved", platformCopy: { youtube_shorts: "Chat predicted the dodge #streamer", tiktok: "Chat is always right #twitch" } }),
    makeOutput(job.id, 2, { title: "Three attempts, one hit", startSec: 7120, endSec: 7152, score: 83, hook: "Three attempts. One hit total.", captionText: "This is what 40 hours of practice looks like compressed into 30 seconds.", status: "approved", platformCopy: { youtube_shorts: "40 hours of practice in 30 seconds #bossfight", tiktok: "The grind pays off #gaming" } }),
    makeOutput(job.id, 3, { title: "The run-killing mistake", startSec: 12100, endSec: 12130, score: 79, hook: "This is where the first run ended.", captionText: "One frame late on the parry. That's all it takes.", status: "pending", platformCopy: { youtube_shorts: "One frame late #northlight" } }),
    makeOutput(job.id, 4, { title: "Victory screen, no commentary", startSec: 12250, endSec: 12278, score: 74, hook: "Just the victory screen.", captionText: "No commentary. Just the moment.", status: "pending", platformCopy: { youtube_shorts: "The victory screen #indiegame" } }),
  ].forEach((output) => push(b.state.outputs, output));

  push(b.state.calendar, makeCalendar(ws.id, "a-cal-009", { title: "The final phase, no-hit", format: "Short", scheduledAt: at(b.now, 2, 18), channelId: yt.id, status: "scheduled", repurposeJobId: job.id, assetId: "a-a-021", platform: "youtube" }));

  activity(b, ws.id, "Razer invoice marked paid — $3,500", at(b.now, 0, 10), "invoice_paid", razer.id);
  activity(b, ws.id, "IndiePub contract signed", at(b.now, -18, 14), "contract_signed", indie.id);
  activity(b, ws.id, "DMCA claim received on YouTube clip", at(b.now, -4, 8), "claim_received", undefined, claim1.id);
  activity(b, ws.id, "Twitch mute claim resolved", at(b.now, -10, 11), "claim_resolved", undefined, claim2.id);
  activity(b, ws.id, "Repurpose job completed — 5 clips", at(b.now, -1, 1), "job_completed");

  seedLinks(b, ws.id, "a", [
    { title: "Watch live on Twitch", url: "https://www.twitch.tv/pixelwitch", description: "Cozy chaos, boss fights, indie games", platform: "twitch", clickCount: 342 },
    { title: "YouTube", url: "https://www.youtube.com/@pixelwitch", description: "VODs and highlights", platform: "youtube", clickCount: 129 },
    { title: "Wishlist Northlight on Steam", url: "https://store.steampowered.com/search/?term=Northlight", description: "Our indie game — wishlist it", platform: "steam", clickCount: 76 },
  ]);

  autoLicenses(b, ws.id, "a");
}

export function buildInitialState(): AppState {
  const now = new Date();
  const state: AppState = {
    version: STATE_VERSION,
    activeWorkspaceId: "ws-maya",
    workspaces: [],
    users: [],
    channels: [],
    metrics: [],
    assets: [],
    licenses: [],
    usages: [],
    claims: [],
    claimEvidence: [],
    claimPackets: [],
    deals: [],
    deliverables: [],
    contracts: [],
    invoices: [],
    revenue: [],
    tasks: [],
    ideas: [],
    calendar: [],
    jobs: [],
    outputs: [],
    activities: [],
    links: [],
  };
  const builder: Builder = { now, state };
  buildMaya(builder);
  buildDiego(builder);
  buildAria(builder);
  state.activities.sort((a, b) => (a.at < b.at ? 1 : -1));
  return state;
}

export const DEMO_SEED_NOTE = `Seed dates are generated relative to the day the demo is first loaded. Reset demo data regenerates the same structure around the current date.`;

export type SeedWorkspaceId = "ws-maya" | "ws-diego" | "ws-aria";
