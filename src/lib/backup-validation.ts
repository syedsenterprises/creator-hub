/**
 * Backup-import validation (security fixes F1–F4, F6).
 *
 * Every item in an imported backup is shape-checked here before it can reach
 * the store. Items that fail validation are dropped (never stored), so a
 * malformed or hostile backup can no longer brick the app (F1) or smuggle in
 * dangerous URLs / sponsor handles (F3, F4, F6). This module is pure
 * TypeScript with no React dependency, so it can be unit-tested in isolation.
 */
import type {
  ActivityEvent,
  AppState,
  Asset,
  CalendarItem,
  Channel,
  Claim,
  ClaimEvidence,
  ClaimPacket,
  Contract,
  Deal,
  Deliverable,
  Invoice,
  License,
  LinkCard,
  MetricDaily,
  RepurposeJob,
  RepurposeOutput,
  RevenueEntry,
  Task,
  Usage,
  User,
  Workspace,
} from "./types";
import { DEAL_STAGES, PLATFORMS } from "./domain";

/** Maximum accepted backup file size (F2). Files over this are rejected. */
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;

/** Per-collection item caps (F2). Anything past the cap is dropped. */
export const MAX_ITEMS: Record<string, number> = {
  workspaces: 20,
  users: 50,
  channels: 100,
  metrics: 5000,
  assets: 1000,
  licenses: 1000,
  usages: 2000,
  claims: 500,
  claimEvidence: 2000,
  claimPackets: 500,
  deals: 500,
  deliverables: 2000,
  contracts: 500,
  invoices: 1000,
  revenue: 2000,
  tasks: 1000,
  ideas: 1000,
  calendar: 2000,
  jobs: 500,
  outputs: 2000,
  activities: 2000,
  links: 500,
};

/** Link / URL allowlist, same rule as the link form (F3, F6). */
export const HTTP_URL = /^https?:\/\/.+/;

/**
 * Allowlist for asset file URLs: http(s) links, or a same-origin relative
 * path (the app's own /samples/ and /placeholders/ assets). Anything with a
 * scheme — data:, javascript:, blob:, //host — is rejected.
 */
export const LOCAL_OR_HTTP_URL = /^(https?:\/\/.+|\/(?!\/).+)$/;

/** GitHub-username rule, same as the Settings sponsor form (F4). */
export const SPONSOR_HANDLE = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

/** Simple email shape; also rejects ? & and whitespace (F6 mailto safety). */
export const EMAIL = /^[^\s@?&=]+@[^\s@?&=]+\.[^\s@?&=]+$/;

export const DEFAULT_SPONSOR_HANDLE = "syedsenterprises";

export function isValidHttpUrl(value: unknown): value is string {
  return typeof value === "string" && HTTP_URL.test(value);
}

export function isValidLocalOrHttpUrl(value: unknown): value is string {
  return typeof value === "string" && LOCAL_OR_HTTP_URL.test(value);
}

export function sanitizeSponsorHandle(value: unknown): string {
  return typeof value === "string" && SPONSOR_HANDLE.test(value.trim())
    ? value.trim()
    : DEFAULT_SPONSOR_HANDLE;
}

/** Returns a clean email, or "" when the value is not a plain address. */
export function sanitizeEmail(value: unknown): string {
  return typeof value === "string" && EMAIL.test(value.trim()) ? value.trim() : "";
}

// --- small field helpers: null = required field missing/wrong type ---

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function reqStr(item: Record<string, unknown>, key: string): string | null {
  const value = item[key];
  return typeof value === "string" ? value : null;
}

function optStr(item: Record<string, unknown>, key: string): string | undefined {
  const value = item[key];
  return typeof value === "string" ? value : undefined;
}

