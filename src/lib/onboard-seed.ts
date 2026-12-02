import { format, startOfDay, subDays } from "date-fns";
import { DEAL_STAGES, PLATFORMS } from "./domain";
import { newId } from "./utils";
import type {
  AppState,
  Asset,
  CalendarItem,
  Channel,
  Claim,
  CreatorType,
  Deal,
  License,
  MetricDaily,
  RepurposeJob,
  RepurposeOutput,
  RevenueEntry,
  Workspace,
} from "./types";

export interface StarterChannelInput {
  platform: Channel["platform"];
  handle: string;
  displayName: string;
  followerCount: number;
}

export interface StarterInput {
  name: string;
  creatorType: CreatorType;
  presetLabel: string;
  currency: string;
  timezone: string;
  channels: StarterChannelInput[];
  loadDemoData: boolean;
}

export interface StarterBundle {
  workspace: Workspace;
  user: AppState["users"][number];
  channels: Channel[];
  metrics: MetricDaily[];
  assets: Asset[];
  licenses: License[];
  usages: AppState["usages"];
  claims: Claim[];
  claimEvidence: AppState["claimEvidence"];
  claimPackets: AppState["claimPackets"];
  deals: Deal[];
  deliverables: AppState["deliverables"];
  contracts: AppState["contracts"];
  invoices: AppState["invoices"];
  revenue: RevenueEntry[];
  tasks: AppState["tasks"];
  ideas: AppState["ideas"];
  calendar: CalendarItem[];
  jobs: RepurposeJob[];
  outputs: RepurposeOutput[];
  activities: AppState["activities"];
}

const ACCENTS: Record<CreatorType, string> = {
  video: "#4F46E5",
  newsletter: "#059669",
  podcast: "#7C3AED",
  streaming: "#0284C7",
  gamedev: "#D97706",
  social: "#BE123C",
};

const CONTENT_TITLES: Record<CreatorType, string[]> = {
  video: [
    "Welcome to the channel — 2027 plans",
    "My everyday carry (2026 edition)",
    "The gear I actually use",
    "Studio tour: a small space setup",
  ],
  newsletter: [
    "Issue #01 — What this letter is for",
    "The three numbers I track every month",
    "A simple system for irregular income",
    "Reader Q&A: your money questions",
  ],
  podcast: [
    "Ep. 01 — Why we're here",
    "Ep. 02 — The boring path to freedom",
    "Ep. 03 — A guest with a contrarian take",
    "Ep. 04 — Listener questions",
  ],
  streaming: [
    "First stream — the plan",
    "Boss rush: no-hit attempt",
    "Community game night",
    "Devlog: building the demo",
  ],
  gamedev: [
    "Devlog 01 — the pitch",
    "Combat prototype breakdown",
    "Steam page reveal",
    "Press kit: first look",
  ],
  social: [
    "Portfolio drop — 2027",
    "Carousel: five layout rules",
    "Reel: my design process",
    "Brand kit refresh",
  ],
};

const FORMATS: Record<CreatorType, string[]> = {
  video: ["Long-form", "Short", "Long-form", "Short"],
  newsletter: ["Newsletter", "Newsletter", "Social", "Social"],
  podcast: ["Podcast", "Podcast", "Audiogram", "Audiogram"],
  streaming: ["Stream", "Short", "Stream", "Devlog"],
  gamedev: ["Devlog", "Devlog", "Milestone", "Press kit"],
  social: ["Carousel", "Carousel", "Reel", "Brand"],
};

const ASSET_TYPES: Record<CreatorType, Asset["type"][]> = {
  video: ["video", "video", "clip", "thumbnail"],
  newsletter: ["doc", "doc", "image", "image"],
  podcast: ["audio", "audio", "clip", "image"],
  streaming: ["video", "clip", "clip", "image"],
  gamedev: ["video", "image", "image", "doc"],
  social: ["image", "clip", "clip", "doc"],
};

