export type CreatorType =
  | "video"
  | "newsletter"
  | "podcast"
  | "streaming"
  | "gamedev"
  | "social";

export type Platform =
  | "youtube"
  | "twitch"
  | "instagram"
  | "tiktok"
  | "substack"
  | "beehiiv"
  | "spotify"
  | "apple"
  | "steam"
  | "itch"
  | "other";

export type Severity = "info" | "warning" | "critical";

export interface BrandKit {
  accentColor: string;
  font: "Inter" | "Space Grotesk" | "DM Sans" | "Sora";
  logoText: string;
}

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  creatorType: CreatorType;
  currency: string;
  timezone: string;
  createdAt: string;
  tagline: string;
  demoLoaded: boolean;
  brandKit: BrandKit;
  presetLabel: string;
  /** GitHub username that receives donations via GitHub Sponsors. */
  sponsorHandle: string;
}

/** A single card on the creator's public links page (/creator). */
export interface LinkCard {
  id: string;
  workspaceId: string;
  title: string;
  url: string;
  description: string;
  platform: Platform;
  sortOrder: number;
  visible: boolean;
  clickCount: number;
  createdAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  role: string;
}

export interface Channel {
  id: string;
  workspaceId: string;
  platform: Platform;
  handle: string;
  displayName: string;
  avatarUrl: string;
  followerCount: number;
  followerLabel: string;
  color: string;
  status: "mock_connected" | "disconnected";
  lastSyncedAt: string;
  revision30d: number;
}

export interface MetricDaily {
  id: string;
  channelId: string;
  date: string;
  views: number;
  watchMinutes: number;
  followers: number;
  engagementRate: number;
  publishedCount: number;
}

export type AssetType = "video" | "audio" | "image" | "clip" | "thumbnail" | "doc";
export type AssetStatus = "draft" | "ready" | "archived";

export interface Asset {
  id: string;
  workspaceId: string;
  title: string;
  type: AssetType;
  status: AssetStatus;
  sourceUrl?: string;
  fileUrl?: string;
  thumbnailUrl: string;
  durationSec?: number;
  width?: number;
  height?: number;
  sizeBytes?: number;
  tags: string[];
  parentAssetId?: string;
  channelId?: string;
  publishedAt?: string;
  views30d?: number;
  engagementRate?: number;
  createdAt: string;
  notes?: string;
}

export type LicenseKind = "music" | "sfx" | "footage" | "font" | "image" | "software" | "other";
export type LicenseType = "subscription" | "one_time" | "creative_commons" | "owned";
export type LicenseStatus = "active" | "expiring" | "expired" | "missing";

export interface License {
  id: string;
  assetId: string;
  kind: LicenseKind;
  licensor: string;
  licenseType: LicenseType;
  scopePlatforms: Platform[];
  scopeTerritory: string[];
  monetizationAllowed: boolean;
  startDate: string;
  endDate: string | null;
  proofFileUrl?: string;
  status: LicenseStatus;
  note?: string;
  sourceLicenseId?: string;
}

export type UsageType = "published" | "scheduled" | "licensed_to_client";

export interface Usage {
  id: string;
  assetId: string;
  channelId: string;
  usageType: UsageType;
  territory: string;
  startDate: string;
  endDate: string | null;
  status: "active" | "ended";
}

export type ClaimType = "content_id" | "copyright_strike" | "dmca" | "takedown";
export type ClaimStatus = "open" | "disputed" | "resolved" | "expired";

export interface Claim {
  id: string;
  workspaceId: string;
  platform: Platform;
  assetId: string;
  externalId: string;
  claimType: ClaimType;
  claimant: string;
  description: string;
  amountWithheldMinor: number;
  receivedAt: string;
  responseDeadline: string;
  status: ClaimStatus;
  notes: string;
}

export interface ClaimEvidence {
  id: string;
  claimId: string;
  licenseId: string | null;
  kind: "license" | "contract" | "receipt" | "timestamp" | "other";
  label: string;
  note?: string;
}

export interface ClaimPacket {
  id: string;
  claimId: string;
  generatedAt: string;
  fileUrl: string;
  statement: string;
}

export type DealStage =
  | "lead"
  | "pitched"
  | "negotiating"
  | "contracted"
  | "in_production"
  | "delivered"
  | "invoiced"
  | "paid";

export interface Deal {
  id: string;
  workspaceId: string;
  brandName: string;
  contactName: string;
  contactEmail: string;
  stage: DealStage;
  valueMinor: number;
  currency: string;
  probability: number;
  source: string;
  exclusivity: string;
  usageRightsSummary: string;
  startDate: string;
  dueDate: string;
  notes: string;
  ownerId: string;
  logoColor: string;
  createdAt: string;
}

export type DeliverableStatus = "pending" | "in_progress" | "delivered";
export type ApprovalStatus = "pending" | "approved" | "revision";