function reqNum(item: Record<string, unknown>, key: string): number | null {
  const value = item[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function optNum(item: Record<string, unknown>, key: string): number | undefined {
  const value = item[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function reqBool(item: Record<string, unknown>, key: string): boolean | null {
  const value = item[key];
  return typeof value === "boolean" ? value : null;
}

function optBool(item: Record<string, unknown>, key: string): boolean | undefined {
  const value = item[key];
  return typeof value === "boolean" ? value : undefined;
}

function reqEnum<T extends string>(
  item: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
): T | null {
  const value = item[key];
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

function optEnum<T extends string>(
  item: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
): T | undefined {
  const value = item[key];
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

function reqStrArray(item: Record<string, unknown>, key: string): string[] | null {
  const value = item[key];
  return Array.isArray(value) && value.every((entry) => typeof entry === "string")
    ? (value as string[])
    : null;
}

function reqPlatformArray(item: Record<string, unknown>, key: string): string[] | null {
  const value = item[key];
  const platforms = Object.keys(PLATFORMS);
  return Array.isArray(value) &&
    value.every((entry) => typeof entry === "string" && platforms.includes(entry))
    ? (value as string[])
    : null;
}

/** http(s) URL field: undefined when absent or invalid (field is dropped). */
function optHttpUrl(item: Record<string, unknown>, key: string): string | undefined {
  return isValidHttpUrl(item[key]) ? (item[key] as string) : undefined;
}

/** http(s) or same-origin relative URL field: undefined when invalid. */
function optLocalUrl(item: Record<string, unknown>, key: string): string | undefined {
  return isValidLocalOrHttpUrl(item[key]) ? (item[key] as string) : undefined;
}

function optDateOrNull(item: Record<string, unknown>, key: string): string | null {
  const value = item[key];
  if (value === null || value === undefined) return null;
  return typeof value === "string" ? value : null;
}

const PLATFORM_KEYS = Object.keys(PLATFORMS);
const DEAL_STAGE_IDS = DEAL_STAGES.map((stage) => stage.id);
const CREATOR_TYPES = ["video", "newsletter", "podcast", "streaming", "gamedev", "social"] as const;
const BRAND_FONTS = ["Inter", "Space Grotesk", "DM Sans", "Sora"] as const;
const ASSET_TYPES = ["video", "audio", "image", "clip", "thumbnail", "doc"] as const;
const ASSET_STATUSES = ["draft", "ready", "archived"] as const;
const LICENSE_KINDS = ["music", "sfx", "footage", "font", "image", "software", "other"] as const;
const LICENSE_TYPES = ["subscription", "one_time", "creative_commons", "owned"] as const;
const LICENSE_STATUSES = ["active", "expiring", "expired", "missing"] as const;
const USAGE_TYPES = ["published", "scheduled", "licensed_to_client"] as const;
const CLAIM_TYPES = ["content_id", "copyright_strike", "dmca", "takedown"] as const;
const CLAIM_STATUSES = ["open", "disputed", "resolved", "expired"] as const;
const EVIDENCE_KINDS = ["license", "contract", "receipt", "timestamp", "other"] as const;
const DELIVERABLE_STATUSES = ["pending", "in_progress", "delivered"] as const;
const APPROVAL_STATUSES = ["pending", "approved", "revision"] as const;
const CONTRACT_STATUSES = ["draft", "sent", "signed"] as const;
const INVOICE_STATUSES = ["draft", "sent", "paid", "overdue"] as const;
const REVENUE_SOURCES = ["ads", "sponsorship", "membership", "merch", "affiliate", "store", "other"] as const;
const PAYOUT_STATUSES = ["pending", "scheduled", "paid"] as const;
const TASK_TYPES = ["publish", "claim_response", "invoice_followup", "license_renewal", "deliverable", "custom"] as const;
const TASK_STATUSES = ["open", "done", "snoozed"] as const;
const SEVERITIES = ["info", "warning", "critical"] as const;
const IDEA_STATUSES = ["inbox", "planned", "in_progress", "published"] as const;
const CALENDAR_STATUSES = ["draft", "scheduled", "published"] as const;
const JOB_STATUSES = ["queued", "processing", "review", "exported", "failed"] as const;
const JOB_SOURCE_TYPES = ["long_video", "podcast", "livestream", "newsletter", "upload"] as const;
const OUTPUT_STATUSES = ["pending", "approved", "rejected"] as const;
const CHANNEL_STATUSES = ["mock_connected", "disconnected"] as const;

type Sanitizer<T> = (value: unknown) => T | null;

function sanitizeArray<T>(value: unknown, sanitize: Sanitizer<T>, cap: number): T[] {
  if (!Array.isArray(value)) return [];
  const out: T[] = [];
  for (const entry of value) {
    if (out.length >= cap) break;
    const clean = sanitize(entry);
    if (clean) out.push(clean);
  }
  return out;
}

export function sanitizeWorkspace(value: unknown): Workspace | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const ownerId = reqStr(value, "ownerId");
  const name = reqStr(value, "name");
  const creatorType = reqEnum(value, "creatorType", CREATOR_TYPES);
  const currency = reqStr(value, "currency");
  const timezone = reqStr(value, "timezone");
  const createdAt = reqStr(value, "createdAt");
  const tagline = reqStr(value, "tagline");
  const demoLoaded = reqBool(value, "demoLoaded");
  const presetLabel = reqStr(value, "presetLabel");
  if (!id || !ownerId || !name || !creatorType || !currency || !timezone || !createdAt || tagline === null || demoLoaded === null || !presetLabel) {
    return null;
  }
  // Brand kit: fall back to safe defaults rather than dropping the workspace.
  const brandKitRaw = isRecord(value.brandKit) ? value.brandKit : {};
  const accentColor = typeof brandKitRaw.accentColor === "string" ? brandKitRaw.accentColor : "#4F46E5";
  const font = typeof brandKitRaw.font === "string" && (BRAND_FONTS as readonly string[]).includes(brandKitRaw.font)
    ? (brandKitRaw.font as Workspace["brandKit"]["font"])
    : "Inter";
  const logoText = typeof brandKitRaw.logoText === "string" ? brandKitRaw.logoText : name;
  return {
    id,
    ownerId,
    name,
    creatorType,
    currency,
    timezone,
    createdAt,
    tagline,
    demoLoaded,
    brandKit: { accentColor, font, logoText },
    presetLabel,
    sponsorHandle: sanitizeSponsorHandle(value.sponsorHandle),
  };
}

export function sanitizeLink(value: unknown): LinkCard | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const title = reqStr(value, "title");
  const url = value.url;
  const description = reqStr(value, "description");
  const platform = reqEnum(value, "platform", PLATFORM_KEYS);
  const sortOrder = reqNum(value, "sortOrder");
  const visible = reqBool(value, "visible");
  const clickCount = reqNum(value, "clickCount");
  const createdAt = reqStr(value, "createdAt");
  // F3: non-http(s) URLs (data:, javascript:, ...) are dropped entirely.
  if (!id || !workspaceId || !title || !isValidHttpUrl(url) || description === null || !platform || sortOrder === null || visible === null || clickCount === null || !createdAt) {
    return null;
  }
  return { id, workspaceId, title, url, description, platform: platform as LinkCard["platform"], sortOrder, visible, clickCount, createdAt };
}

export function sanitizeUser(value: unknown): User | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const name = reqStr(value, "name");
  const email = reqStr(value, "email");
  const avatarUrl = reqStr(value, "avatarUrl");
  const role = reqStr(value, "role");
  if (!id || !name || !email || !avatarUrl || !role) return null;
  return { id, name, email, avatarUrl, role };
}

export function sanitizeChannel(value: unknown): Channel | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const platform = reqEnum(value, "platform", PLATFORM_KEYS);
  const handle = reqStr(value, "handle");
  const displayName = reqStr(value, "displayName");
  const avatarUrl = reqStr(value, "avatarUrl");
  const followerCount = reqNum(value, "followerCount");
  const followerLabel = reqStr(value, "followerLabel");
  const color = reqStr(value, "color");
  const status = reqEnum(value, "status", CHANNEL_STATUSES);
  const lastSyncedAt = reqStr(value, "lastSyncedAt");
  const revision30d = reqNum(value, "revision30d");
  if (!id || !workspaceId || !platform || !handle || !displayName || !avatarUrl || followerCount === null || !followerLabel || !color || !status || !lastSyncedAt || revision30d === null) {
    return null;
  }
  return { id, workspaceId, platform: platform as Channel["platform"], handle, displayName, avatarUrl, followerCount, followerLabel, color, status, lastSyncedAt, revision30d };
}

export function sanitizeMetric(value: unknown): MetricDaily | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const channelId = reqStr(value, "channelId");
  const date = reqStr(value, "date");
  const views = reqNum(value, "views");
  const watchMinutes = reqNum(value, "watchMinutes");
  const followers = reqNum(value, "followers");
  const engagementRate = reqNum(value, "engagementRate");
  const publishedCount = reqNum(value, "publishedCount");
  if (!id || !channelId || !date || views === null || watchMinutes === null || followers === null || engagementRate === null || publishedCount === null) {
    return null;
  }
  return { id, channelId, date, views, watchMinutes, followers, engagementRate, publishedCount };
}

export function sanitizeAsset(value: unknown): Asset | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const title = reqStr(value, "title");
  const type = reqEnum(value, "type", ASSET_TYPES);
  const status = reqEnum(value, "status", ASSET_STATUSES);
  const thumbnailUrl = reqStr(value, "thumbnailUrl");
  const tags = reqStrArray(value, "tags");
  const createdAt = reqStr(value, "createdAt");
  if (!id || !workspaceId || !title || !type || !status || !thumbnailUrl || !tags || !createdAt) {
    return null;
  }
  return {
    id,
    workspaceId,
    title,
    type,
    status,
    // F6: fileUrl/sourceUrl with a non-http(s)/non-local scheme are dropped.
    sourceUrl: optHttpUrl(value, "sourceUrl"),
    fileUrl: optLocalUrl(value, "fileUrl"),
    thumbnailUrl,
    durationSec: optNum(value, "durationSec"),
    width: optNum(value, "width"),
    height: optNum(value, "height"),
    sizeBytes: optNum(value, "sizeBytes"),
    tags,
    parentAssetId: optStr(value, "parentAssetId"),
    channelId: optStr(value, "channelId"),
    publishedAt: optStr(value, "publishedAt"),
    views30d: optNum(value, "views30d"),
    engagementRate: optNum(value, "engagementRate"),
    createdAt,
    notes: optStr(value, "notes"),
  };
}

