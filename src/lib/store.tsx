"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { addDays, set } from "date-fns";
import { buildInitialState, STATE_VERSION } from "./seed";
import { buildStarterWorkspace, type StarterBundle, type StarterInput } from "./onboard-seed";
import {
  isValidHttpUrl,
  MAX_BACKUP_BYTES,
  sanitizeCollections,
  sanitizeEmail,
} from "./backup-validation";
import { scopeState, type Scope } from "./metrics";
import { computeLicenseStatus, PLATFORMS } from "./domain";
import { newId } from "./utils";
import type {
  AppState,
  Asset,
  CalendarItem,
  Channel,
  ClaimStatus,
  Contract,
  Deal,
  DealStage,
  Deliverable,
  Invoice,
  License,
  LinkCard,
  Platform,
  RepurposeJob,
  RepurposeOutput,
  RepurposeSettings,
  RevenueEntry,
  Workspace,
} from "./types";

const STORAGE_KEY = "creator-hub-demo:v1";

/**
 * Validate and migrate a parsed saved state (localStorage or an imported
 * backup) to the current version. v1 states gain `links: []` and a default
 * `sponsorHandle` per workspace instead of being discarded.
 *
 * Security: every item in every collection is shape-checked by
 * sanitizeCollections (backup-validation.ts). Malformed items are dropped,
 * non-http(s) link URLs are dropped, sponsor handles are validated with a
 * fallback to "syedsenterprises", and every collection is capped — so a
 * crafted backup can no longer brick the app on load (F1), smuggle in
 * data:/javascript: links (F3, F6), divert donations (F4), or flood the
 * app with unbounded data (F2).
 */
export function migrateState(parsed: unknown): AppState | null {
  if (!parsed || typeof parsed !== "object") return null;
  const candidate = parsed as Partial<AppState> & { version?: unknown };
  if (candidate.version !== 1 && candidate.version !== 2) return null;
  const collections = sanitizeCollections(candidate as Record<string, unknown>);
  if (collections.workspaces.length === 0) return null;
  const { workspaces } = collections;
  const activeWorkspaceId =
    typeof candidate.activeWorkspaceId === "string" &&
    workspaces.some((workspace) => workspace.id === candidate.activeWorkspaceId)
      ? candidate.activeWorkspaceId
      : workspaces[0].id;
  return {
    ...collections,
    version: STATE_VERSION,
    activeWorkspaceId,
  };
}

/**
 * Parse an exported backup file and migrate it, or return null when invalid.
 * Files over MAX_BACKUP_BYTES (2 MB) are rejected before parsing (F2).
 */
export function normalizeBackup(raw: string): AppState | null {
  try {
    if (new TextEncoder().encode(raw).length > MAX_BACKUP_BYTES) return null;
    return migrateState(JSON.parse(raw));
  } catch {
    return null;
  }
}

function loadState(): AppState {
  if (typeof window === "undefined") return buildInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const migrated = migrateState(JSON.parse(raw));
      if (migrated) return migrated;
    }
  } catch {
    // Corrupt or unavailable storage — fall back to the deterministic seed.
  }
  return buildInitialState();
}

function appendStarterData(prev: AppState, bundle: StarterBundle, workspace: Workspace, channels: Channel[]): AppState {
  const channelMap = new Map<string, string>();
  bundle.channels.forEach((channel, index) => {
    channelMap.set(channel.id, channels[index]?.id ?? channel.id);
  });
  const mapChannel = (id?: string) => (id ? channelMap.get(id) ?? id : id);

  return {
    ...prev,
    workspaces: prev.workspaces.map((item) =>
      item.id === workspace.id ? { ...item, demoLoaded: true } : item,
    ),
    metrics: [
      ...prev.metrics,
      ...bundle.metrics.map((metric) => ({
        ...metric,
        channelId: mapChannel(metric.channelId)!,
      })),
    ],
    assets: [
      ...prev.assets,
      ...bundle.assets.map((asset) => ({
        ...asset,
        workspaceId: workspace.id,
        channelId: mapChannel(asset.channelId),
      })),
    ],
    licenses: [...prev.licenses, ...bundle.licenses],
    usages: [
      ...prev.usages,
      ...bundle.usages.map((usage) => ({ ...usage, channelId: mapChannel(usage.channelId)! })),
    ],
    claims: [...prev.claims, ...bundle.claims.map((claim) => ({ ...claim, workspaceId: workspace.id }))],
    claimEvidence: [...prev.claimEvidence, ...bundle.claimEvidence],
    claimPackets: [...prev.claimPackets, ...bundle.claimPackets],
    deals: [...prev.deals, ...bundle.deals.map((deal) => ({ ...deal, workspaceId: workspace.id }))],
    deliverables: [
      ...prev.deliverables,
      ...bundle.deliverables.map((deliverable) => ({
        ...deliverable,
        channelId: mapChannel(deliverable.channelId),
      })),
    ],
    contracts: [...prev.contracts, ...bundle.contracts],
    invoices: [...prev.invoices, ...bundle.invoices],
    revenue: [
      ...prev.revenue,
      ...bundle.revenue.map((entry) => ({
        ...entry,
        workspaceId: workspace.id,
        channelId: mapChannel(entry.channelId),
      })),
    ],
    tasks: [...prev.tasks, ...bundle.tasks.map((task) => ({ ...task, workspaceId: workspace.id }))],
    ideas: [...prev.ideas, ...bundle.ideas.map((idea) => ({ ...idea, workspaceId: workspace.id }))],
    calendar: [
      ...prev.calendar,
      ...bundle.calendar.map((item) => ({
        ...item,
        workspaceId: workspace.id,
        channelId: mapChannel(item.channelId),
      })),
    ],
    jobs: [...prev.jobs, ...bundle.jobs.map((job) => ({ ...job, workspaceId: workspace.id }))],
    outputs: [...prev.outputs, ...bundle.outputs],
    activities: [
      ...prev.activities,
      ...bundle.activities.map((event) => ({ ...event, workspaceId: workspace.id })),
    ],
  };
}

interface CreateDealInput {
  brandName: string;
  contactName: string;
  contactEmail: string;
  valueMinor: number;
  stage: DealStage;
  dueDate: string;
  startDate?: string;
  exclusivity?: string;
  usageRightsSummary?: string;
  notes?: string;
}

