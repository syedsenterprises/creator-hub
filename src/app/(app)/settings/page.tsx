"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Ban,
  Bot,
  Check,
  Database,
  Download,
  Heart,
  KeyRound,
  Link2,
  Palette,
  Play,
  Plug,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Upload,
  UserRound,
  Wand2,
  Zap,
} from "lucide-react";
import { PageHeader, EmptyState, Divider, MetaRow } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Field, Toggle } from "@/components/ui/input";
import { Modal, ConfirmDialog } from "@/components/ui/dialog";
import { PlatformMark } from "@/components/platform";
import { MAX_BACKUP_BYTES } from "@/lib/backup-validation";
import { normalizeBackup, useStore } from "@/lib/store";
import { loadAgentSettings, saveAgentSettings, type AgentSettings } from "@/lib/agent-settings";
import { nextActions, weeklyDigest, type Digest } from "@/lib/rules";
import {
  CHANNEL_CATALOG,
  CREATOR_TYPES,
  PLATFORMS,
} from "@/lib/domain";
import { compactNumber, downloadFile, formatDate, initials } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { BrandKit, Channel, CreatorType, Platform } from "@/lib/types";

const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD"];

const TIMEZONES = [
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

const ACCENTS = ["#4F46E5", "#0284C7", "#059669", "#D97706", "#DC2626", "#7C3AED", "#0F172A"];

const FONTS: BrandKit["font"][] = ["Inter", "Space Grotesk", "DM Sans", "Sora"];

export default function SettingsPage() {
  const router = useRouter();
  const {
    state,
    workspace,
    scope,
    updateWorkspace,
    updateBrandKit,
    connectChannel,
    disconnectChannel,
    resetDemo,
    replaceState,
  } = useStore();

  const [profile, setProfile] = useState({
    name: workspace.name,
    creatorType: workspace.creatorType,
    currency: workspace.currency,
    timezone: workspace.timezone,
    tagline: workspace.tagline,
  });
  const [profileError, setProfileError] = useState("");
  const [brand, setBrand] = useState<BrandKit>({ ...workspace.brandKit });
  const [brandDirty, setBrandDirty] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectError, setConnectError] = useState("");
  const [connectForm, setConnectForm] = useState({
    platform: "youtube" as Platform,
    handle: "",
    displayName: "",
    followers: "10000",
  });
  const [disconnectTarget, setDisconnectTarget] = useState<Channel | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [sponsor, setSponsor] = useState(workspace.sponsorHandle ?? "syedsenterprises");
  const [sponsorError, setSponsorError] = useState("");
  const [agentSettings, setAgentSettings] = useState<AgentSettings>(() => loadAgentSettings());
  const [digest, setDigest] = useState<Digest | null>(null);
  const [importError, setImportError] = useState("");

  useEffect(() => {
    setProfile({
      name: workspace.name,
      creatorType: workspace.creatorType,
      currency: workspace.currency,
      timezone: workspace.timezone,
      tagline: workspace.tagline,
    });
    setBrand({ ...workspace.brandKit });
    setBrandDirty(false);
    setProfileError("");
    setSponsor(workspace.sponsorHandle ?? "syedsenterprises");
    setSponsorError("");
  }, [workspace.id, workspace.name, workspace.creatorType, workspace.currency, workspace.timezone, workspace.tagline, workspace.brandKit, workspace.sponsorHandle]);

  const availablePlatforms = useMemo(
    () => (Object.keys(PLATFORMS) as Platform[]).filter((platform) => !scope.channels.some((channel) => channel.platform === platform)),
    [scope.channels],
  );

  const channels = [...scope.channels].sort((a, b) => {
    if (a.status === b.status) return a.platform < b.platform ? -1 : 1;
    return a.status === "mock_connected" ? -1 : 1;
  });

  const connectedCount = scope.channels.filter((channel) => channel.status === "mock_connected").length;
  const profileDirty =
    profile.name !== workspace.name ||
    profile.creatorType !== workspace.creatorType ||
    profile.currency !== workspace.currency ||
    profile.timezone !== workspace.timezone ||
    profile.tagline !== workspace.tagline;

  const openConnect = () => {
    const platform = availablePlatforms[0] ?? "youtube";
    const catalog = CHANNEL_CATALOG.find((item) => item.platform === platform);
    setConnectForm({
      platform,
      handle: catalog?.handle ?? "",
      displayName: catalog?.displayName ?? PLATFORMS[platform].label,
      followers: String(catalog?.followerCount ?? 10000),
    });
    setConnectError("");
    setConnectOpen(true);
  };

  const changePlatform = (platform: Platform) => {
    const catalog = CHANNEL_CATALOG.find((item) => item.platform === platform);
    setConnectForm({
      platform,
      handle: catalog?.handle ?? "",
      displayName: catalog?.displayName ?? PLATFORMS[platform].label,
      followers: String(catalog?.followerCount ?? 10000),
    });
    setConnectError("");
  };

  const saveProfile = () => {
    if (profile.name.trim().length < 2) {
      setProfileError("Workspace name needs at least two characters.");
      return;
    }
    updateWorkspace({
      name: profile.name.trim(),
      creatorType: profile.creatorType,
      currency: profile.currency,
      timezone: profile.timezone,
      tagline: profile.tagline.trim(),
    });
    setProfileError("");
    toast({ title: "Workspace saved", description: "Name, preset and locale are updated across the shell." });
  };

  const saveBrand = () => {
    updateBrandKit(brand);
    setBrandDirty(false);
    toast({ title: "Brand kit saved", description: "New Studio jobs will pick up these styles." });
  };

  const saveSponsor = () => {
    const handle = sponsor.trim();
    if (!/^[a-zA-Z0-9]([a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(handle)) {
      setSponsorError("Enter a valid GitHub username — letters, numbers and hyphens only.");
      return;
    }
    updateWorkspace({ sponsorHandle: handle });
    setSponsorError("");
    toast({ title: "Support link saved", description: `Donations now point to github.com/sponsors/${handle}.` });
  };

  const updateAgentSetting = (next: AgentSettings) => {
    setAgentSettings(next);
    saveAgentSettings(next);
  };

  const setHelper = (key: keyof AgentSettings["helpers"], value: boolean) =>
    updateAgentSetting({ ...agentSettings, helpers: { ...agentSettings.helpers, [key]: value } });

  const setAutomation = (key: keyof AgentSettings["automations"], value: boolean) =>
    updateAgentSetting({ ...agentSettings, automations: { ...agentSettings.automations, [key]: value } });

  const runDigest = () => {
    const actions = nextActions(scope);
    setDigest(weeklyDigest(scope, actions));
    toast({ title: "Weekly digest ready", description: "Generated from this week's money, rights and delivery signals." });
  };

  const exportBackup = () => {
    downloadFile(
      `creator-hub-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      "application/json",
    );
    toast({ title: "Backup exported", description: "Your full workspace data, as a JSON file." });
  };

  const importBackup = (file: File | undefined) => {
    if (!file) return;
    setImportError("");
    // F2: reject oversized backups before reading them into memory.
    if (file.size > MAX_BACKUP_BYTES) {
      setImportError(
        `That backup is ${(file.size / 1024 / 1024).toFixed(1)} MB — backups over 2 MB are rejected. Nothing was changed.`,
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const restored = normalizeBackup(String(reader.result ?? ""));
      if (!restored) {
        setImportError("That file isn't a valid Creator Hub backup (version 1 or 2). Nothing was changed.");
        return;
      }
      replaceState(restored);
      toast({ title: "Backup restored", description: `${restored.workspaces.length} workspace(s) loaded from the file.` });
    };
    reader.onerror = () => setImportError("The file couldn't be read. Try again.");
    reader.readAsText(file);
  };

  const submitConnect = () => {
    if (!connectForm.handle.trim()) {
      setConnectError("Add the channel handle.");
      return;
    }
    const followers = Number(connectForm.followers);
    if (!Number.isFinite(followers) || followers < 0) {
      setConnectError("Follower count must be a positive number.");
      return;
    }
    connectChannel({
      platform: connectForm.platform,
      handle: connectForm.handle.trim(),
      displayName: connectForm.displayName.trim() || PLATFORMS[connectForm.platform].label,
      followerCount: Math.round(followers),
    });
    setConnectOpen(false);
    toast({
      title: `${PLATFORMS[connectForm.platform].label} connected`,
      description: "Mock connection — 90 days of synthetic metrics were added.",
    });
  };

  return (
    <div className="page-wrap">
      <PageHeader
        title="Settings"
        subtitle="Workspace identity, channels, brand kit, support, agent options, automations and data. Everything stays in this browser."
        eyebrow="Workspace"
        actions={
          <Button onClick={saveProfile} disabled={!profileDirty}>
            <Save className="h-4 w-4" /> Save workspace
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle subtitle="Used across the sidebar, documents and generated clips.">Workspace profile</CardTitle>
              <Badge tone="neutral">{CREATOR_TYPES.find((item) => item.id === workspace.creatorType)?.short}</Badge>
            </CardHeader>
            <CardBody className="space-y-4">
              <div className="flex items-center gap-3 rounded-lg border border-line bg-slate-50/60 px-3 py-2.5">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-sm font-semibold text-white"
                  style={{ backgroundColor: brand.accentColor }}
                >
                  {initials(profile.name || workspace.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{profile.name || "Untitled workspace"}</p>
                  <p className="text-[11px] text-muted">
                    {CREATOR_TYPES.find((item) => item.id === profile.creatorType)?.label} · {profile.currency} ·{" "}
                    {profile.timezone.split("/").pop()?.replace("_", " ")}
                  </p>
                </div>
              </div>
              <Field label="Workspace name" htmlFor="settings-name">
                <Input
                  id="settings-name"
                  value={profile.name}
                  onChange={(event) => setProfile((prev) => ({ ...prev, name: event.target.value }))}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Creator preset" htmlFor="settings-type" hint="Shapes the starter modules and metrics.">
                  <Select
                    id="settings-type"
                    value={profile.creatorType}
                    onChange={(event) => setProfile((prev) => ({ ...prev, creatorType: event.target.value as CreatorType }))}
                  >
                    {CREATOR_TYPES.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Reporting currency" htmlFor="settings-currency">
                  <Select
                    id="settings-currency"
                    value={profile.currency}
                    onChange={(event) => setProfile((prev) => ({ ...prev, currency: event.target.value }))}
                  >
                    {CURRENCIES.map((currency) => (
                      <option key={currency} value={currency}>
                        {currency}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Timezone" htmlFor="settings-timezone">
                  <Select
                    id="settings-timezone"
                    value={profile.timezone}
                    onChange={(event) => setProfile((prev) => ({ ...prev, timezone: event.target.value }))}
                  >
                    {TIMEZONES.map((timezone) => (
                      <option key={timezone} value={timezone}>
                        {timezone.replace("_", " ")}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Tagline" htmlFor="settings-tagline">
                  <Input
                    id="settings-tagline"
                    value={profile.tagline}
                    onChange={(event) => setProfile((prev) => ({ ...prev, tagline: event.target.value }))}
                    placeholder="What the workspace is about"
                  />
                </Field>
              </div>
              <div className="rounded-lg border border-line bg-slate-50/60 px-3 py-2.5 text-[11px] leading-4 text-muted">
                Demo ledger amounts are stored in USD. The currency setting labels new invoices and exports; existing
                seed entries stay in USD for consistency.
              </div>
              {profileError ? <p className="text-xs font-medium text-danger">{profileError}</p> : null}
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-muted">
                  <KeyRound className="mr-1 inline h-3 w-3" />
                  Workspace ID {workspace.id}
                </p>
                <Button variant="secondary" onClick={saveProfile} disabled={!profileDirty}>
                  <Save className="h-4 w-4" /> Save changes
                </Button>
              </div>
            </CardBody>
          </Card>

          <Card id="channels" className="scroll-mt-24">
            <CardHeader>
              <CardTitle
                subtitle="Mock connections only — no OAuth, tokens or platform APIs."
                action={
                  <Button size="sm" onClick={openConnect} disabled={availablePlatforms.length === 0}>
                    <Plug className="h-3.5 w-3.5" /> Connect channel
                  </Button>
                }
              >
                Channels
              </CardTitle>
            </CardHeader>
            {channels.length === 0 ? (
              <EmptyState
                icon={Link2}
                title="No channels connected"
                description="Add a mock channel so analytics, calendar and revenue have somewhere to land."
                primary={
                  <Button onClick={openConnect} disabled={availablePlatforms.length === 0}>
                    <Plug className="h-4 w-4" /> Connect channel
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-line/70">
                {channels.map((channel) => {
                  const connected = channel.status === "mock_connected";
                  return (
                    <li key={channel.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                      <PlatformMark platform={channel.platform} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                          {channel.displayName}
                          {connected ? (
                            <Badge tone="success" dot>
                              Mock connected
                            </Badge>
                          ) : (
                            <Badge tone="neutral" dot>
                              Disconnected
                            </Badge>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-muted">
                          {channel.handle} · {compactNumber(channel.followerCount)} {channel.followerLabel} · synced{" "}
                          {formatDate(channel.lastSyncedAt, "MMM d, h:mm a")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Link href="/analytics">
                          <Button variant="ghost" size="sm">
                            Analytics <ArrowUpRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                        {connected ? (
                          <Button variant="secondary" size="sm" onClick={() => setDisconnectTarget(channel)}>
                            <Ban className="h-3.5 w-3.5" /> Disconnect
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <CardBody className="border-t border-line/70 py-3 text-[11px] text-muted">
              {connectedCount} connected · {scope.channels.length - connectedCount} disconnected · Connections are
              simulated, and disconnect keeps historical data in place.
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="Visible in the Studio preview, claim packets and exported documents.">Brand kit</CardTitle>
              {brandDirty ? <Badge tone="warning">Unsaved</Badge> : null}
            </CardHeader>
            <CardBody className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_220px]">
              <div className="space-y-4">
                <div>
                  <p className="label-text mb-1.5">Accent color</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENTS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Use ${color}`}
                        aria-pressed={brand.accentColor === color}
                        onClick={() => {
                          setBrand((prev) => ({ ...prev, accentColor: color }));
                          setBrandDirty(true);
                        }}
                        className={cn(
                          "flex h-7 w-7 items-center justify-center rounded-full border-2 transition",
                          brand.accentColor === color ? "border-slate-900" : "border-transparent hover:scale-105",
                        )}
                        style={{ background: color }}
                      >
                        {brand.accentColor === color ? <Check className="h-3.5 w-3.5 text-white" /> : null}
                      </button>
                    ))}
                    <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:border-slate-300">
                      <Palette className="h-3.5 w-3.5" /> Custom
                      <input
                        type="color"
                        value={brand.accentColor}
                        onChange={(event) => {
                          setBrand((prev) => ({ ...prev, accentColor: event.target.value }));
                          setBrandDirty(true);
                        }}
                        className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Typeface" htmlFor="brand-font">
                    <Select
                      id="brand-font"
                      value={brand.font}
                      onChange={(event) => {
                        setBrand((prev) => ({ ...prev, font: event.target.value as BrandKit["font"] }));
                        setBrandDirty(true);
                      }}
                    >
                      {FONTS.map((font) => (
                        <option key={font} value={font}>
                          {font}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Logo wordmark" htmlFor="brand-logo">
                    <Input
                      id="brand-logo"
                      value={brand.logoText}
                      onChange={(event) => {
                        setBrand((prev) => ({ ...prev, logoText: event.target.value }));
                        setBrandDirty(true);
                      }}
                      placeholder={workspace.name}
                    />
                  </Field>
                </div>
                <div className="flex justify-end">
                  <Button variant="secondary" onClick={saveBrand} disabled={!brandDirty}>
                    <Save className="h-4 w-4" /> Save brand kit
                  </Button>
                </div>
              </div>
              <div className="rounded-xl border border-line bg-slate-50/70 p-3">
                <p className="text-[10px] font-medium uppercase tracking-wide text-muted">Preview</p>
                <div className="mt-2 overflow-hidden rounded-lg bg-white shadow-sm">
                  <div className="h-16 w-full" style={{ background: `linear-gradient(120deg, ${brand.accentColor}, #0f172a)` }} />
                  <div className="px-3 pb-3">
                    <div
                      className="-mt-4 flex h-8 w-8 items-center justify-center rounded-lg border-2 border-white text-[10px] font-semibold text-white shadow-sm"
                      style={{ backgroundColor: brand.accentColor }}
                    >
                      {initials(brand.logoText || workspace.name)}
                    </div>
                    <p className="mt-2 text-[12px] font-semibold text-ink" style={{ fontFamily: brand.font }}>
                      {brand.logoText || workspace.name}
                    </p>
                    <p className="text-[10px] text-muted">Clip caption preview</p>
                    <div className="mt-2 rounded-md bg-slate-900 px-2 py-1.5">
                      <p className="text-[10px] font-semibold leading-4 text-white" style={{ fontFamily: brand.font }}>
                        <span className="rounded px-1" style={{ backgroundColor: brand.accentColor }}>
                          This is the hook
                        </span>{" "}
                        with bold captions.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Account</CardTitle>
            </CardHeader>
            <CardBody>
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-accent">
                  <UserRound className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{workspace.name} owner</p>
                  <p className="text-[11px] text-muted">Demo profile · local only</p>
                </div>
              </div>
              <Divider />
              <MetaRow label="Workspace ID">{workspace.id}</MetaRow>
              <MetaRow label="Preset">{CREATOR_TYPES.find((item) => item.id === workspace.creatorType)?.label}</MetaRow>
              <MetaRow label="Created">{formatDate(workspace.createdAt)}</MetaRow>
              <MetaRow label="Storage">Browser localStorage</MetaRow>
              <Divider />
              <p className="flex items-start gap-2 text-[11px] leading-5 text-muted">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                No real accounts, OAuth tokens or payment credentials exist in this demo.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="Donations go through GitHub Sponsors — free, and Creator Hub takes no cut.">
                Support
              </CardTitle>
            </CardHeader>
            <CardBody className="space-y-3">
              <p className="flex items-start gap-2 text-[11px] leading-5 text-muted">
                <Heart className="mt-0.5 h-3.5 w-3.5 shrink-0 text-pink-500" />
                Your public page (/creator) shows a donate button. Set the GitHub username that receives the
                sponsorships.
              </p>
              <Field label="GitHub Sponsors username" htmlFor="settings-sponsor">
                <Input
                  id="settings-sponsor"
                  value={sponsor}
                  onChange={(event) => setSponsor(event.target.value)}
                  placeholder="syedsenterprises"
                />
              </Field>
              {sponsorError ? <p className="text-xs font-medium text-danger">{sponsorError}</p> : null}
              <div className="flex items-center justify-between gap-2">
                <a
                  href={`https://github.com/sponsors/${sponsor.trim() || "syedsenterprises"}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-w-0 items-center gap-1 truncate text-xs font-medium text-accent hover:underline"
                >
                  github.com/sponsors/{sponsor.trim() || "syedsenterprises"}
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </a>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={saveSponsor}
                  disabled={sponsor.trim() === (workspace.sponsorHandle ?? "")}
                >
                  <Save className="h-3.5 w-3.5" /> Save
                </Button>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="Everything is simulated, so the demo can be reset cleanly.">Demo controls</CardTitle>
            </CardHeader>
            <CardBody className="space-y-2">
              <Button variant="secondary" className="w-full" onClick={() => router.push("/onboarding")}>
                <Wand2 className="h-4 w-4" /> Replay onboarding
              </Button>
              <Button variant="ghost" className="w-full" onClick={() => setResetOpen(true)}>
                <RotateCcw className="h-4 w-4" /> Reset demo data
              </Button>
              <Divider />
              <p className="flex items-start gap-2 text-[11px] leading-5 text-muted">
                <Database className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Resetting restores the three seeded workspaces and clears any local edits, claims packets and generated
                clips.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="On-device helpers on the Agent page. They draft text from your data — no keys, no cloud.">
                Agent options
              </CardTitle>
            </CardHeader>
            <CardBody className="space-y-3.5">
              <Toggle
                checked={agentSettings.helpers.dealReply}
                onChange={(value) => setHelper("dealReply", value)}
                label="Deal reply drafts"
                description="Draft replies to brands, tuned to each deal's stage and value."
              />
              <Toggle
                checked={agentSettings.helpers.claimSummary}
                onChange={(value) => setHelper("claimSummary", value)}
                label="Claim summaries"
                description="Plain-language summary of a claim, your position, and the next step."
              />
              <Toggle
                checked={agentSettings.helpers.invoiceReminder}
                onChange={(value) => setHelper("invoiceReminder", value)}
                label="Invoice reminders"
                description="Polite nudges for unpaid or overdue invoices."
              />
              <Toggle
                checked={agentSettings.helpers.contentIdeas}
                onChange={(value) => setHelper("contentIdeas", value)}
                label="Content ideas"
                description="Ideas built from your best-performing work."
              />
              <p className="flex items-start gap-2 text-[11px] leading-5 text-muted">
                <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                The agent never sends anything. Every draft is yours to edit before it goes out.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="Built-in rules that watch your workspace. They run when you ask — nothing runs in the background.">
                Automations
              </CardTitle>
            </CardHeader>
            <CardBody className="space-y-3.5">
              <Toggle
                checked={agentSettings.automations.weeklyDigest}
                onChange={(value) => setAutomation("weeklyDigest", value)}
                label="Weekly digest"
                description="Wins, risks and the single most important action this week."
              />
              <Toggle
                checked={agentSettings.automations.overdueInvoices}
                onChange={(value) => setAutomation("overdueInvoices", value)}
                label="Overdue invoice watch"
                description="Flags invoices past their due date in Home and the notification bell."
              />
              <Toggle
                checked={agentSettings.automations.licenseExpiry}
                onChange={(value) => setAutomation("licenseExpiry", value)}
                label="License expiry watch"
                description="Flags licenses expiring within 30 days, and expired ones."
              />
              <Toggle
                checked={agentSettings.automations.claimDeadlines}
                onChange={(value) => setAutomation("claimDeadlines", value)}
                label="Claim deadline watch"
                description="Flags open claims by their response deadline, soonest first."
              />
              <Button
                variant="secondary"
                className="w-full"
                onClick={runDigest}
                disabled={!agentSettings.automations.weeklyDigest}
              >
                <Play className="h-4 w-4" /> Run weekly digest now
              </Button>
              {!agentSettings.automations.weeklyDigest ? (
                <p className="text-[11px] text-muted">Enable the weekly digest automation to run it.</p>
              ) : null}
              {digest ? (
                <div className="space-y-2 rounded-lg border border-line bg-slate-50/60 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Digest</p>
                  {digest.wins.map((win) => (
                    <p key={win.title} className="text-xs leading-5 text-slate-700">
                      <span className="font-semibold text-ink">{win.title}</span> — {win.detail}
                    </p>
                  ))}
                  {digest.risks.map((risk) => (
                    <p key={risk.id} className="text-xs leading-5 text-slate-700">
                      <span className="font-semibold text-danger">Risk: </span>
                      {risk.title} — {risk.detail}
                    </p>
                  ))}
                  {digest.action ? (
                    <p className="text-xs leading-5 text-slate-700">
                      <span className="font-semibold text-accent">Next: </span>
                      {digest.action.title}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="Your data lives in this browser. Back it up before clearing site data.">
                Data
              </CardTitle>
            </CardHeader>
            <CardBody className="space-y-2">
              <Button variant="secondary" className="w-full" onClick={exportBackup}>
                <Download className="h-4 w-4" /> Export backup (JSON)
              </Button>
              <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50">
                <Upload className="h-4 w-4" /> Import backup (JSON)
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(event) => {
                    importBackup(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </label>
              {importError ? <p className="text-xs font-medium text-danger">{importError}</p> : null}
              <p className="flex items-start gap-2 text-[11px] leading-5 text-muted">
                <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Import replaces everything in this browser with the backup file. Only import
                files from people you trust, and never import a backup larger than 2 MB.
                Version 1 and 2 backups are accepted; items that fail validation are
                dropped, never stored.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>What&apos;s simulated</CardTitle>
            </CardHeader>
            <CardBody className="space-y-2">
              {[
                "Platform connections and metrics",
                "Video repurposing and clip rendering",
                "Contracts, e-sign and invoices",
                "Payments and payouts",
                "Claim evidence packets",
              ].map((item) => (
                <p key={item} className="flex items-center gap-2 text-[11px] text-slate-600">
                  <Check className="h-3.5 w-3.5 shrink-0 text-success" /> {item}
                </p>
              ))}
              <Link href="/home" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                Back to dashboard <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </CardBody>
          </Card>
        </div>
      </div>

      <Modal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        title="Connect a channel"
        description="This creates a mock connection with 90 days of synthetic metrics. No OAuth or platform login is involved."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConnectOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submitConnect}>
              <Plug className="h-4 w-4" /> Connect
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Platform" htmlFor="connect-platform">
            <Select
              id="connect-platform"
              value={connectForm.platform}
              onChange={(event) => changePlatform(event.target.value as Platform)}
            >
              {availablePlatforms.map((platform) => (
                <option key={platform} value={platform}>
                  {PLATFORMS[platform].label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Handle" htmlFor="connect-handle">
              <Input
                id="connect-handle"
                value={connectForm.handle}
                onChange={(event) => setConnectForm((prev) => ({ ...prev, handle: event.target.value }))}
                placeholder="@yourhandle"
              />
            </Field>
            <Field label={`${PLATFORMS[connectForm.platform].followerLabel} (approx.)`} htmlFor="connect-followers">
              <Input
                id="connect-followers"
                type="number"
                min="0"
                value={connectForm.followers}
                onChange={(event) => setConnectForm((prev) => ({ ...prev, followers: event.target.value }))}
              />
            </Field>
          </div>
          <Field label="Display name" htmlFor="connect-name">
            <Input
              id="connect-name"
              value={connectForm.displayName}
              onChange={(event) => setConnectForm((prev) => ({ ...prev, displayName: event.target.value }))}
            />
          </Field>
          <div className="flex items-start gap-2 rounded-lg border border-sky-100 bg-info-soft/60 px-3 py-2.5">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info" />
            <p className="text-[11px] leading-4 text-sky-900/80">
              Metrics are generated deterministically from the follower count, so charts and reports update immediately.
            </p>
          </div>
          {connectError ? <p className="text-xs font-medium text-danger">{connectError}</p> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        onClose={() => setDisconnectTarget(null)}
        onConfirm={() => {
          if (!disconnectTarget) return;
          disconnectChannel(disconnectTarget.id);
          toast({
            title: `${disconnectTarget.displayName} disconnected`,
            description: "Historical assets, revenue and analytics stay in the workspace.",
            variant: "warning",
          });
          setDisconnectTarget(null);
        }}
        title="Disconnect this channel?"
        description={
          disconnectTarget
            ? `${disconnectTarget.displayName} (${disconnectTarget.handle}) will stop being treated as an active connection. Historical metrics and content remain in the demo.`
            : undefined
        }
        confirmLabel="Disconnect"
        tone="danger"
      />

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => {
          resetDemo();
          setResetOpen(false);
          toast({ title: "Demo reset", description: "Seeded workspaces and data are back to their original state." });
          router.push("/home");
        }}
        title="Reset the demo?"
        description="All local edits, generated clips, claim packets, invoices and workspace changes will be replaced by the original seeded data. This cannot be undone."
        confirmLabel="Reset demo data"
        tone="danger"
      />
    </div>
  );
}