export function sanitizeLicense(value: unknown): License | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const assetId = reqStr(value, "assetId");
  const kind = reqEnum(value, "kind", LICENSE_KINDS);
  const licensor = reqStr(value, "licensor");
  const licenseType = reqEnum(value, "licenseType", LICENSE_TYPES);
  const scopePlatforms = reqPlatformArray(value, "scopePlatforms");
  const scopeTerritory = reqStrArray(value, "scopeTerritory");
  const monetizationAllowed = reqBool(value, "monetizationAllowed");
  const startDate = reqStr(value, "startDate");
  const status = reqEnum(value, "status", LICENSE_STATUSES);
  if (!id || !assetId || !kind || !licensor || !licenseType || !scopePlatforms || !scopeTerritory || monetizationAllowed === null || !startDate || !status) {
    return null;
  }
  return {
    id,
    assetId,
    kind,
    licensor,
    licenseType,
    scopePlatforms: scopePlatforms as License["scopePlatforms"],
    scopeTerritory,
    monetizationAllowed,
    startDate,
    endDate: optDateOrNull(value, "endDate"),
    proofFileUrl: optLocalUrl(value, "proofFileUrl"),
    status,
    note: optStr(value, "note"),
    sourceLicenseId: optStr(value, "sourceLicenseId"),
  };
}

