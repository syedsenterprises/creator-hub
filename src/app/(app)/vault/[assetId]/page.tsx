"use client";

import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  Download,
  FileText,
  Film,
  Link2,
  Music,
  Plus,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { PageHeader, EmptyState, MetaRow } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs } from "@/components/ui/tabs";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Modal, ConfirmDialog } from "@/components/ui/dialog";
import { LicenseBadge, DealStageBadge, ClaimStatusBadge } from "@/components/ui/status";
import { PlatformMark, PlatformChip } from "@/components/platform";
import { useStore } from "@/lib/store";
import { useQuery } from "@/lib/use-query";
import {
  aggregateLicenseStatus,
  ASSET_TYPE_LABELS,
  CLAIM_TYPE_LABELS,
  LICENSE_KIND_LABELS,
  licenseDaysLeft,
  licenseStatusFor,
} from "@/lib/domain";
import { bytesLabel, durationLabel, formatDate, money, percent } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { LicenseKind, LicenseType, License } from "@/lib/types";

const TABS = [
  { id: "licenses", label: "Licenses" },
  { id: "usages", label: "Usages" },
  { id: "claims", label: "Claims" },
  { id: "deals", label: "Deals" },
  { id: "versions", label: "Versions" },
];

export default function AssetDetailPage() {
  const params = useParams<{ assetId: string }>();
  const assetId = Array.isArray(params.assetId) ? params.assetId[0] : params.assetId;
  const router = useRouter();
  const query = useQuery();
  const { scope, addLicense, linkAssetToDeal, archiveAssets } = useStore();
  const [tab, setTab] = useState("licenses");
  const [licenseOpen, setLicenseOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [licenseForm, setLicenseForm] = useState({
    kind: "music" as LicenseKind,
    licensor: "",
    licenseType: "subscription" as LicenseType,
    endDate: "",
    note: "",
  });
  const [dealId, setDealId] = useState("");

  const asset = scope.assets.find((item) => item.id === assetId);

  useEffect(() => {
    if (query.tab) setTab(query.tab);
    if (query.add === "1") {
      setTab("licenses");
      setLicenseOpen(true);
    }
  }, [query.tab, query.add]);

  useEffect(() => {
    if (!linkOpen) return;
    const linked = scope.deliverables.filter((deliverable) => deliverable.assetId === assetId).map((deliverable) => deliverable.dealId);
    const available = scope.deals.find((deal) => !linked.includes(deal.id));
    setDealId(available?.id ?? "");
  }, [linkOpen, scope.deals, scope.deliverables, assetId]);

  if (!asset) {
    return (
      <div className="page-wrap">
        <PageHeader eyebrow="Vault" title="Asset not found" subtitle="This asset may have been removed or belongs to another workspace." />
        <Card>
          <EmptyState
            icon={FileText}
            title="We couldn't find that asset"
            description="It may have been archived or deleted, or the link may belong to a different demo studio."
            primary={<Link href="/vault"><Button>Back to Vault</Button></Link>}
          />
        </Card>
      </div>
    );
  }

  const channel = scope.channels.find((item) => item.id === asset.channelId);
  const licenses = scope.licenses.filter((license) => license.assetId === asset.id);
  const usages = scope.usages.filter((usage) => usage.assetId === asset.id);
  const claims = scope.claims.filter((claim) => claim.assetId === asset.id);
  const deliverables = scope.deliverables.filter((deliverable) => deliverable.assetId === asset.id);
  const linkedDeals = deliverables
    .map((deliverable) => ({ deliverable, deal: scope.deals.find((deal) => deal.id === deliverable.dealId) }))
    .filter((entry) => entry.deal);
  const versions = scope.assets.filter((item) => item.parentAssetId === asset.id);
  const parent = asset.parentAssetId ? scope.assets.find((item) => item.id === asset.parentAssetId) : undefined;
  const licenseStatus = aggregateLicenseStatus(licenses);
  const activeClaims = claims.filter((claim) => claim.status === "open" || claim.status === "disputed");
  const linkedDealIds = new Set(linkedDeals.map((entry) => entry.deal!.id));
  const availableDeals = scope.deals.filter((deal) => !linkedDealIds.has(deal.id));
  const missingLicense = licenses.find((license) => license.status === "missing");

  const counts = {
    licenses: licenses.length,
    usages: usages.length,
    claims: claims.length,
    deals: linkedDeals.length,
    versions: versions.length + (parent ? 1 : 0),
  };

  const previewSrc = asset.fileUrl ?? (["video", "clip", "audio"].includes(asset.type) ? "/samples/sample-clip.mp4" : undefined);

  return (
    <div className="page-wrap">
      <div className="mb-3 flex items-center gap-1.5 text-xs text-muted">
        <Link href="/vault" className="inline-flex items-center gap-1 hover:text-ink">
          <ArrowLeft className="h-3 w-3" /> Vault
        </Link>
        <ChevronRight className="h-3 w-3 text-slate-300" />
        <span className="truncate text-slate-600">{asset.title}</span>
      </div>

      <PageHeader
        eyebrow={ASSET_TYPE_LABELS[asset.type] ?? asset.type}
        title={asset.title}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{channel ? channel.displayName : "Unassigned"}</span>
            <span className="text-slate-300">·</span>
            <span>Added {formatDate(asset.createdAt)}</span>
            <span className="text-slate-300">·</span>
            <span className="capitalize">{asset.status}</span>
          </span>
        }
        actions={
          <>
            {asset.fileUrl ? (
              <a href={asset.fileUrl} download className="inline-flex">
                <Button variant="secondary"><Download className="h-4 w-4" /> Download</Button>
              </a>
            ) : null}
            <Button variant="secondary" onClick={() => setLinkOpen(true)}>
              <Link2 className="h-4 w-4" /> Link to deal
            </Button>
            <Button onClick={() => setLicenseOpen(true)}>
              <Plus className="h-4 w-4" /> Add license
            </Button>
            <Button variant="ghost" size="icon" aria-label="Archive asset" onClick={() => setArchiveOpen(true)}>
              <Archive className="h-4 w-4" />
            </Button>
          </>
        }
      />

      {missingLicense || activeClaims.length ? (
        <div className="mb-4 flex flex-col gap-2 rounded-lg border border-warning/30 bg-warning-soft/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="text-xs font-semibold text-ink">
                {missingLicense ? "Rights are incomplete for this asset" : `${activeClaims.length} active claim${activeClaims.length > 1 ? "s" : ""} on this asset`}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {missingLicense
                  ? "A missing license was flagged. Add proof before repurposing, publishing or licensing this asset to a brand."
                  : "Open the claim to review evidence and build a response packet."}
              </p>
            </div>
          </div>
          {missingLicense ? (
            <Button size="sm" variant="secondary" onClick={() => { setTab("licenses"); setLicenseOpen(true); }}>
              <Plus className="h-3.5 w-3.5" /> Add license
            </Button>
          ) : (
            <Link href={`/claims/${activeClaims[0]?.id}`}>
              <Button size="sm" variant="secondary">Open claim</Button>
            </Link>
          )}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <div className="relative flex min-h-[260px] items-center justify-center bg-slate-950 p-3 sm:min-h-[340px]">
            {asset.type === "image" || asset.type === "thumbnail" ? (
              <img src={asset.thumbnailUrl} alt={asset.title} className="max-h-[420px] w-full rounded-md object-contain" />
            ) : previewSrc ? (
              <div className="w-full max-w-2xl">
                {asset.type === "audio" ? (
                  <div className="rounded-xl border border-white/10 bg-slate-900 p-6">
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-white"><Music className="h-5 w-5" /></span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{asset.title}</p>
                        <p className="text-[11px] text-white/50">{durationLabel(asset.durationSec)} · local sample</p>
                      </div>
                    </div>
                    <audio controls src={previewSrc} className="mt-4 w-full" />
                  </div>
                ) : (
                  <video
                    key={asset.id}
                    controls
                    playsInline
                    poster={asset.thumbnailUrl}
                    src={previewSrc}
                    className="max-h-[420px] w-full rounded-lg bg-black"
                  />
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 py-12 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-white/70"><FileText className="h-5 w-5" /></span>
                <p className="text-xs text-white/60">No visual preview for this document</p>
              </div>
            )}
            <span className="absolute left-3 top-3 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white/80 backdrop-blur">
              {["video", "clip", "audio"].includes(asset.type) && !asset.fileUrl ? "Local sample preview" : ASSET_TYPE_LABELS[asset.type]}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5">
            <LicenseBadge status={licenseStatus} />
            {asset.status === "archived" ? <Badge tone="neutral">Archived</Badge> : null}
            {asset.tags.map((tag) => <span key={tag} className="chip">{tag}</span>)}
            <span className="ml-auto text-[10px] text-muted num">{bytesLabel(asset.sizeBytes)}</span>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle subtitle="Rights, usage and source details.">Asset metadata</CardTitle>
          </CardHeader>
          <CardBody className="divide-y divide-line/60 py-0">
            <MetaRow label="Type">{ASSET_TYPE_LABELS[asset.type] ?? asset.type}</MetaRow>
            <MetaRow label="Status"><span className="capitalize">{asset.status}</span></MetaRow>
            <MetaRow label="Channel">
              {channel ? (
                <Link href="/settings#channels" className="inline-flex items-center gap-1.5 text-accent hover:underline">
                  <PlatformMark platform={channel.platform} size="xs" /> {channel.displayName}
                </Link>
              ) : "Unassigned"}
            </MetaRow>
            {asset.width && asset.height ? <MetaRow label="Dimensions">{asset.width} × {asset.height}</MetaRow> : null}
            {asset.durationSec ? <MetaRow label="Duration">{durationLabel(asset.durationSec)}</MetaRow> : null}
            {asset.sizeBytes ? <MetaRow label="File size">{bytesLabel(asset.sizeBytes)}</MetaRow> : null}
            {asset.publishedAt ? <MetaRow label="Published">{formatDate(asset.publishedAt)}</MetaRow> : null}
            {typeof asset.views30d === "number" ? <MetaRow label="Views (30d)">{asset.views30d.toLocaleString()}</MetaRow> : null}
            {typeof asset.engagementRate === "number" ? <MetaRow label="Engagement">{percent(asset.engagementRate)}</MetaRow> : null}
            {parent ? (
              <MetaRow label="Source asset">
                <Link href={`/vault/${parent.id}`} className="text-accent hover:underline">{parent.title}</Link>
              </MetaRow>
            ) : null}
            <MetaRow label="Asset ID"><span className="font-mono text-[10px]">{asset.id}</span></MetaRow>
            {asset.notes ? <div className="py-3"><p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">Notes</p><p className="mt-1 text-xs leading-5 text-slate-600">{asset.notes}</p></div> : null}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle subtitle="Licenses, usages, claims and brand deliverables attached to this asset.">Rights & relationships</CardTitle>
        </CardHeader>
        <Tabs
          tabs={TABS.map((item) => ({ ...item, count: counts[item.id as keyof typeof counts] }))}
          value={tab}
          onChange={setTab}
          className="px-4"
          ariaLabel="Asset detail sections"
        />
        <CardBody>
          {tab === "licenses" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted">
                  {licenses.length ? "Every license attached to this asset, including inherited and missing placeholders." : "No license records yet."}
                </p>
                <Button size="sm" variant="secondary" onClick={() => setLicenseOpen(true)}><Plus className="h-3.5 w-3.5" /> Add license</Button>
              </div>
              {licenses.map((license) => (
                <LicenseRow key={license.id} license={license} onToast={() => toast({ title: "Proof opened", description: "The demo proof file is a local placeholder." })} />
              ))}
              {licenses.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="No license on file"
                  description="Add a license record so this asset can be safely reused, repurposed or sent to a brand."
                  primary={<Button size="sm" onClick={() => setLicenseOpen(true)}>Add license</Button>}
                />
              ) : null}
            </div>
          ) : null}

          {tab === "usages" ? (
            <div>
              {usages.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse">
                    <thead>
                      <tr>
                        <th className="table-th">Channel</th>
                        <th className="table-th">Usage</th>
                        <th className="table-th">Territory</th>
                        <th className="table-th">Started</th>
                        <th className="table-th">Ends</th>
                        <th className="table-th">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usages.map((usage) => {
                        const usageChannel = scope.channels.find((item) => item.id === usage.channelId);
                        return (
                          <tr key={usage.id}>
                            <td className="table-td">
                              {usageChannel ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <PlatformMark platform={usageChannel.platform} size="xs" /> {usageChannel.displayName}
                                </span>
                              ) : "—"}
                            </td>
                            <td className="table-td capitalize">{usage.usageType.replace(/_/g, " ")}</td>
                            <td className="table-td">{usage.territory}</td>
                            <td className="table-td">{formatDate(usage.startDate)}</td>
                            <td className="table-td">{usage.endDate ? formatDate(usage.endDate) : "Open-ended"}</td>
                            <td className="table-td"><Badge tone={usage.status === "active" ? "success" : "neutral"} dot>{usage.status}</Badge></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState icon={Film} title="No usage recorded" description="Published, scheduled and client-licensed usages will appear here as you connect channels and deals." />
              )}
            </div>
          ) : null}

          {tab === "claims" ? (
            <div className="space-y-2">
              {claims.map((claim) => (
                <Link key={claim.id} href={`/claims/${claim.id}`} className="flex flex-col gap-2 rounded-lg border border-line p-3 transition hover:border-slate-300 hover:bg-slate-50 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ClaimStatusBadge status={claim.status} />
                      <span className="text-xs font-semibold text-ink">{CLAIM_TYPE_LABELS[claim.claimType]}</span>
                      <span className="text-xs text-muted">· {claim.claimant}</span>
                    </div>
                    <p className="mt-1 line-clamp-1 text-[11px] text-muted">{claim.description}</p>
                  </div>
                  <div className="shrink-0 text-left sm:text-right">
                    <p className="text-xs font-medium text-ink">{money(claim.amountWithheldMinor)} withheld</p>
                    <p className="text-[10px] text-muted">Respond by {formatDate(claim.responseDeadline)}</p>
                  </div>
                  <ChevronRight className="hidden h-4 w-4 shrink-0 text-slate-300 sm:block" />
                </Link>
              ))}
              {claims.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="No claims on this asset"
                  description="Content ID, DMCA and takedown claims linked to this asset will appear here."
                  primary={<Link href="/claims"><Button size="sm" variant="secondary">Open claims</Button></Link>}
                />
              ) : null}
            </div>
          ) : null}

          {tab === "deals" ? (
            <div className="space-y-2">
              {linkedDeals.map(({ deliverable, deal }) => (
                <Link key={deliverable.id} href={`/deals/${deal!.id}?tab=deliverables`} className="flex flex-col gap-2 rounded-lg border border-line p-3 transition hover:border-slate-300 hover:bg-slate-50 sm:flex-row sm:items-center">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ background: deal!.logoColor }}>
                    {deal!.brandName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink">{deal!.brandName}</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted">{deliverable.title} · due {formatDate(deliverable.dueDate)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <DealStageBadge stage={deal!.stage} />
                    <span className="text-xs font-semibold text-ink num">{money(deal!.valueMinor)}</span>
                    <ChevronRight className="h-4 w-4 text-slate-300" />
                  </div>
                </Link>
              ))}
              {linkedDeals.length === 0 ? (
                <EmptyState
                  icon={Link2}
                  title="Not linked to a deal yet"
                  description="Link this asset as a deliverable so the brand, contract and invoice stay attached to the work."
                  primary={<Button size="sm" onClick={() => setLinkOpen(true)}>Link to a deal</Button>}
                />
              ) : null}
            </div>
          ) : null}

          {tab === "versions" ? (
            <div className="space-y-2">
              {parent ? (
                <Link href={`/vault/${parent.id}`} className="flex items-center gap-3 rounded-lg border border-line p-2.5 hover:border-slate-300 hover:bg-slate-50">
                  <span className="h-10 w-14 shrink-0 overflow-hidden rounded border border-line">
                    <img src={parent.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink">{parent.title}</p>
                    <p className="text-[10px] text-muted">Source asset · {ASSET_TYPE_LABELS[parent.type]}</p>
                  </div>
                  <Badge tone="neutral">Parent</Badge>
                </Link>
              ) : null}
              {versions.map((version) => (
                <Link key={version.id} href={`/vault/${version.id}`} className="flex items-center gap-3 rounded-lg border border-line p-2.5 hover:border-slate-300 hover:bg-slate-50">
                  <span className="h-10 w-14 shrink-0 overflow-hidden rounded border border-line">
                    <img src={version.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink">{version.title}</p>
                    <p className="text-[10px] text-muted">
                      {ASSET_TYPE_LABELS[version.type]} · {formatDate(version.createdAt)} · {bytesLabel(version.sizeBytes)}
                    </p>
                  </div>
                  <Badge tone="success">Ready</Badge>
                  <ArrowUpRight className="h-3.5 w-3.5 text-slate-300" />
                </Link>
              ))}
              {versions.length === 0 && !parent ? (
                <EmptyState icon={Archive} title="No versions yet" description="Clips created in Repurpose Studio and saved back to Vault are linked here as child versions." primary={<Link href="/studio?new=1"><Button size="sm">Create a clip</Button></Link>} />
              ) : null}
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Modal
        open={licenseOpen}
        onClose={() => setLicenseOpen(false)}
        title="Add a license"
        description="Attach the rights record to this asset. Missing placeholder licenses are replaced."
        footer={
          <>
            <Button variant="secondary" onClick={() => setLicenseOpen(false)}>Cancel</Button>
            <Button
              disabled={!licenseForm.licensor.trim()}
              onClick={() => {
                addLicense(asset.id, {
                  kind: licenseForm.kind,
                  licensor: licenseForm.licensor.trim(),
                  licenseType: licenseForm.licenseType,
                  scopePlatforms: [],
                  scopeTerritory: ["Worldwide"],
                  monetizationAllowed: true,
                  startDate: new Date().toISOString().slice(0, 10),
                  endDate: licenseForm.endDate || null,
                  note: licenseForm.note.trim() || undefined,
                });
                toast({ title: "License added", description: `${licenseForm.licensor.trim()} ${licenseForm.kind} license is now on file.` });
                setLicenseOpen(false);
                setLicenseForm({ kind: "music", licensor: "", licenseType: "subscription", endDate: "", note: "" });
                setTab("licenses");
              }}
            >
              Attach license
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="License kind" htmlFor="lic-kind">
            <Select id="lic-kind" value={licenseForm.kind} onChange={(event) => setLicenseForm({ ...licenseForm, kind: event.target.value as LicenseKind })}>
              <option value="music">Music</option>
              <option value="sfx">SFX</option>
              <option value="footage">Footage</option>
              <option value="font">Font</option>
              <option value="image">Image</option>
              <option value="software">Software</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Licensor" htmlFor="lic-licensor">
            <Input id="lic-licensor" value={licenseForm.licensor} onChange={(event) => setLicenseForm({ ...licenseForm, licensor: event.target.value })} placeholder="Epidemic Sound" autoFocus />
          </Field>
          <Field label="License type" htmlFor="lic-type">
            <Select id="lic-type" value={licenseForm.licenseType} onChange={(event) => setLicenseForm({ ...licenseForm, licenseType: event.target.value as LicenseType })}>
              <option value="subscription">Subscription</option>
              <option value="one_time">One-time</option>
              <option value="creative_commons">Creative Commons</option>
              <option value="owned">Owned outright</option>
            </Select>
          </Field>
          <Field label="Expires" htmlFor="lic-end" hint="Leave blank for perpetual use.">
            <Input id="lic-end" type="date" value={licenseForm.endDate} onChange={(event) => setLicenseForm({ ...licenseForm, endDate: event.target.value })} />
          </Field>
        </div>
        <div className="mt-3">
          <Field label="Note" htmlFor="lic-note" hint="Scope, attribution requirements or proof location.">
            <Textarea id="lic-note" rows={2} value={licenseForm.note} onChange={(event) => setLicenseForm({ ...licenseForm, note: event.target.value })} />
          </Field>
        </div>
        <p className="mt-3 rounded-lg border border-line bg-slate-50 px-3 py-2 text-[11px] text-muted">
          Applies worldwide on all platforms with monetization allowed. This demo records metadata only; no proof file is uploaded.
        </p>
      </Modal>

      <Modal
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title="Link asset to a deal"
        description="Creates a deliverable on the selected brand deal and connects the asset, contract and invoice trail."
        footer={
          <>
            <Button variant="secondary" onClick={() => setLinkOpen(false)}>Cancel</Button>
            <Button
              disabled={!dealId}
              onClick={() => {
                linkAssetToDeal(asset.id, dealId);
                const deal = scope.deals.find((item) => item.id === dealId);
                toast({ title: "Linked to deal", description: `${asset.title} added to ${deal?.brandName ?? "the deal"} deliverables.` });
                setLinkOpen(false);
                setTab("deals");
              }}
            >
              Link asset
            </Button>
          </>
        }
      >
        {availableDeals.length ? (
          <div className="space-y-1.5">
            {availableDeals.map((deal) => (
              <label key={deal.id} className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 transition", dealId === deal.id ? "border-accent bg-accent-soft/60" : "border-line hover:bg-slate-50")}>
                <input type="radio" name="deal" value={deal.id} checked={dealId === deal.id} onChange={() => setDealId(deal.id)} className="h-3.5 w-3.5 text-accent" />
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[9px] font-bold text-white" style={{ background: deal.logoColor }}>
                  {deal.brandName.slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-ink">{deal.brandName}</span>
                  <span className="block text-[10px] text-muted">{deal.stage.replace(/_/g, " ")} · {money(deal.valueMinor)} · due {formatDate(deal.dueDate)}</span>
                </span>
                <DealStageBadge stage={deal.stage} />
              </label>
            ))}
          </div>
        ) : (
          <EmptyState icon={Link2} title="Every deal already has this asset" description="Create another deal to attach this asset somewhere new." primary={<Link href="/deals?new=1"><Button size="sm">Create a deal</Button></Link>} />
        )}
      </Modal>

      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => {
          archiveAssets([asset.id]);
          toast({ title: "Asset archived", description: `${asset.title} was moved out of the active library.` });
          setArchiveOpen(false);
          router.push("/vault");
        }}
        title="Archive this asset?"
        description="The asset, its licenses and its usage history stay in the Vault, but it drops out of active lists and rights checks."
        confirmLabel="Archive asset"
        tone="danger"
      />
    </div>
  );
}

function LicenseRow({ license, onToast }: { license: License; onToast: () => void }) {
  const days = licenseDaysLeft(license);
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              {license.kind === "music" ? <Music className="h-3.5 w-3.5 text-slate-400" /> : <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />}
              {LICENSE_KIND_LABELS[license.kind] ?? license.kind} · {license.licensor}
            </span>
            <LicenseBadge status={licenseStatusFor(license)} daysLeft={days} />
            {license.sourceLicenseId ? <Badge tone="neutral">Inherited</Badge> : null}
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {license.licenseType.replace(/_/g, " ")} · {license.scopePlatforms.length ? license.scopePlatforms.map((platform) => platform).join(", ") : "All platforms"} ·{" "}
            {license.scopeTerritory.join(", ") || "Worldwide"} · {license.monetizationAllowed ? "Monetization allowed" : "No monetization"}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {formatDate(license.startDate)} → {license.endDate ? formatDate(license.endDate) : "Perpetual"}
            {days !== null && days >= 0 ? ` · ${days} days left` : days !== null ? " · expired" : ""}
          </p>
          {license.note ? <p className="mt-1.5 rounded bg-slate-50 px-2 py-1.5 text-[11px] leading-5 text-slate-600">{license.note}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <PlatformChip platform={license.scopePlatforms[0] ?? "other"} />
          {license.proofFileUrl ? (
            <Button size="sm" variant="ghost" onClick={onToast}><FileText className="h-3.5 w-3.5" /> Proof</Button>
          ) : (
            <Badge tone="warning">No proof file</Badge>
          )}
        </div>
      </div>
    </div>
  );
}
