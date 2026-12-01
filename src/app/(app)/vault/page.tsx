"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { isAfter, parseISO, subDays } from "date-fns";
import {
  Archive,
  CheckSquare,
  Download,
  FileText,
  Grid2X2,
  Image as ImageIcon,
  List,
  Music,
  Search,
  ShieldCheck,
  Tags,
  Upload,
  Video,
  X,
} from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Modal, ConfirmDialog } from "@/components/ui/dialog";
import { LicenseBadge } from "@/components/ui/status";
import { PlatformMark } from "@/components/platform";
import { useStore } from "@/lib/store";
import { useQuery } from "@/lib/use-query";
import { aggregateLicenseStatus, ASSET_TYPE_LABELS } from "@/lib/domain";
import { bytesLabel, downloadFile, formatDate, toCsv } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { Asset, LicenseKind } from "@/lib/types";

const TYPE_ICONS = {
  video: Video,
  audio: Music,
  image: ImageIcon,
  clip: Video,
  thumbnail: ImageIcon,
  doc: FileText,
};

const MAX_BYTES = 25 * 1024 * 1024;

export default function VaultPage() {
  const { scope, addAsset, archiveAssets, tagAssets, addLicense } = useStore();
  const query = useQuery();
  const [view, setView] = useState<"grid" | "list">("grid");
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [license, setLicense] = useState("all");
  const [channelId, setChannelId] = useState("all");
  const [tag, setTag] = useState("all");
  const [added, setAdded] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const [licenseOpen, setLicenseOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);

  useEffect(() => {
    if (query.upload === "1") {
      setUploadOpen(true);
      window.history.replaceState({}, "", "/vault");
    }
  }, [query.upload]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    scope.assets.forEach((asset) => asset.tags.forEach((item) => set.add(item)));
    return Array.from(set).sort();
  }, [scope.assets]);

  const licenseMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof aggregateLicenseStatus>>();
    scope.assets.forEach((asset) => {
      map.set(
        asset.id,
        aggregateLicenseStatus(scope.licenses.filter((entry) => entry.assetId === asset.id)),
      );
    });
    return map;
  }, [scope.assets, scope.licenses]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return scope.assets
      .filter((asset) => {
        if (showArchived && asset.status !== "archived") return false;
        if (!showArchived && asset.status === "archived") return false;
        if (type !== "all" && asset.type !== type) return false;
        if (channelId === "unassigned" && asset.channelId) return false;
        if (channelId !== "all" && channelId !== "unassigned" && asset.channelId !== channelId) return false;
        if (tag !== "all" && !asset.tags.includes(tag)) return false;
        if (license !== "all" && licenseMap.get(asset.id) !== license) return false;
        if (added !== "all") {
          const days = Number(added);
          if (!isAfter(parseISO(asset.createdAt), subDays(new Date(), days))) return false;
        }
        if (needle && !`${asset.title} ${asset.tags.join(" ")} ${asset.notes ?? ""}`.toLowerCase().includes(needle)) return false;
        return true;
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }, [scope.assets, q, type, channelId, tag, license, added, showArchived, licenseMap]);

  const selectedAssets = scope.assets.filter((asset) => selected.includes(asset.id));
  const activeSelection = selected.filter((id) => scope.assets.some((asset) => asset.id === id));
  const needsAttention = scope.assets.filter((asset) => {
    const status = licenseMap.get(asset.id);
    return asset.status !== "archived" && (status === "missing" || status === "expired" || status === "expiring");
  }).length;
  const totalBytes = scope.assets.reduce((sum, asset) => sum + (asset.sizeBytes ?? 0), 0);

  const toggle = (id: string) => {
    setSelected((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  };
  const clearFilters = () => {
    setQ("");
    setType("all");
    setLicense("all");
    setChannelId("all");
    setTag("all");
    setAdded("all");
    setShowArchived(false);
  };

  const exportCsv = () => {
    const rows = (activeSelection.length ? selectedAssets : filtered).map((asset) => {
      const channel = scope.channels.find((entry) => entry.id === asset.channelId);
      return [
        asset.title,
        ASSET_TYPE_LABELS[asset.type] ?? asset.type,
        asset.status,
        channel?.displayName ?? "",
        licenseMap.get(asset.id) ?? "missing",
        asset.tags.join("; "),
        asset.createdAt,
        asset.sizeBytes ?? "",
      ];
    });
    downloadFile(
      "creator-hub-vault.csv",
      toCsv([
        ["Title", "Type", "Status", "Channel", "License", "Tags", "Created", "Bytes"],
        ...rows,
      ]),
    );
    toast({ title: "Vault exported", description: `${rows.length} assets written to CSV.` });
  };

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow="Library & rights"
        title="Vault"
        subtitle="Every asset, license and usage in one searchable library. Missing rights are surfaced before a claim or a brand deal can hurt you."
        actions={
          <>
            <Button variant="secondary" onClick={exportCsv}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button onClick={() => setUploadOpen(true)}>
              <Upload className="h-4 w-4" /> Upload asset
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[
          { label: "Assets", value: scope.assets.filter((asset) => asset.status !== "archived").length, detail: `${scope.assets.filter((asset) => asset.status === "archived").length} archived`, icon: Grid2X2, tone: "text-accent bg-accent-soft" },
          { label: "Needs rights attention", value: needsAttention, detail: "Missing, expired or expiring", icon: ShieldCheck, tone: "text-danger bg-danger-soft" },
          { label: "Tags in use", value: allTags.length, detail: "Across the whole library", icon: Tags, tone: "text-info bg-info-soft" },
          { label: "Stored size", value: bytesLabel(totalBytes), detail: "Mock file metadata", icon: Archive, tone: "text-warning bg-warning-soft" },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="flex items-center gap-3 p-3.5">
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", item.tone)}>
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted">{item.label}</p>
                <p className="text-lg font-semibold leading-tight tracking-[-0.02em] text-ink num">{item.value}</p>
                <p className="truncate text-[10px] text-muted">{item.detail}</p>
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <div className="border-b border-line p-3 sm:p-4">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Search titles, tags or notes…"
                className="h-9 pl-8 text-xs"
                aria-label="Search assets"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={type} onChange={(event) => setType(event.target.value)} className="h-8 w-[110px] text-xs" aria-label="Asset type">
                <option value="all">All types</option>
                {Object.entries(ASSET_TYPE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </Select>
              <Select value={license} onChange={(event) => setLicense(event.target.value)} className="h-8 w-[128px] text-xs" aria-label="License status">
                <option value="all">Any license</option>
                <option value="active">Active</option>
                <option value="expiring">Expiring</option>
                <option value="expired">Expired</option>
                <option value="missing">Missing</option>
              </Select>
              <Select value={channelId} onChange={(event) => setChannelId(event.target.value)} className="h-8 w-[136px] text-xs" aria-label="Channel">
                <option value="all">All channels</option>
                {scope.channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.displayName}</option>)}
                <option value="unassigned">Unassigned</option>
              </Select>
              <Select value={tag} onChange={(event) => setTag(event.target.value)} className="h-8 w-[118px] text-xs" aria-label="Tag">
                <option value="all">All tags</option>
                {allTags.map((item) => <option key={item} value={item}>{item}</option>)}
              </Select>
              <Select value={added} onChange={(event) => setAdded(event.target.value)} className="h-8 w-[130px] text-xs" aria-label="Added date">
                <option value="all">Any time</option>
                <option value="30">Added · 30d</option>
                <option value="90">Added · 90d</option>
              </Select>
              <div className="flex rounded-lg border border-line bg-white p-0.5">
                <button type="button" onClick={() => setView("grid")} aria-label="Grid view" aria-pressed={view === "grid"} className={cn("rounded-md p-1.5", view === "grid" ? "bg-slate-100 text-ink" : "text-slate-400")}>
                  <Grid2X2 className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => setView("list")} aria-label="List view" aria-pressed={view === "list"} className={cn("rounded-md p-1.5", view === "list" ? "bg-slate-100 text-ink" : "text-slate-400")}>
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
            <span>{filtered.length} assets</span>
            <button type="button" onClick={() => setShowArchived((value) => !value)} className={cn("inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-slate-100", showArchived && "text-accent")}>
              <Archive className="h-3 w-3" /> {showArchived ? "Showing archived only" : "Show archived"}
            </button>
            {q || type !== "all" || license !== "all" || channelId !== "all" || tag !== "all" || added !== "all" || showArchived ? (
              <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 text-accent hover:underline">
                <X className="h-3 w-3" /> Clear filters
              </button>
            ) : null}
            {activeSelection.length ? <span className="font-medium text-accent">{activeSelection.length} selected</span> : null}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Grid2X2}
            title="Nothing in this view"
            description="Adjust the filters, or upload an asset to start building the library."
            primary={<Button size="sm" onClick={() => setUploadOpen(true)}><Upload className="h-3.5 w-3.5" /> Upload asset</Button>}
            secondary={<Button size="sm" variant="secondary" onClick={clearFilters}>Clear filters</Button>}
          />
        ) : view === "grid" ? (
          <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3 2xl:grid-cols-4">
            {filtered.map((asset) => (
              <AssetCard
                key={asset.id}
                asset={asset}
                licenseStatus={licenseMap.get(asset.id) ?? "missing"}
                channel={scope.channels.find((channel) => channel.id === asset.channelId)}
                selected={selected.includes(asset.id)}
                onToggle={() => toggle(asset.id)}
              />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr>
                  <th className="table-th w-8" />
                  <th className="table-th">Asset</th>
                  <th className="table-th">Type</th>
                  <th className="table-th">Channel</th>
                  <th className="table-th">Rights</th>
                  <th className="table-th">Tags</th>
                  <th className="table-th">Added</th>
                  <th className="table-th text-right">Size</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((asset) => {
                  const channel = scope.channels.find((entry) => entry.id === asset.channelId);
                  const Icon = TYPE_ICONS[asset.type];
                  const isSelected = selected.includes(asset.id);
                  return (
                    <tr key={asset.id} className={cn("group", isSelected && "bg-accent-soft/40")}>
                      <td className="table-td">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggle(asset.id)}
                          aria-label={`Select ${asset.title}`}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-accent focus:ring-accent/30"
                        />
                      </td>
                      <td className="table-td">
                        <Link href={`/vault/${asset.id}`} className="flex items-center gap-2.5">
                          <span className="h-8 w-12 shrink-0 overflow-hidden rounded border border-line bg-slate-100">
                            <img src={asset.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                          </span>
                          <span className="min-w-0">
                            <span className="block max-w-[300px] truncate text-xs font-medium text-ink group-hover:text-accent">{asset.title}</span>
                            <span className="mt-0.5 block text-[10px] text-muted">{asset.status}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="table-td">
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <Icon className="h-3.5 w-3.5 text-slate-400" />
                          {ASSET_TYPE_LABELS[asset.type] ?? asset.type}
                        </span>
                      </td>
                      <td className="table-td">
                        {channel ? (
                          <span className="inline-flex items-center gap-1.5 text-xs">
                            <PlatformMark platform={channel.platform} size="xs" />
                            <span className="max-w-[120px] truncate">{channel.displayName}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-muted">Unassigned</span>
                        )}
                      </td>
                      <td className="table-td"><LicenseBadge status={licenseMap.get(asset.id) ?? "missing"} showIcon={false} /></td>
                      <td className="table-td">
                        <span className="flex max-w-[180px] flex-wrap gap-1">
                          {asset.tags.slice(0, 2).map((item) => <span key={item} className="chip">{item}</span>)}
                          {asset.tags.length > 2 ? <span className="text-[10px] text-muted">+{asset.tags.length - 2}</span> : null}
                        </span>
                      </td>
                      <td className="table-td whitespace-nowrap text-xs text-muted">{formatDate(asset.createdAt, "MMM d, yyyy")}</td>
                      <td className="table-td text-right text-xs text-muted num">{bytesLabel(asset.sizeBytes)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {activeSelection.length ? (
        <div className="fixed inset-x-0 bottom-16 z-40 px-3 lg:bottom-4 lg:left-[264px] lg:right-4 lg:px-0">
          <div className="mx-auto flex max-w-3xl flex-col gap-2 rounded-xl border border-line bg-white p-2.5 shadow-pop sm:flex-row sm:items-center">
            <span className="flex items-center gap-2 px-1 text-xs font-semibold text-ink">
              <CheckSquare className="h-4 w-4 text-accent" /> {activeSelection.length} selected
            </span>
            <div className="flex flex-wrap gap-1.5 sm:ml-auto">
              <Button variant="secondary" size="sm" onClick={() => setTagOpen(true)}><Tags className="h-3.5 w-3.5" /> Tag</Button>
              <Button variant="secondary" size="sm" onClick={() => setLicenseOpen(true)}><ShieldCheck className="h-3.5 w-3.5" /> Add license</Button>
              <Button variant="secondary" size="sm" onClick={exportCsv}><Download className="h-3.5 w-3.5" /> Export</Button>
              <Button variant="secondary" size="sm" onClick={() => setArchiveOpen(true)}><Archive className="h-3.5 w-3.5" /> Archive</Button>
              <Button variant="ghost" size="sm" onClick={() => setSelected([])} aria-label="Clear selection"><X className="h-3.5 w-3.5" /></Button>
            </div>
          </div>
        </div>
      ) : null}

      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} onSave={addAsset} />
      <BulkTagDialog
        open={tagOpen}
        onClose={() => setTagOpen(false)}
        count={activeSelection.length}
        onSave={(value) => {
          tagAssets(activeSelection, value);
          setTagOpen(false);
          toast({ title: "Tag applied", description: `${value} added to ${activeSelection.length} assets.` });
        }}
      />
      <BulkLicenseDialog
        open={licenseOpen}
        onClose={() => setLicenseOpen(false)}
        count={activeSelection.length}
        onSave={(input) => {
          activeSelection.forEach((id) => addLicense(id, input));
          setLicenseOpen(false);
          toast({ title: "License added", description: `${input.licensor} ${input.kind} license attached to ${activeSelection.length} assets.` });
        }}
      />
      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => {
          archiveAssets(activeSelection);
          toast({ title: "Assets archived", description: `${activeSelection.length} assets moved out of the active library.` });
          setSelected([]);
          setArchiveOpen(false);
        }}
        title={`Archive ${activeSelection.length} assets?`}
        description="Archived assets stay in the Vault with their licenses and usages, but drop out of active views and rights checks."
        confirmLabel="Archive assets"
        tone="danger"
      />
    </div>
  );
}

function AssetCard({
  asset,
  licenseStatus,
  channel,
  selected,
  onToggle,
}: {
  asset: Asset;
  licenseStatus: ReturnType<typeof aggregateLicenseStatus>;
  channel?: { id: string; platform: Parameters<typeof PlatformMark>[0]["platform"]; displayName: string };
  selected: boolean;
  onToggle: () => void;
}) {
  const Icon = TYPE_ICONS[asset.type];
  return (
    <div className={cn("group relative overflow-hidden rounded-xl border bg-white transition hover:border-slate-300 hover:shadow-card", selected ? "border-accent ring-1 ring-accent/30" : "border-line")}>
      <button
        type="button"
        onClick={onToggle}
        aria-label={`${selected ? "Deselect" : "Select"} ${asset.title}`}
        aria-pressed={selected}
        className={cn(
          "absolute left-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-md border bg-white/95 shadow-sm transition",
          selected ? "border-accent bg-accent text-white" : "border-line text-transparent opacity-0 group-hover:opacity-100 focus:opacity-100",
        )}
      >
        <CheckSquare className="h-3.5 w-3.5" />
      </button>
      <Link href={`/vault/${asset.id}`} className="block">
        <div className="relative aspect-[16/9] overflow-hidden bg-slate-100">
          <img src={asset.thumbnailUrl} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" loading="lazy" />
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur">
            <Icon className="h-2.5 w-2.5" /> {ASSET_TYPE_LABELS[asset.type] ?? asset.type}
          </span>
          {asset.status === "archived" ? (
            <span className="absolute right-2 top-2 rounded-md bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-medium text-white">Archived</span>
          ) : null}
        </div>
      </Link>
      <div className="p-3">
        <Link href={`/vault/${asset.id}`} className="block">
          <p className="line-clamp-1 text-xs font-semibold text-ink group-hover:text-accent">{asset.title}</p>
        </Link>
        <div className="mt-1 flex items-center gap-1.5">
          {channel ? <PlatformMark platform={channel.platform} size="xs" /> : null}
          <span className="truncate text-[10px] text-muted">{channel?.displayName ?? "Unassigned"}</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {asset.tags.slice(0, 3).map((item) => <span key={item} className="chip">{item}</span>)}
          {asset.tags.length > 3 ? <span className="px-1 text-[10px] text-muted">+{asset.tags.length - 3}</span> : null}
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line/70 pt-2">
          <LicenseBadge status={licenseStatus} showIcon={false} />
          <span className="text-[10px] text-muted num">{bytesLabel(asset.sizeBytes)}</span>
        </div>
      </div>
    </div>
  );
}

function UploadDialog({
  open,
  onClose,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (input: { title: string; type: Asset["type"]; sizeBytes?: number; tags?: string[]; notes?: string }) => string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<Asset["type"]>("video");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setFile(null);
      setTitle("");
      setType("video");
      setTags("");
      setNotes("");
      setError("");
    }
  }, [open]);

  const submit = () => {
    if (!file) {
      setError("Choose a file to upload.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`That file is ${bytesLabel(file.size)}. The demo limit is 25 MB.`);
      return;
    }
    if (!title.trim()) {
      setError("Give the asset a title.");
      return;
    }
    onSave({
      title: title.trim(),
      type,
      sizeBytes: file.size,
      tags: tags.split(",").map((item) => item.trim()).filter(Boolean),
      notes: notes.trim() || undefined,
    });
    toast({ title: "Asset uploaded", description: `${title.trim()} is now a draft in the Vault. Add a license to clear the rights warning.` });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Upload an asset"
      description="Metadata only — files never leave this browser in the demo. Maximum 25 MB."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={Boolean(file && file.size > MAX_BYTES)}>Add to Vault</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="video/*,audio/*,image/*,.pdf,.doc,.docx"
            className="sr-only"
            onChange={(event) => {
              const next = event.target.files?.[0] ?? null;
              setFile(next);
              setError("");
              if (next) {
                if (!title.trim()) setTitle(next.name.replace(/\.[^.]+$/, ""));
                if (next.type.startsWith("audio")) setType("audio");
                else if (next.type.startsWith("image")) setType("image");
                else setType("video");
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center transition hover:border-accent/40 hover:bg-accent-soft/40"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-accent shadow-sm"><Upload className="h-4 w-4" /></span>
            <span className="text-xs font-semibold text-ink">{file ? file.name : "Choose a video, audio file or image"}</span>
            <span className="text-[10px] text-muted">{file ? `${bytesLabel(file.size)} · ready to add` : "Up to 25 MB · mock upload"}</span>
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" htmlFor="upload-title">
            <Input id="upload-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Asset title" />
          </Field>
          <Field label="Type" htmlFor="upload-type">
            <Select id="upload-type" value={type} onChange={(event) => setType(event.target.value as Asset["type"])}>
              {Object.entries(ASSET_TYPE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Tags" htmlFor="upload-tags" hint="Comma separated, e.g. sponsored, b-roll, music.">
          <Input id="upload-tags" value={tags} onChange={(event) => setTags(event.target.value)} placeholder="b-roll, sponsored" />
        </Field>
        <Field label="Notes" htmlFor="upload-notes">
          <Textarea id="upload-notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Where did this come from? Any usage constraints?" />
        </Field>
        {error ? <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p> : null}
      </div>
    </Modal>
  );
}

function BulkTagDialog({
  open,
  onClose,
  count,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  count: number;
  onSave: (tag: string) => void;
}) {
  const [value, setValue] = useState("");
  useEffect(() => {
    if (!open) setValue("");
  }, [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Tag ${count} assets`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave(value)} disabled={!value.trim()}>Apply tag</Button>
        </>
      }
    >
      <Field label="Tag" htmlFor="bulk-tag" hint="Existing tags are reused; duplicates are skipped.">
        <Input id="bulk-tag" value={value} onChange={(event) => setValue(event.target.value)} placeholder="e.g. q1-campaign" autoFocus />
      </Field>
    </Modal>
  );
}

function BulkLicenseDialog({
  open,
  onClose,
  count,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  count: number;
  onSave: (input: {
    kind: LicenseKind;
    licensor: string;
    licenseType: "subscription" | "one_time" | "creative_commons" | "owned";
    scopePlatforms: [];
    scopeTerritory: string[];
    monetizationAllowed: boolean;
    startDate: string;
    endDate: string | null;
    note?: string;
  }) => void;
}) {
  const [form, setForm] = useState({
    kind: "music" as LicenseKind,
    licensor: "",
    licenseType: "subscription" as "subscription" | "one_time" | "creative_commons" | "owned",
    endDate: "",
    monetization: true,
  });
  useEffect(() => {
    if (!open) setForm({ kind: "music", licensor: "", licenseType: "subscription", endDate: "", monetization: true });
  }, [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Add a license to ${count} assets`}
      description="The same license record is attached to each selected asset. Existing missing-license placeholders are cleared."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!form.licensor.trim()}
            onClick={() =>
              onSave({
                kind: form.kind,
                licensor: form.licensor.trim(),
                licenseType: form.licenseType,
                scopePlatforms: [],
                scopeTerritory: ["Worldwide"],
                monetizationAllowed: form.monetization,
                startDate: new Date().toISOString().slice(0, 10),
                endDate: form.endDate || null,
                note: "Bulk-added from the Vault library.",
              })
            }
          >
            Attach license
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="License kind" htmlFor="bulk-kind">
          <Select id="bulk-kind" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as LicenseKind })}>
            <option value="music">Music</option>
            <option value="sfx">SFX</option>
            <option value="footage">Footage</option>
            <option value="font">Font</option>
            <option value="image">Image</option>
            <option value="software">Software</option>
            <option value="other">Other</option>
          </Select>
        </Field>
        <Field label="Licensor" htmlFor="bulk-licensor">
          <Input id="bulk-licensor" value={form.licensor} onChange={(event) => setForm({ ...form, licensor: event.target.value })} placeholder="Epidemic Sound" autoFocus />
        </Field>
        <Field label="License type" htmlFor="bulk-type">
          <Select id="bulk-type" value={form.licenseType} onChange={(event) => setForm({ ...form, licenseType: event.target.value as typeof form.licenseType })}>
            <option value="subscription">Subscription</option>
            <option value="one_time">One-time</option>
            <option value="creative_commons">Creative Commons</option>
            <option value="owned">Owned outright</option>
          </Select>
        </Field>
        <Field label="Expires" htmlFor="bulk-end" hint="Leave blank for a perpetual license.">
          <Input id="bulk-end" type="date" value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} />
        </Field>
      </div>
      <label className="mt-3 flex items-center gap-2 text-xs text-slate-600">
        <input type="checkbox" checked={form.monetization} onChange={(event) => setForm({ ...form, monetization: event.target.checked })} className="h-4 w-4 rounded border-slate-300 text-accent" />
        Monetization allowed on all platforms
      </label>
    </Modal>
  );
}