export function sanitizeUsage(value: unknown): Usage | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const assetId = reqStr(value, "assetId");
  const channelId = reqStr(value, "channelId");
  const usageType = reqEnum(value, "usageType", USAGE_TYPES);
  const territory = reqStr(value, "territory");
  const startDate = reqStr(value, "startDate");
  const status = reqEnum(value, "status", ["active", "ended"]);
  if (!id || !assetId || !channelId || !usageType || !territory || !startDate || !status) return null;
  return { id, assetId, channelId, usageType, territory, startDate, endDate: optDateOrNull(value, "endDate"), status };
}

export function sanitizeClaim(value: unknown): Claim | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const platform = reqEnum(value, "platform", PLATFORM_KEYS);
  const assetId = reqStr(value, "assetId");
  const externalId = reqStr(value, "externalId");
  const claimType = reqEnum(value, "claimType", CLAIM_TYPES);
  const claimant = reqStr(value, "claimant");
  const description = reqStr(value, "description");
  const amountWithheldMinor = reqNum(value, "amountWithheldMinor");
  const receivedAt = reqStr(value, "receivedAt");
  const responseDeadline = reqStr(value, "responseDeadline");
  const status = reqEnum(value, "status", CLAIM_STATUSES);
  const notes = reqStr(value, "notes");
  if (!id || !workspaceId || !platform || !assetId || !externalId || !claimType || !claimant || description === null || amountWithheldMinor === null || !receivedAt || !responseDeadline || !status || notes === null) {
    return null;
  }
  return { id, workspaceId, platform: platform as Claim["platform"], assetId, externalId, claimType, claimant, description, amountWithheldMinor, receivedAt, responseDeadline, status, notes };
}