export interface Deliverable {
  id: string;
  dealId: string;
  title: string;
  assetId?: string;
  channelId?: string;
  dueDate: string;
  status: DeliverableStatus;
  approvalStatus: ApprovalStatus;
  publishedUrl?: string;
}

export type ContractStatus = "draft" | "sent" | "signed";

export interface Contract {
  id: string;
  dealId: string;
  templateId: string;
  status: ContractStatus;
  signedAt: string | null;
  fileUrl?: string;
  signerName?: string;
}

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue";

export interface Invoice {
  id: string;
  dealId: string;
  number: string;
  amountMinor: number;
  taxMinor: number;
  currency: string;
  issueDate: string;
  dueDate: string;
  paidAt: string | null;
  status: InvoiceStatus;
  paymentMethod: string;
}

export type RevenueSource =
  | "ads"
  | "sponsorship"
  | "membership"
  | "merch"
  | "affiliate"
  | "store"
  | "other";

export interface RevenueEntry {
  id: string;
  workspaceId: string;
  channelId?: string;
  dealId?: string;
  invoiceId?: string;
  source: RevenueSource;
  grossMinor: number;
  platformFeeMinor: number;
  processingFeeMinor: number;
  netMinor: number;
  currency: string;
  fxRateToUsd: number;
  occurredAt: string;
  label: string;
  payoutStatus: "pending" | "scheduled" | "paid";
  payoutDate: string | null;
}

export interface Task {
  id: string;
  workspaceId: string;
  type: "publish" | "claim_response" | "invoice_followup" | "license_renewal" | "deliverable" | "custom";
  title: string;
  dueAt: string;
  status: "open" | "done" | "snoozed";
  linkedEntityType?: string;
  linkedEntityId?: string;
  severity: Severity;
}

export interface Idea {
  id: string;
  workspaceId: string;
  title: string;
  notes: string;
  source: string;
  format: string;
  status: "inbox" | "planned" | "in_progress" | "published";
}

export interface CalendarItem {
  id: string;
  workspaceId: string;
  channelId?: string;
  ideaId?: string;
  assetId?: string;
  repurposeJobId?: string;
  platform?: Platform;
  title: string;
  format: string;
  scheduledAt: string;
  status: "draft" | "scheduled" | "published";
}

export type JobStatus = "queued" | "processing" | "review" | "exported" | "failed";

export interface RepurposeSettings {
  outputCount: 3 | 5 | 10;
  clipLength: "15-30" | "30-60" | "60-90";
  aspects: ("9:16" | "1:1" | "16:9")[];
  captionStyle: "Clean" | "Bold" | "Karaoke";
  platforms: ("youtube_shorts" | "tiktok" | "reels" | "linkedin")[];
  brandColor?: string;
  brandFont?: string;
}

export interface RepurposeJob {
  id: string;
  workspaceId: string;
  sourceAssetId: string | null;
  sourceTitle: string;
  sourceType: "long_video" | "podcast" | "livestream" | "newsletter" | "upload";
  sourceDurationSec: number;
  sourceLanguage: string;
  sourceUrl?: string;
  status: JobStatus;
  settings: RepurposeSettings;
  stageIndex: number;
  creditsSpent: number;
  createdAt: string;
  completedAt: string | null;
  savedAt?: string | null;
}

export interface RepurposeOutput {
  id: string;
  jobId: string;
  assetId?: string | null;
  title: string;
  startSec: number;
  endSec: number;
  score: number;
  hook: string;
  captionText: string;
  platformCopy: Record<string, string>;
  status: "pending" | "approved" | "rejected";
  thumbnailUrl: string;
  scheduled?: boolean;
}

export interface ActivityEvent {
  id: string;
  workspaceId: string;
  dealId?: string;
  claimId?: string;
  type: string;
  message: string;
  at: string;
}

export interface AppState {
  version: number;
  activeWorkspaceId: string;
  workspaces: Workspace[];
  users: User[];
  channels: Channel[];
  metrics: MetricDaily[];
  assets: Asset[];
  licenses: License[];
  usages: Usage[];
  claims: Claim[];
  claimEvidence: ClaimEvidence[];
  claimPackets: ClaimPacket[];
  deals: Deal[];
  deliverables: Deliverable[];
  contracts: Contract[];
  invoices: Invoice[];
  revenue: RevenueEntry[];
  tasks: Task[];
  ideas: Idea[];
  calendar: CalendarItem[];
  jobs: RepurposeJob[];
  outputs: RepurposeOutput[];
  activities: ActivityEvent[];
  links: LinkCard[];
}

export interface NextAction {
  id: string;
  type: "claim" | "invoice" | "license" | "publish" | "deliverable" | "task";
  title: string;
  detail: string;
  severity: Severity;
  dueAt: string;
  href: string;
}

export interface ContentRow {
  asset: Asset;
  channel?: Channel;
  publishedAt: string;
  views: number;
  engagement: number;
  revenueMinor: number;
  sponsorMinor: number;
}