interface AddAssetInput {
  title: string;
  type: Asset["type"];
  sizeBytes?: number;
  width?: number;
  height?: number;
  durationSec?: number;
  sourceUrl?: string;
  fileUrl?: string;
  tags?: string[];
  notes?: string;
}

interface AddLicenseInput {
  kind: License["kind"];
  licensor: string;
  licenseType: License["licenseType"];
  scopePlatforms: Platform[];
  scopeTerritory: string[];
  monetizationAllowed: boolean;
  startDate: string;
  endDate: string | null;
  proofFileUrl?: string;
  note?: string;
}

interface CreateInvoiceInput {
  amountMinor: number;
  taxMinor: number;
  issueDate: string;
  dueDate: string;
  paymentMethod: string;
}

interface AddLinkInput {
  title: string;
  url: string;
  description?: string;
  platform: Platform;
}

interface CreateJobInput {
  sourceAssetId: string | null;
  sourceTitle: string;
  sourceType: RepurposeJob["sourceType"];
  sourceDurationSec: number;
  sourceLanguage: string;
  sourceUrl?: string;
  settings: RepurposeSettings;
}

interface StoreValue {
  state: AppState;
  workspace: Workspace;
  scope: Scope;
  activeWorkspaceId: string;
  setActiveWorkspace: (id: string) => void;
  resetDemo: () => void;
  updateWorkspace: (patch: Partial<Workspace>) => void;
  updateBrandKit: (patch: Partial<Workspace["brandKit"]>) => void;
  createWorkspaceFromOnboarding: (input: StarterInput) => string;
  loadDemoIntoWorkspace: (workspaceId: string) => void;
  connectChannel: (input: {
    platform: Platform;
    handle: string;
    displayName: string;
    followerCount: number;
  }) => void;
  disconnectChannel: (channelId: string) => void;
  addAsset: (input: AddAssetInput) => string;
  archiveAssets: (assetIds: string[]) => void;
  tagAssets: (assetIds: string[], tag: string) => void;
  addLicense: (assetId: string, input: AddLicenseInput) => void;
  linkAssetToDeal: (assetId: string, dealId: string) => void;
  createDeal: (input: CreateDealInput) => string;
  updateDealStage: (dealId: string, stage: DealStage) => void;
  createInvoice: (dealId: string, input: CreateInvoiceInput) => string;
  sendInvoice: (invoiceId: string) => void;
  markInvoicePaid: (invoiceId: string) => void;
  updateContract: (dealId: string, templateId: string) => void;
  sendContract: (dealId: string) => void;
  signContract: (dealId: string) => void;
  addDeliverable: (dealId: string, input: { title: string; dueDate: string; assetId?: string; channelId?: string }) => void;
  updateDeliverable: (deliverableId: string, patch: Partial<Deliverable>) => void;
  generateClaimPacket: (
    claimId: string,
    evidence: { licenseId?: string | null; kind: "license" | "contract" | "receipt" | "timestamp" | "other"; label: string; note?: string }[],
    statement: string,
  ) => void;
  updateClaimStatus: (claimId: string, status: ClaimStatus) => void;
  updateClaimNotes: (claimId: string, notes: string) => void;
  createJob: (input: CreateJobInput) => string;
  updateJob: (jobId: string, patch: Partial<RepurposeJob>) => void;
  completeJob: (jobId: string) => void;
  updateOutput: (outputId: string, patch: Partial<RepurposeOutput>) => void;
  regenerateOutput: (outputId: string) => void;
  saveOutputsToVault: (jobId: string, outputIds: string[]) => number;
  scheduleOutputs: (jobId: string, outputIds: string[]) => number;
  createCalendarItem: (input: {
    title: string;
    format: string;
    scheduledAt: string;
    channelId?: string;
    assetId?: string;
    status?: CalendarItem["status"];
  }) => string;
  updateCalendarItem: (itemId: string, patch: Partial<CalendarItem>) => void;
  moveCalendarItem: (itemId: string, scheduledAt: string) => void;
  addIdea: (title: string, notes: string, format: string) => void;
  addLink: (input: AddLinkInput) => string;
  updateLink: (linkId: string, patch: Partial<LinkCard>) => void;
  deleteLink: (linkId: string) => void;
  moveLink: (linkId: string, direction: "up" | "down") => void;
  recordLinkClick: (linkId: string) => void;
  replaceState: (next: AppState) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

const OUTPUT_HOOKS = [
  "The moment everything clicks.",
  "This is the part nobody talks about.",
  "Three seconds that change the whole clip.",
  "You only need to remember this.",
  "The honest version, in one take.",
  "A small detail with a big payoff.",
  "This is why the workflow works.",
  "Save this for your next upload.",
  "The easiest fix you're not using.",
  "Here's what I'd do differently.",
];

const OUTPUT_CAPTIONS = [
  "The short version, with the context that actually matters. Full breakdown is linked in the profile.",
  "One useful idea, no filler. Try it on your next piece and see what changes.",
  "The part of the process people skip. It's usually where the good stuff lives.",
  "A quick take from a longer conversation — the nuance is in the source.",
  "This took longer to learn than it should have. Here's the shortcut.",
  "The tool is not the point. The decision behind it is.",
  "A small change, a visible difference. That's the whole trick.",
  "If you only watch one clip from this, make it this one.",
];

function platformToChannelPlatform(platform: string): Platform {
  switch (platform) {
    case "youtube_shorts":
      return "youtube";
    case "tiktok":
      return "tiktok";
    case "reels":
      return "instagram";
    case "linkedin":
      return "other";
    default:
      return "other";
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);

  useEffect(() => {
    setState(loadState());
  }, []);

  useEffect(() => {
    if (!state) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage can be full or blocked; the demo still works in memory.
    }
  }, [state]);

  const setActiveWorkspace = useCallback((id: string) => {
    setState((prev) =>
      prev && prev.workspaces.some((workspace) => workspace.id === id)
        ? { ...prev, activeWorkspaceId: id }
        : prev,
    );
  }, []);

  const resetDemo = useCallback(() => {
    setState(buildInitialState());
  }, []);