export function sanitizeClaimEvidence(value: unknown): ClaimEvidence | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const claimId = reqStr(value, "claimId");
  const kind = reqEnum(value, "kind", EVIDENCE_KINDS);
  const label = reqStr(value, "label");
  if (!id || !claimId || !kind || !label) return null;
  const licenseId = value.licenseId;
  return { id, claimId, licenseId: licenseId === null || typeof licenseId === "string" ? licenseId : null, kind, label, note: optStr(value, "note") };
}

export function sanitizeClaimPacket(value: unknown): ClaimPacket | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const claimId = reqStr(value, "claimId");
  const generatedAt = reqStr(value, "generatedAt");
  const fileUrl = reqStr(value, "fileUrl");
  const statement = reqStr(value, "statement");
  if (!id || !claimId || !generatedAt || !fileUrl || !statement) return null;
  return { id, claimId, generatedAt, fileUrl, statement };
}

export function sanitizeDeal(value: unknown): Deal | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const brandName = reqStr(value, "brandName");
  const contactName = reqStr(value, "contactName");
  const stage = reqEnum(value, "stage", DEAL_STAGE_IDS);
  const valueMinor = reqNum(value, "valueMinor");
  const currency = reqStr(value, "currency");
  const probability = reqNum(value, "probability");
  const source = reqStr(value, "source");
  const exclusivity = reqStr(value, "exclusivity");
  const usageRightsSummary = reqStr(value, "usageRightsSummary");
  const startDate = reqStr(value, "startDate");
  const dueDate = reqStr(value, "dueDate");
  const notes = reqStr(value, "notes");
  const ownerId = reqStr(value, "ownerId");
  const logoColor = reqStr(value, "logoColor");
  const createdAt = reqStr(value, "createdAt");
  if (!id || !workspaceId || !brandName || !contactName || !stage || valueMinor === null || !currency || probability === null || !source || !exclusivity || !usageRightsSummary || !startDate || !dueDate || notes === null || !ownerId || !logoColor || !createdAt) {
    return null;
  }
  return {
    id,
    workspaceId,
    brandName,
    contactName,
    // F6: contactEmail is validated; an invalid value becomes "" so the
    // mailto: link can never carry a ?subject=/&body= injection.
    contactEmail: sanitizeEmail(value.contactEmail),
    stage,
    valueMinor,
    currency,
    probability,
    source,
    exclusivity,
    usageRightsSummary,
    startDate,
    dueDate,
    notes,
    ownerId,
    logoColor,
    createdAt,
  };
}

export function sanitizeDeliverable(value: unknown): Deliverable | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const dealId = reqStr(value, "dealId");
  const title = reqStr(value, "title");
  const dueDate = reqStr(value, "dueDate");
  const status = reqEnum(value, "status", DELIVERABLE_STATUSES);
  const approvalStatus = reqEnum(value, "approvalStatus", APPROVAL_STATUSES);
  if (!id || !dealId || !title || !dueDate || !status || !approvalStatus) return null;
  return {
    id,
    dealId,
    title,
    assetId: optStr(value, "assetId"),
    channelId: optStr(value, "channelId"),
    dueDate,
    status,
    approvalStatus,
    // F6: publishedUrl must be http(s); anything else is dropped.
    publishedUrl: optHttpUrl(value, "publishedUrl"),
  };
}