function at(base: Date, days: number, hour = 10, minute = 0) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function historyMonth(base: Date, offset: number, day: number) {
  return new Date(base.getFullYear(), base.getMonth() + offset, day, 10, 0, 0, 0).toISOString();
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildStarterWorkspace(input: StarterInput): StarterBundle {
  const now = new Date();
  const workspaceId = newId("ws");
  const ownerId = newId("user");
  const accent = ACCENTS[input.creatorType];
  const workspace: Workspace = {
    id: workspaceId,
    ownerId,
    name: input.name.trim() || "New workspace",
    creatorType: input.creatorType,
    currency: input.currency || "USD",
    timezone: input.timezone || "America/Los_Angeles",
    createdAt: now.toISOString(),
    tagline: `${input.presetLabel || "Creator"} workspace`,
    demoLoaded: input.loadDemoData,
    sponsorHandle: "syedsenterprises",
    brandKit: {
      accentColor: accent,
      font: "Inter",
      logoText: (input.name || "CH")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase(),
    },
    presetLabel: input.presetLabel,
  };

  const user: StarterBundle["user"] = {
    id: ownerId,
    name: input.name.trim() || "New creator",
    email: "you@creatorhub.demo",
    avatarUrl: "/placeholders/gradient-6.svg",
    role: "Creator",
  };

  const channels: Channel[] = input.channels.map((channel, index) => ({
    id: `${workspaceId}-ch-${index + 1}`,
    workspaceId,
    platform: channel.platform,
    handle: channel.handle,
    displayName: channel.displayName,
    avatarUrl: `/placeholders/gradient-${(index % 8) + 1}.svg`,
    followerCount: channel.followerCount,
    followerLabel: PLATFORMS[channel.platform].followerLabel,
    color: PLATFORMS[channel.platform].color,
    status: "mock_connected",
    lastSyncedAt: now.toISOString(),
    revision30d: Number((1.8 + index * 1.4).toFixed(1)),
  }));

  const bundle: StarterBundle = {
    workspace,
    user,
    channels,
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
  };

  if (!input.loadDemoData) return bundle;

  // Metrics — 90 days per connected channel.
  const weekday = [0.84, 1.0, 1.05, 1.02, 0.98, 0.88, 0.78];
  channels.forEach((channel, index) => {
    const rand = rng(4400 + index * 91);
    const baseViews = Math.round(channel.followerCount * 0.11 + 320);
    for (let i = 89; i >= 0; i--) {
      const day = startOfDay(subDays(now, i));
      const views = Math.round(
        baseViews * weekday[day.getDay()] * (1 + (89 - i) * 0.001) * (0.9 + rand() * 0.2),
      );
      bundle.metrics.push({
        id: `${channel.id}-${format(day, "yyyyMMdd")}`,
        channelId: channel.id,
        date: day.toISOString(),
        views,
        watchMinutes: Math.round(views * (2.2 + index * 0.6)),
        followers:
          i === 0
            ? channel.followerCount
            : Math.round(channel.followerCount * (1 - channel.revision30d / 100 * (i / 30))),
        engagementRate: Number((4.5 + index * 0.8 + rand()).toFixed(2)),
        publishedCount: day.getDay() === 2 || day.getDay() === 5 ? 1 : 0,
      });
    }
  });

  const firstChannel = channels[0];
  const secondChannel = channels[1] ?? channels[0];
  const titles = CONTENT_TITLES[input.creatorType];
  const types = ASSET_TYPES[input.creatorType];

  titles.forEach((title, index) => {
    const id = `${workspaceId}-a-${index + 1}`;
    const type = types[index];
    const channel = index % 2 === 0 ? firstChannel : secondChannel;
    const days = [-4, -11, -18, -27][index] ?? -10;
    bundle.assets.push({
      id,
      workspaceId,
      title,
      type,
      status: "ready",
      thumbnailUrl: `/placeholders/gradient-${(index % 8) + 1}.svg`,
      durationSec: type === "video" || type === "audio" ? 720 + index * 180 : undefined,
      width: type === "image" || type === "thumbnail" ? 1600 : 1080,
      height: type === "image" || type === "thumbnail" ? 900 : 1920,
      sizeBytes: 24 * 1024 * 1024 + index * 3 * 1024 * 1024,
      tags: [input.creatorType, index === 0 ? "launch" : "content"],
      channelId: channel?.id,
      publishedAt: at(now, days, 9),
      views30d: Math.round((channel?.followerCount ?? 5000) * (0.35 - index * 0.05)),
      engagementRate: 6.2 - index * 0.4,
      createdAt: at(now, days - 2, 14),
    });
    if (channel && days > -30) {
      bundle.usages.push({
        id: `${workspaceId}-u-${index + 1}`,
        assetId: id,
        channelId: channel.id,
        usageType: "published",
        territory: "Worldwide",
        startDate: at(now, days, 9),
        endDate: null,
        status: "active",
      });
    }
  });

  // Actionable assets: an expiring music license and a missing image license.
  bundle.assets.push({
    id: `${workspaceId}-a-5`,
    workspaceId,
    title: "B-roll & music bed pack",
    type: "video",
    status: "ready",
    thumbnailUrl: "/placeholders/gradient-7.svg",
    durationSec: 240,
    width: 1920,
    height: 1080,
    sizeBytes: 88 * 1024 * 1024,
    tags: ["b-roll", "music"],
    createdAt: at(now, -32, 14),
  });
  bundle.assets.push({
    id: `${workspaceId}-a-6`,
    workspaceId,
    title: "Launch thumbnail — v1",
    type: "thumbnail",
    status: "ready",
    thumbnailUrl: "/placeholders/gradient-8.svg",
    width: 1280,
    height: 720,
    sizeBytes: 1.2 * 1024 * 1024,
    tags: ["thumbnail", "launch"],
    channelId: firstChannel?.id,
    publishedAt: at(now, -4, 9),
    createdAt: at(now, -5, 14),
  });
  if (firstChannel) {
    bundle.usages.push({
      id: `${workspaceId}-u-6`,
      assetId: `${workspaceId}-a-6`,
      channelId: firstChannel.id,
      usageType: "published",
      territory: "Worldwide",
      startDate: at(now, -4, 9),
      endDate: null,
      status: "active",
    });
  }

  bundle.licenses.push({
    id: `${workspaceId}-l-1`,
    assetId: `${workspaceId}-a-5`,
    kind: "music",
    licensor: "Tracksmith",
    licenseType: "subscription",
    scopePlatforms: ["youtube", "tiktok", "instagram"],
    scopeTerritory: ["Worldwide"],
    monetizationAllowed: true,
    startDate: at(now, -120, 9),
    endDate: at(now, 21, 12),
    proofFileUrl: "/placeholders/gradient-5.svg",
    status: "expiring",
    note: "Annual plan. Renews automatically unless cancelled.",
  });
  bundle.licenses.push({
    id: `${workspaceId}-l-2`,
    assetId: `${workspaceId}-a-6`,
    kind: "font",
    licensor: "Type Foundry",
    licenseType: "one_time",
    scopePlatforms: ["youtube", "instagram"],
    scopeTerritory: ["Worldwide"],
    monetizationAllowed: true,
    startDate: at(now, -60, 9),
    endDate: null,
    status: "missing",
    note: "Font used in the launch thumbnail has no proof on file.",
  });
  [1, 2, 3, 4].forEach((n) => {
    bundle.licenses.push({
      id: `${workspaceId}-l-${n + 2}`,
      assetId: `${workspaceId}-a-${n}`,
      kind: "music",
      licensor: "Original work",
      licenseType: "owned",
      scopePlatforms: ["youtube", "tiktok", "instagram", "spotify"],
      scopeTerritory: ["Worldwide"],
      monetizationAllowed: true,
      startDate: at(now, -180, 9),
      endDate: null,
      proofFileUrl: "/placeholders/gradient-2.svg",
      status: "active",
    });
  });

  const stagePaid = DEAL_STAGES.find((stage) => stage.id === "paid")!;
  const stageContracted = DEAL_STAGES.find((stage) => stage.id === "contracted")!;
  const brandNames = ["Northstar", "Acme Gear", "Brightline", "Signal Co"];
  const deals: Deal[] = brandNames.map((brand, index) => {
    const stage = ["paid", "contracted", "negotiating", "lead"][index] as Deal["stage"];
    return {
      id: `${workspaceId}-d-${index + 1}`,
      workspaceId,
      brandName: brand,
      contactName: ["Riley Chen", "Sam Patel", "Jo Rivera", "Alex Kim"][index],
      contactEmail: `hello@${brand.toLowerCase().replace(/\s+/g, "")}.example`,
      stage,
      valueMinor: [180000, 120000, 90000, 65000][index],
      currency: "USD",
      probability:
        stage === "paid"
          ? stagePaid.probability
          : stage === "contracted"
            ? stageContracted.probability
            : DEAL_STAGES.find((item) => item.id === stage)?.probability ?? 20,
      source: index < 2 ? "Inbound" : "Outbound",
      exclusivity: "Category exclusive — 30 days",
      usageRightsSummary: "One sponsored piece + two social cutdowns, 6 months, worldwide.",
      startDate: at(now, -40 + index * 7, 9),
      dueDate: at(now, index === 0 ? -6 : index === 1 ? 2 : 20 + index * 4, 17),
      notes: index === 0 ? "Paid on time. Good candidate for a renewal." : "Demo deal created with the workspace.",
      ownerId,
      logoColor: ["#4F46E5", "#059669", "#0284C7", "#D97706"][index],
      createdAt: at(now, -45 + index * 7, 10),
    };
  });
  bundle.deals.push(...deals);
  const [paidDeal, contractedDeal] = deals;

  bundle.invoices.push({
    id: `${workspaceId}-i-1`,
    dealId: paidDeal.id,
    number: "INV-2027-001",
    amountMinor: 180000,
    taxMinor: 0,
    currency: "USD",
    issueDate: at(now, -24, 9),
    dueDate: at(now, -10, 9),
    paidAt: at(now, 0, 9),
    status: "paid",
    paymentMethod: "ACH transfer",
  });
  bundle.invoices.push({
    id: `${workspaceId}-i-2`,
    dealId: contractedDeal.id,
    number: "INV-2027-002",
    amountMinor: 120000,
    taxMinor: 0,
    currency: "USD",
    issueDate: at(now, -16, 9),
    dueDate: at(now, -3, 9),
    paidAt: null,
    status: "sent",
    paymentMethod: "Bank transfer",
  });
  bundle.contracts.push({
    id: `${workspaceId}-c-1`,
    dealId: paidDeal.id,
    templateId: "sponsorship",
    status: "signed",
    signedAt: at(now, -30, 12),
    signerName: paidDeal.contactName,
  });
  bundle.contracts.push({
    id: `${workspaceId}-c-2`,
    dealId: contractedDeal.id,
    templateId: "sponsorship",
    status: "sent",
    signedAt: null,
  });
  bundle.deliverables.push({
    id: `${workspaceId}-dl-1`,
    dealId: paidDeal.id,
    title: `${paidDeal.brandName} — launch feature`,
    assetId: `${workspaceId}-a-2`,
    channelId: firstChannel?.id,
    dueDate: at(now, -8, 17),
    status: "delivered",
    approvalStatus: "approved",
    publishedUrl: "https://example.com/published/launch-feature",
  });
  bundle.deliverables.push({
    id: `${workspaceId}-dl-2`,
    dealId: contractedDeal.id,
    title: `${contractedDeal.brandName} — sponsored piece`,
    assetId: `${workspaceId}-a-1`,
    channelId: firstChannel?.id,
    dueDate: at(now, 2, 17),
    status: "in_progress",
    approvalStatus: "pending",
  });

  bundle.revenue.push({
    id: `${workspaceId}-r-1`,
    workspaceId,
    channelId: firstChannel?.id,
    source: "ads",
    grossMinor: 240000,
    platformFeeMinor: 24000,
    processingFeeMinor: 0,
    netMinor: 216000,
    currency: "USD",
    fxRateToUsd: 1,
    occurredAt: at(now, 0, 9),
    label: "Ad revenue — current period",
    payoutStatus: "scheduled",
    payoutDate: at(now, 10, 12),
  });
  bundle.revenue.push({
    id: `${workspaceId}-r-2`,
    workspaceId,
    dealId: paidDeal.id,
    invoiceId: `${workspaceId}-i-1`,
    source: "sponsorship",
    grossMinor: 180000,
    platformFeeMinor: 0,
    processingFeeMinor: 0,
    netMinor: 180000,
    currency: "USD",
    fxRateToUsd: 1,
    occurredAt: at(now, 0, 9),
    label: `${paidDeal.brandName} — launch feature`,
    payoutStatus: "paid",
    payoutDate: at(now, 0, 9),
  });
  bundle.revenue.push({
    id: `${workspaceId}-r-3`,
    workspaceId,
    channelId: secondChannel?.id,
    source: "affiliate",
    grossMinor: 30000,
    platformFeeMinor: 0,
    processingFeeMinor: 0,
    netMinor: 30000,
    currency: "USD",
    fxRateToUsd: 1,
    occurredAt: at(now, 0, 10),
    label: "Affiliate links",
    payoutStatus: "pending",
    payoutDate: null,
  });
  bundle.revenue.push({
    id: `${workspaceId}-r-4`,
    workspaceId,
    channelId: firstChannel?.id,
    source: "ads",
    grossMinor: 198000,
    platformFeeMinor: 20000,
    processingFeeMinor: 0,
    netMinor: 178000,
    currency: "USD",
    fxRateToUsd: 1,
    occurredAt: historyMonth(now, -1, 6),
    label: "Ad revenue — previous period",
    payoutStatus: "paid",
    payoutDate: historyMonth(now, -1, 9),
  });

  const claim: Claim = {
    id: `${workspaceId}-cl-1`,
    workspaceId,
    platform: firstChannel?.platform ?? "youtube",
    assetId: `${workspaceId}-a-1`,
    externalId: "CID-DEMO-001",
    claimType: "content_id",
    claimant: "Cleartone Music",
    description:
      "A short music cue in the launch feature was matched by Content ID. The track is covered by the workspace music license; attach the proof and request release.",
    amountWithheldMinor: 0,
    receivedAt: at(now, -1, 8),
    responseDeadline: at(now, 6, 17),
    status: "open",
    notes: "Use the Tracksmith license as evidence. Check the track-level exclusion list first.",
  };
  bundle.claims.push(claim);
  bundle.claimEvidence.push({
    id: `${workspaceId}-ce-1`,
    claimId: claim.id,
    licenseId: `${workspaceId}-l-3`,
    kind: "license",
    label: "Original work license",
  });
  bundle.claimEvidence.push({
    id: `${workspaceId}-ce-2`,
    claimId: claim.id,
    licenseId: null,
    kind: "timestamp",
    label: "Publish timestamp",
    note: "Shows the piece was live before the match window.",
  });

  bundle.tasks.push({
    id: `${workspaceId}-t-1`,
    workspaceId,
    type: "deliverable",
    title: `Finish ${contractedDeal.brandName} deliverable`,
    dueAt: at(now, 2, 17),
    status: "open",
    linkedEntityType: "deal",
    linkedEntityId: contractedDeal.id,
    severity: "warning",
  });
  bundle.tasks.push({
    id: `${workspaceId}-t-2`,
    workspaceId,
    type: "custom",
    title: "Add payment details for payouts",
    dueAt: at(now, 5, 17),
    status: "open",
    severity: "info",
  });

  const calSeeds: { title: string; format: string; days: number; hour: number; channel: Channel | undefined }[] = [
    { title: titles[0], format: FORMATS[input.creatorType][0], days: 1, hour: 9, channel: firstChannel },
    { title: "Behind the scenes", format: "Short", days: 3, hour: 18, channel: secondChannel },
    { title: "Community Q&A", format: "Live", days: 6, hour: 17, channel: firstChannel },
    { title: titles[2], format: FORMATS[input.creatorType][2], days: 9, hour: 10, channel: secondChannel },
    { title: "Monthly recap", format: "Newsletter", days: 12, hour: 9, channel: firstChannel },
    { title: "Planning + research block", format: "Admin", days: 2, hour: 14, channel: undefined },
  ];
  calSeeds.forEach((seed, index) => {
    bundle.calendar.push({
      id: `${workspaceId}-cal-${index + 1}`,
      workspaceId,
      channelId: seed.channel?.id,
      title: seed.title,
      format: seed.format,
      scheduledAt: at(now, seed.days, seed.hour),
      status: "scheduled",
    });
  });

  bundle.ideas.push({
    id: `${workspaceId}-idea-1`,
    workspaceId,
    title: "What should the first sponsored series look like?",
    notes: "Three-part arc with a clear through-line.",
    source: "Inbox",
    format: FORMATS[input.creatorType][0],
    status: "inbox",
  });
  bundle.ideas.push({
    id: `${workspaceId}-idea-2`,
    workspaceId,
    title: "Repurpose the launch piece into 5 clips",
    notes: "Run it through Repurpose Studio.",
    source: "Calendar",
    format: "Short",
    status: "planned",
  });

  const job: RepurposeJob = {
    id: `${workspaceId}-job-1`,
    workspaceId,
    sourceAssetId: `${workspaceId}-a-1`,
    sourceTitle: titles[0],
    sourceType: "long_video",
    sourceDurationSec: 900,
    sourceLanguage: "English",
    status: "review",
    settings: {
      outputCount: 3,
      clipLength: "30-60",
      aspects: ["9:16"],
      captionStyle: "Bold",
      platforms: ["youtube_shorts", "tiktok", "reels"],
      brandColor: accent,
      brandFont: workspace.brandKit.font,
    },
    stageIndex: 3,
    creditsSpent: 12,
    createdAt: at(now, -1, 14),
    completedAt: at(now, -1, 14),
  };
  bundle.jobs.push(job);
  for (let i = 0; i < 3; i++) {
    bundle.outputs.push({
      id: `${job.id}-out-${i + 1}`,
      jobId: job.id,
      assetId: null,
      title: ["The opening hook", "One useful takeaway", "The closing line"][i],
      startSec: 120 + i * 180,
      endSec: 168 + i * 180,
      score: [91, 85, 78][i],
      hook: ["Start here if you're new.", "The one thing to remember.", "The honest close."][i],
      captionText: [
        "Here's the short version of the launch piece — what this channel is for and what comes next.",
        "If you only take one thing from this, make it this. It changes how the rest of the plan works.",
        "That's the plan. No hype, no shortcuts — just the next twelve months, documented.",
      ][i],
      platformCopy: {
        youtube_shorts: "The short version. #creator",
        tiktok: "The honest version #creatorlife",
        reels: "Start here. #newchannel",
      },
      status: i === 0 ? "approved" : "pending",
      thumbnailUrl: `/placeholders/gradient-${i + 3}.svg`,
    });
  }

  bundle.activities.push(
    {
      id: `${workspaceId}-act-1`,
      workspaceId,
      dealId: paidDeal.id,
      type: "invoice_paid",
      message: `${paidDeal.brandName} invoice marked paid`,
      at: at(now, 0, 9),
    },
    {
      id: `${workspaceId}-act-2`,
      workspaceId,
      claimId: claim.id,
      type: "claim_received",
      message: "Content ID claim received",
      at: at(now, -1, 8),
    },
    {
      id: `${workspaceId}-act-3`,
      workspaceId,
      type: "workspace_created",
      message: "Workspace created from onboarding",
      at: now.toISOString(),
    },
  );

  return bundle;
}