  const updateWorkspace = useCallback((patch: Partial<Workspace>) => {
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        workspaces: prev.workspaces.map((workspace) =>
          workspace.id === prev.activeWorkspaceId ? { ...workspace, ...patch } : workspace,
        ),
      };
    });
  }, []);

  const updateBrandKit = useCallback((patch: Partial<Workspace["brandKit"]>) => {
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        workspaces: prev.workspaces.map((workspace) =>
          workspace.id === prev.activeWorkspaceId
            ? { ...workspace, brandKit: { ...workspace.brandKit, ...patch } }
            : workspace,
        ),
      };
    });
  }, []);

  const createWorkspaceFromOnboarding = useCallback((input: StarterInput) => {
    const bundle = buildStarterWorkspace(input);
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        activeWorkspaceId: bundle.workspace.id,
        workspaces: [...prev.workspaces, bundle.workspace],
        users: [...prev.users, bundle.user],
        channels: [...prev.channels, ...bundle.channels],
        metrics: [...prev.metrics, ...bundle.metrics],
        assets: [...prev.assets, ...bundle.assets],
        licenses: [...prev.licenses, ...bundle.licenses],
        usages: [...prev.usages, ...bundle.usages],
        claims: [...prev.claims, ...bundle.claims],
        claimEvidence: [...prev.claimEvidence, ...bundle.claimEvidence],
        claimPackets: [...prev.claimPackets, ...bundle.claimPackets],
        deals: [...prev.deals, ...bundle.deals],
        deliverables: [...prev.deliverables, ...bundle.deliverables],
        contracts: [...prev.contracts, ...bundle.contracts],
        invoices: [...prev.invoices, ...bundle.invoices],
        revenue: [...prev.revenue, ...bundle.revenue],
        tasks: [...prev.tasks, ...bundle.tasks],
        ideas: [...prev.ideas, ...bundle.ideas],
        calendar: [...prev.calendar, ...bundle.calendar],
        jobs: [...prev.jobs, ...bundle.jobs],
        outputs: [...prev.outputs, ...bundle.outputs],
        activities: [...prev.activities, ...bundle.activities],
      };
    });
    return bundle.workspace.id;
  }, []);

  const loadDemoIntoWorkspace = useCallback((workspaceId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const workspace = prev.workspaces.find((item) => item.id === workspaceId);
      if (!workspace) return prev;
      const existingChannels = prev.channels.filter((channel) => channel.workspaceId === workspaceId);
      let inputChannels = existingChannels.map((channel) => ({
        platform: channel.platform,
        handle: channel.handle,
        displayName: channel.displayName,
        followerCount: channel.followerCount,
      }));
      if (!inputChannels.length) {
        const preset = ["youtube", "tiktok", "instagram"] as Platform[];
        inputChannels = preset.slice(0, 2).map((platform, index) => ({
          platform,
          handle: `@yourchannel${index ? "2" : ""}`,
          displayName: `${workspace.name} · ${PLATFORMS[platform].label}`,
          followerCount: 24000 - index * 8000,
        }));
      }
      const bundle = buildStarterWorkspace({
        name: workspace.name,
        creatorType: workspace.creatorType,
        presetLabel: workspace.presetLabel,
        currency: workspace.currency,
        timezone: workspace.timezone,
        channels: inputChannels,
        loadDemoData: true,
      });
      const channels: Channel[] = existingChannels.length
        ? existingChannels
        : bundle.channels.map((channel) => ({ ...channel, workspaceId }));
      const withChannels = existingChannels.length
        ? prev
        : { ...prev, channels: [...prev.channels, ...channels] };
      return appendStarterData(withChannels, bundle, workspace, channels);
    });
  }, []);

  const connectChannel = useCallback(
    (input: { platform: Platform; handle: string; displayName: string; followerCount: number }) => {
      setState((prev) => {
        if (!prev) return prev;
        const wsId = prev.activeWorkspaceId;
        const id = newId("ch");
        const now = new Date();
        const channel: Channel = {
          id,
          workspaceId: wsId,
          platform: input.platform,
          handle: input.handle,
          displayName: input.displayName,
          avatarUrl: "/placeholders/gradient-3.svg",
          followerCount: input.followerCount,
          followerLabel: PLATFORMS[input.platform].followerLabel,
          color: PLATFORMS[input.platform].color,
          status: "mock_connected",
          lastSyncedAt: now.toISOString(),
          revision30d: 2.4,
        };
        const metrics = [] as AppState["metrics"];
        for (let i = 89; i >= 0; i--) {
          const day = new Date(now);
          day.setDate(day.getDate() - i);
          day.setHours(9, 0, 0, 0);
          const views = Math.round(input.followerCount * 0.09 * (0.9 + ((i * 37) % 20) / 100));
          metrics.push({
            id: `${id}-${day.toISOString().slice(0, 10)}`,
            channelId: id,
            date: day.toISOString(),
            views,
            watchMinutes: views * 2.4,
            followers: Math.round(input.followerCount * (1 - 0.024 * (i / 30))),
            engagementRate: 4.8,
            publishedCount: 0,
          });
        }
        return {
          ...prev,
          channels: [...prev.channels, channel],
          metrics: [...prev.metrics, ...metrics],
          activities: [
            {
              id: newId("act"),
              workspaceId: wsId,
              type: "channel_connected",
              message: `${PLATFORMS[input.platform].label} connected (mock)`,
              at: now.toISOString(),
            },
            ...prev.activities,
          ],
        };
      });
    },
    [],
  );

  const disconnectChannel = useCallback((channelId: string) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            channels: prev.channels.map((channel) =>
              channel.id === channelId ? { ...channel, status: "disconnected" } : channel,
            ),
          }
        : prev,
    );
  }, []);

  const addAsset = useCallback((input: AddAssetInput) => {
    const id = newId("asset");
    setState((prev) => {
      if (!prev) return prev;
      const asset: Asset = {
        id,
        workspaceId: prev.activeWorkspaceId,
        title: input.title,
        type: input.type,
        status: "draft",
        thumbnailUrl: `/placeholders/gradient-${(prev.assets.length % 8) + 1}.svg`,
        sizeBytes: input.sizeBytes,
        width: input.width,
        height: input.height,
        durationSec: input.durationSec,
        sourceUrl: input.sourceUrl,
        fileUrl: input.fileUrl,
        tags: input.tags ?? [],
        notes: input.notes,
        createdAt: new Date().toISOString(),
      };
      return { ...prev, assets: [asset, ...prev.assets] };
    });
    return id;
  }, []);

  const archiveAssets = useCallback((assetIds: string[]) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            assets: prev.assets.map((asset) =>
              assetIds.includes(asset.id) ? { ...asset, status: "archived" } : asset,
            ),
          }
        : prev,
    );
  }, []);

  const tagAssets = useCallback((assetIds: string[], tag: string) => {
    const clean = tag.trim();
    if (!clean) return;
    setState((prev) =>
      prev
        ? {
            ...prev,
            assets: prev.assets.map((asset) =>
              assetIds.includes(asset.id) && !asset.tags.includes(clean)
                ? { ...asset, tags: [...asset.tags, clean] }
                : asset,
            ),
          }
        : prev,
    );
  }, []);

  const addLicense = useCallback((assetId: string, input: AddLicenseInput) => {
    setState((prev) => {
      if (!prev) return prev;
      const asset = prev.assets.find((item) => item.id === assetId);
      if (!asset) return prev;
      const id = newId("lic");
      const status = computeLicenseStatus(input.endDate);
      const license: License = {
        id,
        assetId,
        kind: input.kind,
        licensor: input.licensor,
        licenseType: input.licenseType,
        scopePlatforms: input.scopePlatforms,
        scopeTerritory: input.scopeTerritory,
        monetizationAllowed: input.monetizationAllowed,
        startDate: input.startDate,
        endDate: input.endDate,
        proofFileUrl: input.proofFileUrl ?? "/placeholders/gradient-2.svg",
        status,
        note: input.note,
      };
      return {
        ...prev,
        licenses: [
          ...prev.licenses.filter((item) => !(item.assetId === assetId && item.status === "missing")),
          license,
        ],
        activities: [
          {
            id: newId("act"),
            workspaceId: asset.workspaceId,
            type: "license_added",
            message: `${input.kind} license added for ${asset.title}`,
            at: new Date().toISOString(),
          },
          ...prev.activities,
        ],
      };
    });
  }, []);

  const linkAssetToDeal = useCallback((assetId: string, dealId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const asset = prev.assets.find((item) => item.id === assetId);
      const deal = prev.deals.find((item) => item.id === dealId);
      if (!asset || !deal) return prev;
      const deliverable: Deliverable = {
        id: newId("dl"),
        dealId,
        title: asset.title,
        assetId,
        channelId: asset.channelId,
        dueDate: addDays(new Date(), 14).toISOString(),
        status: "pending",
        approvalStatus: "pending",
      };
      return {
        ...prev,
        deliverables: [...prev.deliverables, deliverable],
        activities: [
          {
            id: newId("act"),
            workspaceId: asset.workspaceId,
            dealId,
            type: "asset_linked",
            message: `${asset.title} linked to ${deal.brandName}`,
            at: new Date().toISOString(),
          },
          ...prev.activities,
        ],
      };
    });
  }, []);

  const createDeal = useCallback((input: CreateDealInput) => {
    const id = newId("deal");
    setState((prev) => {
      if (!prev) return prev;
      const deal: Deal = {
        id,
        workspaceId: prev.activeWorkspaceId,
        brandName: input.brandName,
        contactName: input.contactName,
        // Defence in depth (F6): an invalid contact email becomes "" so the
        // mailto: link can never carry a ?subject=/&body= injection.
        contactEmail: sanitizeEmail(input.contactEmail),
        stage: input.stage,
        valueMinor: input.valueMinor,
        currency: "USD",
        probability: 10,
        source: "Manual",
        exclusivity: input.exclusivity ?? "None",
        usageRightsSummary: input.usageRightsSummary ?? "To be confirmed.",
        startDate: input.startDate ?? new Date().toISOString(),
        dueDate: input.dueDate,
        notes: input.notes ?? "",
        ownerId: prev.workspaces.find((w) => w.id === prev.activeWorkspaceId)?.ownerId ?? "user",
        logoColor: "#4F46E5",
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        deals: [deal, ...prev.deals],
        activities: [
          {
            id: newId("act"),
            workspaceId: deal.workspaceId,
            dealId: id,
            type: "deal_created",
            message: `${deal.brandName} added to the pipeline`,
            at: new Date().toISOString(),
          },
          ...prev.activities,
        ],
      };
    });
    return id;
  }, []);

  const updateDealStage = useCallback((dealId: string, stage: DealStage) => {
    setState((prev) => {
      if (!prev) return prev;
      const deal = prev.deals.find((item) => item.id === dealId);
      if (!deal || deal.stage === stage) return prev;
      return {
        ...prev,
        deals: prev.deals.map((item) =>
          item.id === dealId ? { ...item, stage } : item,
        ),
        activities: [
          {
            id: newId("act"),
            workspaceId: deal.workspaceId,
            dealId,
            type: "stage_changed",
            message: `${deal.brandName} moved to ${stage.replace(/_/g, " ")}`,
            at: new Date().toISOString(),
          },
          ...prev.activities,
        ],
      };
    });
  }, []);

  const createInvoice = useCallback((dealId: string, input: CreateInvoiceInput) => {
    const id = newId("inv");
    setState((prev) => {
      if (!prev) return prev;
      const deal = prev.deals.find((item) => item.id === dealId);
      if (!deal) return prev;
      const invoice: Invoice = {
        id,
        dealId,
        number: `INV-${new Date().getFullYear()}-${String(prev.invoices.length + 1).padStart(3, "0")}`,
        amountMinor: input.amountMinor,
        taxMinor: input.taxMinor,
        currency: "USD",
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        paidAt: null,
        status: "draft",
        paymentMethod: input.paymentMethod,
      };
      return {
        ...prev,
        invoices: [invoice, ...prev.invoices],
        activities: [
          {
            id: newId("act"),
            workspaceId: deal.workspaceId,
            dealId,
            type: "invoice_created",
            message: `Invoice ${invoice.number} created for ${deal.brandName}`,
            at: new Date().toISOString(),
          },
          ...prev.activities,
        ],
      };
    });
    return id;
  }, []);

  const sendInvoice = useCallback((invoiceId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const invoice = prev.invoices.find((item) => item.id === invoiceId);
      if (!invoice || invoice.status === "paid") return prev;
      return {
        ...prev,
        invoices: prev.invoices.map((item) =>
          item.id === invoiceId ? { ...item, status: "sent" } : item,
        ),
        activities: [
          {
            id: newId("act"),
            workspaceId: prev.activeWorkspaceId,
            dealId: invoice.dealId,
            type: "invoice_sent",
            message: `Invoice ${invoice.number} sent`,
            at: new Date().toISOString(),
          },
          ...prev.activities,
        ],
      };
    });
  }, []);

  const markInvoicePaid = useCallback((invoiceId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const invoice = prev.invoices.find((item) => item.id === invoiceId);
      if (!invoice || invoice.status === "paid") return prev;
      const deal = prev.deals.find((item) => item.id === invoice.dealId);
      const now = new Date().toISOString();
      const alreadyBooked = prev.revenue.some((entry) => entry.invoiceId === invoiceId);
      const amount = invoice.amountMinor + invoice.taxMinor;
      const revenue: RevenueEntry = {
        id: newId("rev"),
        workspaceId: prev.activeWorkspaceId,
        dealId: invoice.dealId,
        invoiceId,
        source: "sponsorship",
        grossMinor: amount,
        platformFeeMinor: 0,
        processingFeeMinor: 0,
        netMinor: amount,
        currency: "USD",
        fxRateToUsd: 1,
        occurredAt: now,
        label: `${deal?.brandName ?? "Deal"} — ${invoice.number}`,
        payoutStatus: "paid",
        payoutDate: now,
      };
      return {
        ...prev,
        invoices: prev.invoices.map((item) =>
          item.id === invoiceId ? { ...item, status: "paid", paidAt: now } : item,
        ),
        deals: prev.deals.map((item) =>
          item.id === invoice.dealId
            ? { ...item, stage: "paid", probability: 100 }
            : item,
        ),
        revenue: alreadyBooked ? prev.revenue : [revenue, ...prev.revenue],
        activities: [
          {
            id: newId("act"),
            workspaceId: prev.activeWorkspaceId,
            dealId: invoice.dealId,
            type: "invoice_paid",
            message: `Invoice ${invoice.number} marked paid`,
            at: now,
          },
          ...prev.activities,
        ],
      };
    });
  }, []);

  const updateContract = useCallback((dealId: string, templateId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const deal = prev.deals.find((item) => item.id === dealId);
      if (!deal) return prev;
      const existing = prev.contracts.find((contract) => contract.dealId === dealId);
      if (existing) {
        return {
          ...prev,
          contracts: prev.contracts.map((contract) =>
            contract.dealId === dealId ? { ...contract, templateId } : contract,
          ),
        };
      }
      const contract: Contract = {
        id: newId("contract"),
        dealId,
        templateId,
        status: "draft",
        signedAt: null,
      };
      return { ...prev, contracts: [...prev.contracts, contract] };
    });
  }, []);

  const sendContract = useCallback((dealId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const deal = prev.deals.find((item) => item.id === dealId);
      if (!deal) return prev;
      const existing = prev.contracts.find((contract) => contract.dealId === dealId);
      const next = existing
        ? prev.contracts.map((contract) =>
            contract.dealId === dealId ? { ...contract, status: "sent" as const } : contract,
          )
        : [
            ...prev.contracts,
            {
              id: newId("contract"),
              dealId,
              templateId: "sponsorship",
              status: "sent" as const,
              signedAt: null,
            },
          ];
      return {
        ...prev,
        contracts: next,
        activities: [
          {
            id: newId("act"),
            workspaceId: deal.workspaceId,
            dealId,
            type: "contract_sent",
            message: `Contract sent to ${deal.brandName} (mock e-sign)`,
            at: new Date().toISOString(),
          },
          ...prev.activities,
        ],
      };
    });
  }, []);

  const signContract = useCallback((dealId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const deal = prev.deals.find((item) => item.id === dealId);
      if (!deal) return prev;
      const now = new Date().toISOString();
      const existing = prev.contracts.find((contract) => contract.dealId === dealId);
      const next = existing
        ? prev.contracts.map((contract) =>
            contract.dealId === dealId
              ? {
                  ...contract,
                  status: "signed" as const,
                  signedAt: now,
                  signerName: deal.contactName,
                }
              : contract,
          )
        : [
            ...prev.contracts,
            {
              id: newId("contract"),
              dealId,
              templateId: "sponsorship",
              status: "signed" as const,
              signedAt: now,
              signerName: deal.contactName,
            },
          ];
      return {
        ...prev,
        contracts: next,
        activities: [
          {
            id: newId("act"),
            workspaceId: deal.workspaceId,
            dealId,
            type: "contract_signed",
            message: `Contract signed by ${deal.contactName}`,
            at: now,
          },
          ...prev.activities,
        ],
      };
    });
  }, []);

  const addDeliverable = useCallback(
    (dealId: string, input: { title: string; dueDate: string; assetId?: string; channelId?: string }) => {
      setState((prev) => {
        if (!prev) return prev;
        const deal = prev.deals.find((item) => item.id === dealId);
        if (!deal) return prev;
        const deliverable: Deliverable = {
          id: newId("dl"),
          dealId,
          title: input.title,
          dueDate: input.dueDate,
          assetId: input.assetId,
          channelId: input.channelId,
          status: "pending",
          approvalStatus: "pending",
        };
        return {
          ...prev,
          deliverables: [...prev.deliverables, deliverable],
          activities: [
            {
              id: newId("act"),
              workspaceId: deal.workspaceId,
              dealId,
              type: "deliverable_added",
              message: `Deliverable added: ${input.title}`,
              at: new Date().toISOString(),
            },
            ...prev.activities,
          ],
        };
      });
    },
    [],
  );

  const updateDeliverable = useCallback((deliverableId: string, patch: Partial<Deliverable>) => {
    setState((prev) => {
      if (!prev) return prev;
      const deliverable = prev.deliverables.find((item) => item.id === deliverableId);
      if (!deliverable) return prev;
      return {
        ...prev,
        deliverables: prev.deliverables.map((item) =>
          item.id === deliverableId ? { ...item, ...patch } : item,
        ),
        activities:
          patch.approvalStatus && patch.approvalStatus !== deliverable.approvalStatus
            ? [
                {
                  id: newId("act"),
                  workspaceId: prev.activeWorkspaceId,
                  dealId: deliverable.dealId,
                  type: "deliverable_status",
                  message: `${deliverable.title} marked ${patch.approvalStatus}`,
                  at: new Date().toISOString(),
                },
                ...prev.activities,
              ]
            : prev.activities,
      };
    });
  }, []);

  const generateClaimPacket = useCallback(
    (
      claimId: string,
      evidence: { licenseId?: string | null; kind: "license" | "contract" | "receipt" | "timestamp" | "other"; label: string; note?: string }[],
      statement: string,
    ) => {
      setState((prev) => {
        if (!prev) return prev;
        const claim = prev.claims.find((item) => item.id === claimId);
        if (!claim) return prev;
        const now = new Date().toISOString();
        const newEvidence = evidence.map((item) => ({
          id: newId("ev"),
          claimId,
          licenseId: item.licenseId ?? null,
          kind: item.kind,
          label: item.label,
          note: item.note,
        }));
        return {
          ...prev,
          claimEvidence: [
            ...prev.claimEvidence.filter((item) => item.claimId !== claimId),
            ...newEvidence,
          ],
          claimPackets: [
            {
              id: newId("packet"),
              claimId,
              generatedAt: now,
              fileUrl: "browser-print",
              statement,
            },
            ...prev.claimPackets.filter((packet) => packet.claimId !== claimId),
          ],
          activities: [
            {
              id: newId("act"),
              workspaceId: claim.workspaceId,
              claimId,
              type: "claim_packet",
              message: `Evidence packet generated for ${claim.claimant} claim`,
              at: now,
            },
            ...prev.activities,
          ],
        };
      });
    },
    [],
  );

  const updateClaimStatus = useCallback((claimId: string, status: ClaimStatus) => {
    setState((prev) => {
      if (!prev) return prev;
      const claim = prev.claims.find((item) => item.id === claimId);
      if (!claim) return prev;
      return {
        ...prev,
        claims: prev.claims.map((item) => (item.id === claimId ? { ...item, status } : item)),
        activities: [
          {
            id: newId("act"),
            workspaceId: claim.workspaceId,
            claimId,
            type: "claim_status",
            message: `Claim marked ${status}`,
            at: new Date().toISOString(),
          },
          ...prev.activities,
        ],
      };
    });
  }, []);

  const updateClaimNotes = useCallback((claimId: string, notes: string) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            claims: prev.claims.map((claim) =>
              claim.id === claimId ? { ...claim, notes } : claim,
            ),
          }
        : prev,
    );
  }, []);

  const createJob = useCallback((input: CreateJobInput) => {
    const id = newId("job");
    setState((prev) => {
      if (!prev) return prev;
      const credits = input.settings.outputCount === 3 ? 12 : input.settings.outputCount === 5 ? 18 : 36;
      const job: RepurposeJob = {
        id,
        workspaceId: prev.activeWorkspaceId,
        sourceAssetId: input.sourceAssetId,
        sourceTitle: input.sourceTitle,
        sourceType: input.sourceType,
        sourceDurationSec: input.sourceDurationSec,
        sourceLanguage: input.sourceLanguage,
        sourceUrl: input.sourceUrl,
        status: "queued",
        settings: input.settings,
        stageIndex: 0,
        creditsSpent: credits,
        createdAt: new Date().toISOString(),
        completedAt: null,
      };
      return { ...prev, jobs: [job, ...prev.jobs] };
    });
    return id;
  }, []);

  const updateJob = useCallback((jobId: string, patch: Partial<RepurposeJob>) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            jobs: prev.jobs.map((job) => (job.id === jobId ? { ...job, ...patch } : job)),
          }
        : prev,
    );
  }, []);

  const completeJob = useCallback((jobId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const job = prev.jobs.find((item) => item.id === jobId);
      if (!job) return prev;
      const existing = prev.outputs.filter((output) => output.jobId === jobId);
      if (existing.length && job.status === "review") return prev;
      const rand = (index: number) => {
        const value = Math.sin((index + 1) * 17.31 + job.sourceDurationSec) * 10000;
        return value - Math.floor(value);
      };
      const count = job.settings.outputCount;
      const min = job.settings.clipLength === "15-30" ? 18 : job.settings.clipLength === "30-60" ? 34 : 64;
      const max = job.settings.clipLength === "15-30" ? 29 : job.settings.clipLength === "30-60" ? 58 : 88;
      const platforms = job.settings.platforms.length ? job.settings.platforms : ["youtube_shorts", "tiktok"];
      const outputs: RepurposeOutput[] = Array.from({ length: count }, (_, index) => {
        const length = Math.round(min + rand(index) * (max - min));
        const span = Math.max(job.sourceDurationSec - 30, count * 2);
        const start = Math.min(
          Math.max(15, Math.round((span / count) * index + rand(index + 4) * 20)),
          Math.max(15, job.sourceDurationSec - length - 5),
        );
        const score = Math.round(62 + rand(index + 2) * 32);
        const caption = OUTPUT_CAPTIONS[index % OUTPUT_CAPTIONS.length];
        const copy: Record<string, string> = {};
        platforms.forEach((platform) => {
          copy[platform] = `${OUTPUT_HOOKS[index % OUTPUT_HOOKS.length]} ${caption.split(".")[0]}.`;
        });
        return {
          id: `${job.id}-out-${index + 1}`,
          jobId,
          assetId: null,
          title: `${job.sourceTitle.split("—")[0].trim()} — moment ${index + 1}`,
          startSec: start,
          endSec: start + length,
          score,
          hook: OUTPUT_HOOKS[index % OUTPUT_HOOKS.length],
          captionText: caption,
          platformCopy: copy,
          status: "pending",
          thumbnailUrl: `/placeholders/gradient-${((index + 1) % 8) + 1}.svg`,
        };
      });
      return {
        ...prev,
        jobs: prev.jobs.map((item) =>
          item.id === jobId
            ? { ...item, status: "review", stageIndex: 3, completedAt: new Date().toISOString() }
            : item,
        ),
        outputs: [...prev.outputs.filter((output) => output.jobId !== jobId), ...outputs],
      };
    });
  }, []);

  const updateOutput = useCallback((outputId: string, patch: Partial<RepurposeOutput>) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            outputs: prev.outputs.map((output) =>
              output.id === outputId ? { ...output, ...patch } : output,
            ),
          }
        : prev,
    );
  }, []);

  const regenerateOutput = useCallback((outputId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const output = prev.outputs.find((item) => item.id === outputId);
      const job = output ? prev.jobs.find((item) => item.id === output.jobId) : undefined;
      if (!output || !job) return prev;
      const salt = Date.now() % 1000;
      const rand = (n: number) => {
        const value = Math.sin((salt + n) * 12.9898) * 43758.5453;
        return value - Math.floor(value);
      };
      const length = output.endSec - output.startSec;
      const newStart = Math.max(
        10,
        Math.min(
          job.sourceDurationSec - length - 5,
          Math.round(output.startSec + (rand(1) - 0.5) * 90),
        ),
      );
      const caption = OUTPUT_CAPTIONS[Math.floor(rand(2) * OUTPUT_CAPTIONS.length)];
      return {
        ...prev,
        outputs: prev.outputs.map((item) =>
          item.id === outputId
            ? {
                ...item,
                startSec: newStart,
                endSec: newStart + length,
                score: Math.round(64 + rand(3) * 30),
                captionText: caption,
                hook: OUTPUT_HOOKS[Math.floor(rand(4) * OUTPUT_HOOKS.length)],
                status: "pending",
                assetId: null,
              }
            : item,
        ),
      };
    });
  }, []);

  const saveOutputsToVault = useCallback(
    (jobId: string, outputIds: string[]) => {
      let created = 0;
      setState((prev) => {
        if (!prev) return prev;
        const job = prev.jobs.find((item) => item.id === jobId);
        if (!job) return prev;
        const source = job.sourceAssetId ? prev.assets.find((asset) => asset.id === job.sourceAssetId) : undefined;
        const sourceLicenses = source
          ? prev.licenses.filter((license) => license.assetId === source.id && license.status !== "missing")
          : [];
        const newAssets: Asset[] = [];
        const newLicenses: License[] = [];
        const outputs = prev.outputs.map((output) => {
          if (!outputIds.includes(output.id) || output.assetId) return output;
          const assetId = newId("clip");
          const asset: Asset = {
            id: assetId,
            workspaceId: job.workspaceId,
            title: `${output.title} (clip)`,
            type: "clip",
            status: "ready",
            thumbnailUrl: output.thumbnailUrl,
            durationSec: output.endSec - output.startSec,
            width: 1080,
            height: 1920,
            sizeBytes: 24 * 1024 * 1024,
            tags: ["repurpose", "clip", ...job.settings.platforms],
            parentAssetId: job.sourceAssetId ?? undefined,
            sourceUrl: job.sourceUrl,
            fileUrl: "/samples/sample-clip.mp4",
            createdAt: new Date().toISOString(),
          };
          newAssets.push(asset);
          sourceLicenses.forEach((license) => {
            newLicenses.push({
              ...license,
              id: newId("lic"),
              assetId,
              status: computeLicenseStatus(license.endDate),
              sourceLicenseId: license.id,
              note: `Inherited from ${source?.title ?? "source asset"}.`,
            });
          });
          created += 1;
          return { ...output, assetId };
        });

        if (!created) return prev;
        return {
          ...prev,
          assets: [...newAssets, ...prev.assets],
          licenses: [...prev.licenses, ...newLicenses],
          outputs,
          jobs: prev.jobs.map((item) =>
            item.id === jobId
              ? { ...item, status: "exported", savedAt: new Date().toISOString() }
              : item,
          ),
          activities: [
            {
              id: newId("act"),
              workspaceId: job.workspaceId,
              type: "outputs_saved",
              message: `${created} clips filed in Vault from ${job.sourceTitle}`,
              at: new Date().toISOString(),
            },
            ...prev.activities,
          ],
        };
      });
      return created;
    },
    [],
  );

  const scheduleOutputs = useCallback((jobId: string, outputIds: string[]) => {
    let count = 0;
    setState((prev) => {
      if (!prev) return prev;
      const job = prev.jobs.find((item) => item.id === jobId);
      if (!job) return prev;
      const workspaceChannels = prev.channels.filter((channel) => channel.workspaceId === job.workspaceId);
      const selected = prev.outputs.filter(
        (output) => output.jobId === jobId && outputIds.includes(output.id),
      );
      const items: CalendarItem[] = [];
      const outputs = prev.outputs.map((output) => {
        if (!outputIds.includes(output.id)) return output;
        let scheduled = output.scheduled ?? false;
        job.settings.platforms.forEach((platform) => {
          const platformEnum = platformToChannelPlatform(platform);
          const exists = prev.calendar.some(
            (item) =>
              item.repurposeJobId === jobId &&
              item.platform === platformEnum &&
              item.title === output.title,
          );
          if (exists) return;
          const channel =
            workspaceChannels.find((item) => item.platform === platformEnum) ?? workspaceChannels[0];
          const when = set(addDays(new Date(), 1 + (count % 10)), {
            hours: 18,
            minutes: 0,
            seconds: 0,
            milliseconds: 0,
          });
          items.push({
            id: newId("cal"),
            workspaceId: job.workspaceId,
            channelId: channel?.id,
            assetId: output.assetId ?? undefined,
            repurposeJobId: jobId,
            platform: platformEnum,
            title: output.title,
            format: platform === "youtube_shorts" ? "Short" : platform === "tiktok" ? "Short" : platform === "reels" ? "Reel" : "Video",
            scheduledAt: when.toISOString(),
            status: "scheduled",
          });
          count += 1;
          scheduled = true;
        });
        return scheduled !== output.scheduled ? { ...output, scheduled } : output;
      });
      if (!items.length && !selected.length) return prev;
      return {
        ...prev,
        calendar: [...items, ...prev.calendar],
        outputs,
        activities: items.length
          ? [
              {
                id: newId("act"),
                workspaceId: job.workspaceId,
                type: "outputs_scheduled",
                message: `${items.length} clips added to the calendar`,
                at: new Date().toISOString(),
              },
              ...prev.activities,
            ]
          : prev.activities,
      };
    });
    return count;
  }, []);

  const createCalendarItem = useCallback(
    (input: {
      title: string;
      format: string;
      scheduledAt: string;
      channelId?: string;
      assetId?: string;
      status?: CalendarItem["status"];
    }) => {
      const id = newId("cal");
      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          calendar: [
            {
              id,
              workspaceId: prev.activeWorkspaceId,
              title: input.title,
              format: input.format,
              scheduledAt: input.scheduledAt,
              channelId: input.channelId,
              assetId: input.assetId,
              status: input.status ?? "scheduled",
            },
            ...prev.calendar,
          ],
        };
      });
      return id;
    },
    [],
  );

  const updateCalendarItem = useCallback((itemId: string, patch: Partial<CalendarItem>) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            calendar: prev.calendar.map((item) =>
              item.id === itemId ? { ...item, ...patch } : item,
            ),
          }
        : prev,
    );
  }, []);

  const moveCalendarItem = useCallback((itemId: string, scheduledAt: string) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            calendar: prev.calendar.map((item) =>
              item.id === itemId ? { ...item, scheduledAt } : item,
            ),
          }
        : prev,
    );
  }, []);

  const addIdea = useCallback((title: string, notes: string, format: string) => {
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ideas: [
          {
            id: newId("idea"),
            workspaceId: prev.activeWorkspaceId,
            title,
            notes,
            source: "Manual",
            format,
            status: "inbox",
          },
          ...prev.ideas,
        ],
      };
    });
  }, []);

  const addLink = useCallback((input: AddLinkInput) => {
    // Defence in depth (F3): the link form already validates, but never
    // store a non-http(s) URL from any caller.
    if (!isValidHttpUrl(input.url)) return "";
    const id = newId("link");
    setState((prev) => {
      if (!prev) return prev;
      const order = prev.links.filter((link) => link.workspaceId === prev.activeWorkspaceId).length;
      return {
        ...prev,
        links: [
          ...prev.links,
          {
            id,
            workspaceId: prev.activeWorkspaceId,
            title: input.title,
            url: input.url,
            description: input.description ?? "",
            platform: input.platform,
            sortOrder: order,
            visible: true,
            clickCount: 0,
            createdAt: new Date().toISOString(),
          },
        ],
      };
    });
    return id;
  }, []);

  const updateLink = useCallback((linkId: string, patch: Partial<LinkCard>) => {
    // Defence in depth (F3): never accept a non-http(s) URL via an update.
    const safePatch: Partial<LinkCard> = { ...patch };
    if (safePatch.url !== undefined && !isValidHttpUrl(safePatch.url)) {
      delete safePatch.url;
    }
    setState((prev) =>
      prev
        ? {
            ...prev,
            links: prev.links.map((link) => (link.id === linkId ? { ...link, ...safePatch } : link)),
          }
        : prev,
    );
  }, []);

  const deleteLink = useCallback((linkId: string) => {
    setState((prev) => {
      if (!prev) return prev;
      const target = prev.links.find((link) => link.id === linkId);
      if (!target) return prev;
      const remaining = prev.links.filter((link) => link.id !== linkId);
      // Re-number the surviving cards in this workspace so ordering stays gapless.
      let order = 0;
      const renumbered = remaining
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((link) =>
          link.workspaceId === target.workspaceId ? { ...link, sortOrder: order++ } : link,
        );
      return { ...prev, links: renumbered };
    });
  }, []);

  const moveLink = useCallback((linkId: string, direction: "up" | "down") => {
    setState((prev) => {
      if (!prev) return prev;
      const target = prev.links.find((link) => link.id === linkId);
      if (!target) return prev;
      const siblings = prev.links
        .filter((link) => link.workspaceId === target.workspaceId)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const index = siblings.findIndex((link) => link.id === linkId);
      const swapIndex = direction === "up" ? index - 1 : index + 1;
      if (index < 0 || swapIndex < 0 || swapIndex >= siblings.length) return prev;
      const orderMap = new Map(siblings.map((link) => [link.id, link.sortOrder]));
      orderMap.set(siblings[index].id, siblings[swapIndex].sortOrder);
      orderMap.set(siblings[swapIndex].id, siblings[index].sortOrder);
      return {
        ...prev,
        links: prev.links.map((link) =>
          orderMap.has(link.id) ? { ...link, sortOrder: orderMap.get(link.id)! } : link,
        ),
      };
    });
  }, []);

  const recordLinkClick = useCallback((linkId: string) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            links: prev.links.map((link) =>
              link.id === linkId ? { ...link, clickCount: link.clickCount + 1 } : link,
            ),
          }
        : prev,
    );
  }, []);

  const replaceState = useCallback((next: AppState) => {
    setState(next);
  }, []);

  const scope = useMemo(
    () => (state ? scopeState(state, state.activeWorkspaceId) : null),
    [state],
  );

  if (!state || !scope) return <LoadingScreen />;

  const value: StoreValue = {
    state,
    workspace: scope.workspace,
    scope,
    activeWorkspaceId: state.activeWorkspaceId,
    setActiveWorkspace,
    resetDemo,
    updateWorkspace,
    updateBrandKit,
    createWorkspaceFromOnboarding,
    loadDemoIntoWorkspace,
    connectChannel,
    disconnectChannel,
    addAsset,
    archiveAssets,
    tagAssets,
    addLicense,
    linkAssetToDeal,
    createDeal,
    updateDealStage,
    createInvoice,
    sendInvoice,
    markInvoicePaid,
    updateContract,
    sendContract,
    signContract,
    addDeliverable,
    updateDeliverable,
    generateClaimPacket,
    updateClaimStatus,
    updateClaimNotes,
    createJob,
    updateJob,
    completeJob,
    updateOutput,
    regenerateOutput,
    saveOutputsToVault,
    scheduleOutputs,
    createCalendarItem,
    updateCalendarItem,
    moveCalendarItem,
    addIdea,
    addLink,
    updateLink,
    deleteLink,
    moveLink,
    recordLinkClick,
    replaceState,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas">
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-sm font-bold text-white shadow-card">
          CH
        </div>
        <p className="text-sm text-muted">Loading your workspace…</p>
      </div>
    </div>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore must be used inside StoreProvider");
  return context;
}