export function sanitizeContract(value: unknown): Contract | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const dealId = reqStr(value, "dealId");
  const templateId = reqStr(value, "templateId");
  const status = reqEnum(value, "status", CONTRACT_STATUSES);
  if (!id || !dealId || !templateId || !status) return null;
  return {
    id,
    dealId,
    templateId,
    status,
    signedAt: optDateOrNull(value, "signedAt"),
    fileUrl: optLocalUrl(value, "fileUrl"),
    signerName: optStr(value, "signerName"),
  };
}

export function sanitizeInvoice(value: unknown): Invoice | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const dealId = reqStr(value, "dealId");
  const number = reqStr(value, "number");
  const amountMinor = reqNum(value, "amountMinor");
  const taxMinor = reqNum(value, "taxMinor");
  const currency = reqStr(value, "currency");
  const issueDate = reqStr(value, "issueDate");
  const dueDate = reqStr(value, "dueDate");
  const status = reqEnum(value, "status", INVOICE_STATUSES);
  const paymentMethod = reqStr(value, "paymentMethod");
  if (!id || !dealId || !number || amountMinor === null || taxMinor === null || !currency || !issueDate || !dueDate || !status || !paymentMethod) {
    return null;
  }
  return { id, dealId, number, amountMinor, taxMinor, currency, issueDate, dueDate, paidAt: optDateOrNull(value, "paidAt"), status, paymentMethod };
}

export function sanitizeRevenue(value: unknown): RevenueEntry | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const source = reqEnum(value, "source", REVENUE_SOURCES);
  const grossMinor = reqNum(value, "grossMinor");
  const platformFeeMinor = reqNum(value, "platformFeeMinor");
  const processingFeeMinor = reqNum(value, "processingFeeMinor");
  const netMinor = reqNum(value, "netMinor");
  const currency = reqStr(value, "currency");
  const fxRateToUsd = reqNum(value, "fxRateToUsd");
  const occurredAt = reqStr(value, "occurredAt");
  const label = reqStr(value, "label");
  const payoutStatus = reqEnum(value, "payoutStatus", PAYOUT_STATUSES);
  if (!id || !workspaceId || !source || grossMinor === null || platformFeeMinor === null || processingFeeMinor === null || netMinor === null || !currency || fxRateToUsd === null || !occurredAt || !label || !payoutStatus) {
    return null;
  }
  return {
    id,
    workspaceId,
    channelId: optStr(value, "channelId"),
    dealId: optStr(value, "dealId"),
    invoiceId: optStr(value, "invoiceId"),
    source,
    grossMinor,
    platformFeeMinor,
    processingFeeMinor,
    netMinor,
    currency,
    fxRateToUsd,
    occurredAt,
    label,
    payoutStatus,
    payoutDate: optDateOrNull(value, "payoutDate"),
  };
}

export function sanitizeTask(value: unknown): Task | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const type = reqEnum(value, "type", TASK_TYPES);
  const title = reqStr(value, "title");
  const dueAt = reqStr(value, "dueAt");
  const status = reqEnum(value, "status", TASK_STATUSES);
  const severity = reqEnum(value, "severity", SEVERITIES);
  if (!id || !workspaceId || !type || !title || !dueAt || !status || !severity) return null;
  return { id, workspaceId, type, title, dueAt, status, linkedEntityType: optStr(value, "linkedEntityType"), linkedEntityId: optStr(value, "linkedEntityId"), severity };
}

export function sanitizeIdea(value: unknown): AppState["ideas"][number] | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const title = reqStr(value, "title");
  const notes = reqStr(value, "notes");
  const source = reqStr(value, "source");
  const format = reqStr(value, "format");
  const status = reqEnum(value, "status", IDEA_STATUSES);
  if (!id || !workspaceId || !title || notes === null || !source || !format || !status) return null;
  return { id, workspaceId, title, notes, source, format, status };
}

export function sanitizeCalendarItem(value: unknown): CalendarItem | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const title = reqStr(value, "title");
  const format = reqStr(value, "format");
  const scheduledAt = reqStr(value, "scheduledAt");
  const status = reqEnum(value, "status", CALENDAR_STATUSES);
  if (!id || !workspaceId || !title || !format || !scheduledAt || !status) return null;
  return {
    id,
    workspaceId,
    channelId: optStr(value, "channelId"),
    ideaId: optStr(value, "ideaId"),
    assetId: optStr(value, "assetId"),
    repurposeJobId: optStr(value, "repurposeJobId"),
    platform: optEnum(value, "platform", PLATFORM_KEYS) as CalendarItem["platform"],
    title,
    format,
    scheduledAt,
    status,
  };
}

export function sanitizeJob(value: unknown): RepurposeJob | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const sourceTitle = reqStr(value, "sourceTitle");
  const sourceType = reqEnum(value, "sourceType", JOB_SOURCE_TYPES);
  const sourceDurationSec = reqNum(value, "sourceDurationSec");
  const sourceLanguage = reqStr(value, "sourceLanguage");
  const status = reqEnum(value, "status", JOB_STATUSES);
  const stageIndex = reqNum(value, "stageIndex");
  const creditsSpent = reqNum(value, "creditsSpent");
  const createdAt = reqStr(value, "createdAt");
  if (!id || !workspaceId || !sourceTitle || !sourceType || sourceDurationSec === null || !sourceLanguage || !status || stageIndex === null || creditsSpent === null || !createdAt) {
    return null;
  }
  // Repurpose settings: invalid settings fall back to the safe defaults.
  const rawSettings = isRecord(value.settings) ? value.settings : {};
  const outputCount = rawSettings.outputCount === 3 || rawSettings.outputCount === 5 || rawSettings.outputCount === 10 ? rawSettings.outputCount : 3;
  const clipLength = rawSettings.clipLength === "15-30" || rawSettings.clipLength === "30-60" || rawSettings.clipLength === "60-90" ? rawSettings.clipLength : "15-30";
  const aspects = Array.isArray(rawSettings.aspects)
    ? rawSettings.aspects.filter((a: unknown) => a === "9:16" || a === "1:1" || a === "16:9")
    : [];
  const captionStyle = rawSettings.captionStyle === "Clean" || rawSettings.captionStyle === "Bold" || rawSettings.captionStyle === "Karaoke" ? rawSettings.captionStyle : "Clean";
  const platforms = Array.isArray(rawSettings.platforms)
    ? rawSettings.platforms.filter((p: unknown) => p === "youtube_shorts" || p === "tiktok" || p === "reels" || p === "linkedin")
    : [];
  const sourceAssetId = value.sourceAssetId;
  return {
    id,
    workspaceId,
    sourceAssetId: sourceAssetId === null || typeof sourceAssetId === "string" ? sourceAssetId : null,
    sourceTitle,
    sourceType,
    sourceDurationSec,
    sourceLanguage,
    // F6: job sourceUrl must be http(s); anything else is dropped.
    sourceUrl: optHttpUrl(value, "sourceUrl"),
    status,
    settings: {
      outputCount,
      clipLength,
      aspects: aspects as RepurposeJob["settings"]["aspects"],
      captionStyle,
      platforms: platforms as RepurposeJob["settings"]["platforms"],
      brandColor: typeof rawSettings.brandColor === "string" ? rawSettings.brandColor : undefined,
      brandFont: typeof rawSettings.brandFont === "string" ? rawSettings.brandFont : undefined,
    },
    stageIndex,
    creditsSpent,
    createdAt,
    completedAt: optDateOrNull(value, "completedAt"),
    savedAt: optStr(value, "savedAt") ?? null,
  };
}

export function sanitizeOutput(value: unknown): RepurposeOutput | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const jobId = reqStr(value, "jobId");
  const title = reqStr(value, "title");
  const startSec = reqNum(value, "startSec");
  const endSec = reqNum(value, "endSec");
  const score = reqNum(value, "score");
  const hook = reqStr(value, "hook");
  const captionText = reqStr(value, "captionText");
  const status = reqEnum(value, "status", OUTPUT_STATUSES);
  const thumbnailUrl = reqStr(value, "thumbnailUrl");
  if (!id || !jobId || !title || startSec === null || endSec === null || score === null || !hook || !captionText || !status || !thumbnailUrl) {
    return null;
  }
  const platformCopy = isRecord(value.platformCopy)
    ? (Object.fromEntries(
        Object.entries(value.platformCopy).filter(([, v]) => typeof v === "string"),
      ) as Record<string, string>)
    : {};
  const assetId = value.assetId;
  return {
    id,
    jobId,
    assetId: assetId === null || assetId === undefined || typeof assetId === "string" ? (assetId ?? null) : null,
    title,
    startSec,
    endSec,
    score,
    hook,
    captionText,
    platformCopy,
    status,
    thumbnailUrl,
    scheduled: optBool(value, "scheduled"),
  };
}

export function sanitizeActivity(value: unknown): ActivityEvent | null {
  if (!isRecord(value)) return null;
  const id = reqStr(value, "id");
  const workspaceId = reqStr(value, "workspaceId");
  const type = reqStr(value, "type");
  const message = reqStr(value, "message");
  const at = reqStr(value, "at");
  if (!id || !workspaceId || !type || !message || !at) return null;
  return {
    id,
    workspaceId,
    dealId: optStr(value, "dealId"),
    claimId: optStr(value, "claimId"),
    type,
    message,
    at,
  };
}

/**
 * Sanitize every collection of a parsed backup/state. Returns the cleaned
 * collections (arrays that were not arrays become empty arrays, so a v1
 * state without `links` still loads).
 */
export function sanitizeCollections(candidate: Record<string, unknown>): Pick<
  AppState,
  | "workspaces" | "users" | "channels" | "metrics" | "assets" | "licenses" | "usages"
  | "claims" | "claimEvidence" | "claimPackets" | "deals" | "deliverables" | "contracts"
  | "invoices" | "revenue" | "tasks" | "ideas" | "calendar" | "jobs" | "outputs"
  | "activities" | "links"
> {
  return {
    workspaces: sanitizeArray(candidate.workspaces, sanitizeWorkspace, MAX_ITEMS.workspaces),
    users: sanitizeArray(candidate.users, sanitizeUser, MAX_ITEMS.users),
    channels: sanitizeArray(candidate.channels, sanitizeChannel, MAX_ITEMS.channels),
    metrics: sanitizeArray(candidate.metrics, sanitizeMetric, MAX_ITEMS.metrics),
    assets: sanitizeArray(candidate.assets, sanitizeAsset, MAX_ITEMS.assets),
    licenses: sanitizeArray(candidate.licenses, sanitizeLicense, MAX_ITEMS.licenses),
    usages: sanitizeArray(candidate.usages, sanitizeUsage, MAX_ITEMS.usages),
    claims: sanitizeArray(candidate.claims, sanitizeClaim, MAX_ITEMS.claims),
    claimEvidence: sanitizeArray(candidate.claimEvidence, sanitizeClaimEvidence, MAX_ITEMS.claimEvidence),
    claimPackets: sanitizeArray(candidate.claimPackets, sanitizeClaimPacket, MAX_ITEMS.claimPackets),
    deals: sanitizeArray(candidate.deals, sanitizeDeal, MAX_ITEMS.deals),
    deliverables: sanitizeArray(candidate.deliverables, sanitizeDeliverable, MAX_ITEMS.deliverables),
    contracts: sanitizeArray(candidate.contracts, sanitizeContract, MAX_ITEMS.contracts),
    invoices: sanitizeArray(candidate.invoices, sanitizeInvoice, MAX_ITEMS.invoices),
    revenue: sanitizeArray(candidate.revenue, sanitizeRevenue, MAX_ITEMS.revenue),
    tasks: sanitizeArray(candidate.tasks, sanitizeTask, MAX_ITEMS.tasks),
    ideas: sanitizeArray(candidate.ideas, sanitizeIdea, MAX_ITEMS.ideas),
    calendar: sanitizeArray(candidate.calendar, sanitizeCalendarItem, MAX_ITEMS.calendar),
    jobs: sanitizeArray(candidate.jobs, sanitizeJob, MAX_ITEMS.jobs),
    outputs: sanitizeArray(candidate.outputs, sanitizeOutput, MAX_ITEMS.outputs),
    activities: sanitizeArray(candidate.activities, sanitizeActivity, MAX_ITEMS.activities),
    links: sanitizeArray(candidate.links, sanitizeLink, MAX_ITEMS.links),
  };
}
