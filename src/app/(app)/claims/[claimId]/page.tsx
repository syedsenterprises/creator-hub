"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  PencilLine,
  Printer,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  TimerReset,
  Wallet,
} from "lucide-react";
import { PageHeader, EmptyState, MetaRow, Divider, Progress } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Textarea } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/dialog";
import { ClaimStatusBadge } from "@/components/ui/status";
import { PlatformMark } from "@/components/platform";
import { useStore } from "@/lib/store";
import {
  CLAIM_TYPE_LABELS,
  LICENSE_KIND_LABELS,
  PLATFORMS,
} from "@/lib/domain";
import {
  daysUntil,
  downloadFile,
  formatDate,
  formatDateTime,
  money,
} from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { Claim, ClaimEvidence, ClaimStatus } from "@/lib/types";

const EVIDENCE_KIND_LABELS: Record<ClaimEvidence["kind"], string> = {
  license: "License",
  contract: "Contract",
  receipt: "Receipt",
  timestamp: "Timestamp",
  other: "Supporting file",
};

interface EvidenceOption {
  id: string;
  kind: ClaimEvidence["kind"];
  licenseId: string | null;
  label: string;
  note: string;
}

function defaultStatement(claim: Claim, assetTitle: string, licenseSummary: string) {
  const platform = PLATFORMS[claim.platform].label;
  if (claim.claimType === "content_id") {
    return `The flagged material in “${assetTitle}” was licensed before publication. ${licenseSummary}The license covers monetized distribution on ${platform}, and the episode was published within the licensed term.

We are not disputing that the match occurred — we are providing proof of a valid license. Please release the Content ID claim and restore monetization on the video.`;
  }
  if (claim.claimType === "takedown") {
    return `The affected segment in “${assetTitle}” has been removed from the published version on ${platform}. The remaining content does not contain the flagged material.

We request confirmation that the takedown has been withdrawn and that no strike is attached to this claim. ${licenseSummary}`;
  }
  return `The content referenced in claim ${claim.externalId} (“${assetTitle}”) is covered by the attached license and does not infringe the claimant's rights. ${licenseSummary}The license was obtained before the claimed publication date.

We request withdrawal of the claim and restoration of monetization while we cooperate on any further documentation.`;
}

function Countdown({ claim, days }: { claim: Claim; days: number | null }) {
  if (claim.status === "resolved") {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-100 bg-success-soft px-3 py-2.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-4 w-4 shrink-0" /> Resolved — no further response required.
      </div>
    );
  }
  if (days === null) {
    return <p className="text-xs text-muted">No response deadline recorded.</p>;
  }
  const urgent = days <= 3;
  const overdue = days < 0;
  return (
    <div
      className={cn(
        "rounded-lg border px-3 py-2.5",
        overdue || urgent ? "border-red-100 bg-danger-soft" : "border-amber-100 bg-warning-soft/60",
      )}
    >
      <p
        className={cn(
          "flex items-center gap-1.5 text-xs font-semibold",
          overdue || urgent ? "text-red-700" : "text-amber-800",
        )}
      >
        <TimerReset className="h-3.5 w-3.5" />
        {overdue ? `${Math.abs(days)} days overdue` : days === 0 ? "Due today" : `${days} days left to respond`}
      </p>
      <p className={cn("mt-0.5 text-[11px]", overdue || urgent ? "text-red-600" : "text-amber-700")}>
        Window closes {formatDateTime(claim.responseDeadline)}
      </p>
    </div>
  );
}

export default function ClaimDetailPage() {
  const params = useParams<{ claimId: string }>();
  const router = useRouter();
  const { scope } = useStore();
  const claim = scope.claims.find((item) => item.id === params.claimId);

  if (!claim) {
    return (
      <div className="page-wrap">
        <Link href="/claims" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to claims
        </Link>
        <Card>
          <EmptyState
            icon={ShieldAlert}
            title="Claim not found"
            description="This claim may have been removed, or it belongs to another workspace."
            primary={<Button onClick={() => router.push("/claims")}>Back to claims</Button>}
          />
        </Card>
      </div>
    );
  }

  return <ClaimDetailView key={claim.id} claim={claim} />;
}

function ClaimDetailView({ claim }: { claim: Claim }) {
  const {
    scope,
    workspace,
    generateClaimPacket,
    updateClaimStatus,
    updateClaimNotes,
  } = useStore();

  const asset = scope.assets.find((item) => item.id === claim.assetId);
  const assetTitle = asset?.title ?? "this content";
  const packet = scope.claimPackets.find((item) => item.claimId === claim.id);
  const storedEvidence = useMemo(
    () => scope.claimEvidence.filter((item) => item.claimId === claim.id),
    [scope.claimEvidence, claim.id],
  );
  const assetLicenses = scope.licenses.filter((license) => license.assetId === claim.assetId);
  const activity = scope.activities
    .filter((event) => event.claimId === claim.id)
    .sort((a, b) => (a.at < b.at ? 1 : -1));

  const licenseSummary = assetLicenses.length
    ? assetLicenses
        .map(
          (license) =>
            `Our ${license.licensor} ${LICENSE_KIND_LABELS[license.kind] ?? license.kind} license${license.endDate ? ` (valid through ${formatDate(license.endDate)})` : " (perpetual)"} covers ${license.scopePlatforms.length ? license.scopePlatforms.map((p) => PLATFORMS[p].label).join(", ") : "all channels"}. `,
        )
        .join("")
    : "";

  const evidenceOptions = useMemo<EvidenceOption[]>(
    () => [
      ...assetLicenses.map((license) => ({
        id: `license-${license.id}`,
        kind: "license" as const,
        licenseId: license.id,
        label: `${license.licensor} — ${LICENSE_KIND_LABELS[license.kind] ?? license.kind} license`,
        note: `${license.licenseType.replace(/_/g, " ")}${
          license.endDate ? ` · valid through ${formatDate(license.endDate)}` : " · perpetual"
        }${license.scopePlatforms.length ? ` · ${license.scopePlatforms.map((p) => PLATFORMS[p].label).join(", ")}` : ""}`,
      })),
      {
        id: "timestamp",
        kind: "timestamp",
        licenseId: null,
        label: "Publish timestamp & platform metadata",
        note: asset?.publishedAt
          ? `Published ${formatDateTime(asset.publishedAt)} · original upload record`
          : "Original upload timestamp exported from the platform",
      },
      {
        id: "receipt",
        kind: "receipt",
        licenseId: null,
        label: "License purchase receipt",
        note: "Billing record showing the license was paid for before publication",
      },
      {
        id: "export",
        kind: "other",
        licenseId: null,
        label: "Original export & project files",
        note: "Unedited export and project file showing the licensed source",
      },
    ],
    [assetLicenses, asset?.publishedAt],
  );

  const initialSelected = useMemo(() => {
    const mapped = storedEvidence
      .map((item) =>
        item.licenseId
          ? `license-${item.licenseId}`
          : item.kind === "timestamp"
            ? "timestamp"
            : item.kind === "receipt"
              ? "receipt"
              : "export",
      )
      .filter((id) => evidenceOptions.some((option) => option.id === id));
    if (mapped.length) return Array.from(new Set(mapped));
    const licenses = evidenceOptions.filter((option) => option.kind === "license").map((option) => option.id);
    return licenses.length ? [...licenses, "timestamp"] : ["receipt", "timestamp"];
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [statement, setStatement] = useState(packet?.statement ?? defaultStatement(claim, assetTitle, licenseSummary));
  const [notes, setNotes] = useState(claim.notes);
  const [error, setError] = useState("");
  const [pendingStatus, setPendingStatus] = useState<ClaimStatus | null>(null);

  const days = claim.status === "resolved" || claim.status === "expired" ? null : daysUntil(claim.responseDeadline);
  const windowTotal = Math.max(1, differenceInCalendarDays(parseISO(claim.responseDeadline), parseISO(claim.receivedAt)));
  const windowElapsed = Math.max(
    0,
    Math.min(windowTotal, differenceInCalendarDays(new Date(), parseISO(claim.receivedAt))),
  );
  const windowPercent = claim.status === "resolved" ? 100 : Math.min(100, (windowElapsed / windowTotal) * 100);

  const previewEvidence = selected
    .map((id) => evidenceOptions.find((option) => option.id === id))
    .filter(Boolean) as EvidenceOption[];
  const previewStatement = statement;
  const notesDirty = notes !== claim.notes;

  const toggleEvidence = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    setError("");
  };

  const generate = () => {
    if (selected.length === 0) {
      setError("Select at least one piece of evidence for the packet.");
      return;
    }
    if (statement.trim().length < 40) {
      setError("Write a short statement (at least 40 characters) for the claim reviewer.");
      return;
    }
    const chosen = selected
      .map((id) => evidenceOptions.find((option) => option.id === id))
      .filter(Boolean) as EvidenceOption[];
    generateClaimPacket(
      claim.id,
      chosen.map((option) => ({
        licenseId: option.licenseId,
        kind: option.kind,
        label: option.label,
        note: option.note,
      })),
      statement.trim(),
    );
    setError("");
    toast({
      title: "Evidence packet generated",
      description: `${chosen.length} evidence item${chosen.length === 1 ? "" : "s"} ready to print or save as PDF.`,
    });
  };

  const printPacket = () => {
    if (!packet) {
      setError("Generate the packet before printing.");
      toast({ title: "Generate the packet first", variant: "warning" });
      return;
    }
    window.print();
  };

  const downloadPacket = () => {
    const lines = [
      "CLAIM RESPONSE PACKET",
      `${claim.claimant} · ${claim.externalId}`,
      `${PLATFORMS[claim.platform].label} · ${CLAIM_TYPE_LABELS[claim.claimType]}`,
      `Workspace: ${workspace.name}`,
      `Generated: ${packet ? formatDateTime(packet.generatedAt) : "Not generated"}`,
      "",
      "EVIDENCE",
      ...previewEvidence.map(
        (item, index) =>
          `${index + 1}. [${EVIDENCE_KIND_LABELS[item.kind]}] ${item.label}${item.note ? ` — ${item.note}` : ""}`,
      ),
      "",
      "STATEMENT",
      previewStatement,
      "",
      `Response deadline: ${formatDate(claim.responseDeadline)}`,
      "",
      "Draft evidence packet, not legal advice. Review the evidence and statement before sending it to the platform.",
    ];
    downloadFile(`${claim.id}-evidence-packet.txt`, lines.join("\n"), "text/plain;charset=utf-8");
  };

  const changeStatus = (status: ClaimStatus) => {
    updateClaimStatus(claim.id, status);
    setPendingStatus(null);
    toast({
      title:
        status === "resolved"
          ? "Claim marked resolved"
          : status === "disputed"
            ? "Claim marked disputed"
            : "Claim reopened",
      description:
        status === "resolved"
          ? "The response deadline no longer counts against the workspace."
          : status === "disputed"
            ? "Escalated for review — keep the evidence packet up to date."
            : "The response window is active again.",
      variant: status === "disputed" ? "warning" : "success",
    });
  };

  return (
    <div className="page-wrap">
      <Link href="/claims" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to claims
      </Link>

      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <PlatformMark platform={claim.platform} />
            <span className="min-w-0">{claim.claimant}</span>
          </span>
        }
        subtitle={`${CLAIM_TYPE_LABELS[claim.claimType]} · ${claim.externalId} · ${PLATFORMS[claim.platform].label}`}
        eyebrow={
          <span className="flex flex-wrap items-center gap-2">
            <ClaimStatusBadge status={claim.status} />
            {days !== null ? (
              <Badge tone={days < 0 ? "danger" : days <= 3 ? "danger" : days <= 7 ? "warning" : "neutral"} dot>
                {days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? "Due today" : `${days}d left`}
              </Badge>
            ) : null}
            {claim.amountWithheldMinor > 0 ? (
              <Badge tone="danger">{money(claim.amountWithheldMinor)} withheld</Badge>
            ) : null}
          </span>
        }
        actions={
          <>
            <Button variant="secondary" onClick={printPacket} disabled={!packet}>
              <Printer className="h-4 w-4" /> Print packet
            </Button>
            {claim.status === "open" ? (
              <Button variant="secondary" onClick={() => setPendingStatus("disputed")}>
                <ShieldAlert className="h-4 w-4" /> Dispute
              </Button>
            ) : null}
            {claim.status !== "resolved" ? (
              <Button onClick={() => setPendingStatus("resolved")}>
                <Check className="h-4 w-4" /> Mark resolved
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => setPendingStatus("open")}>
                <RotateCcw className="h-4 w-4" /> Reopen claim
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle subtitle="What the platform and claimant say happened.">Claim summary</CardTitle>
              <Badge tone="neutral">{CLAIM_TYPE_LABELS[claim.claimType]}</Badge>
            </CardHeader>
            <CardBody className="space-y-4">
              <p className="text-sm leading-6 text-slate-700">{claim.description}</p>
              <div className="grid gap-3 rounded-lg border border-line bg-slate-50/60 px-3.5 py-3 sm:grid-cols-3">
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted">Received</p>
                  <p className="mt-0.5 text-xs font-medium text-slate-700">{formatDateTime(claim.receivedAt)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted">Respond by</p>
                  <p className="mt-0.5 text-xs font-medium text-slate-700">{formatDateTime(claim.responseDeadline)}</p>
                </div>
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted">Revenue withheld</p>
                  <p className="mt-0.5 text-xs font-medium text-slate-700">
                    {claim.amountWithheldMinor > 0 ? money(claim.amountWithheldMinor) : "None"}
                  </p>
                </div>
              </div>
              {asset ? (
                <Link
                  href={`/vault/${asset.id}`}
                  className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <span className="h-10 w-16 shrink-0 overflow-hidden rounded-md bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={asset.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-slate-800">{asset.title}</span>
                    <span className="block text-[11px] text-muted">
                      {asset.type} · {asset.views30d ? `${asset.views30d.toLocaleString()} views in 30d` : "Asset"}
                    </span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle
                subtitle="Tick the proof you have, then generate a reviewer-ready packet."
                action={<Badge tone="neutral">{selected.length} selected</Badge>}
              >
                Packet builder
              </CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Evidence checklist</p>
                <div className="mt-2 space-y-2">
                  {evidenceOptions.map((option) => {
                    const checked = selected.includes(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => toggleEvidence(option.id)}
                        aria-pressed={checked}
                        className={cn(
                          "flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition",
                          checked
                            ? "border-accent/40 bg-accent-soft/50"
                            : "border-line bg-white hover:border-slate-300 hover:bg-slate-50",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                            checked ? "border-accent bg-accent text-white" : "border-slate-300 bg-white",
                          )}
                        >
                          {checked ? <Check className="h-3 w-3" /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className={cn("text-[13px] font-medium", checked ? "text-accent" : "text-slate-800")}>
                              {option.label}
                            </span>
                            <Badge tone="neutral">{EVIDENCE_KIND_LABELS[option.kind]}</Badge>
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-4 text-muted">{option.note}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Divider />

              <Field
                label={
                  <span className="flex items-center justify-between gap-2">
                    <span>Statement to the reviewer</span>
                    <span className="text-[10px] font-normal text-muted">{statement.trim().length} chars</span>
                  </span>
                }
                htmlFor="claim-statement"
                hint="Be specific about the license, the publication date and the outcome you want."
              >
                <Textarea
                  id="claim-statement"
                  rows={8}
                  value={statement}
                  onChange={(event) => {
                    setStatement(event.target.value);
                    setError("");
                  }}
                />
              </Field>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStatement(defaultStatement(claim, assetTitle, licenseSummary));
                    setError("");
                  }}
                >
                  <PencilLine className="h-3.5 w-3.5" /> Restore template
                </Button>
                <Button onClick={generate}>
                  <FileCheck2 className="h-4 w-4" />
                  {packet ? "Regenerate packet" : "Generate packet"}
                </Button>
              </div>
              {error ? <p className="text-xs font-medium text-danger">{error}</p> : null}
              {packet ? (
                <p className="text-[11px] text-muted">
                  Last generated {formatDateTime(packet.generatedAt)}. Regenerating replaces the stored evidence list and
                  statement.
                </p>
              ) : null}
            </CardBody>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="no-print">
              <CardTitle
                subtitle={
                  packet
                    ? `Generated ${formatDateTime(packet.generatedAt)} · print or save as PDF from your browser.`
                    : "Live preview — generate the packet to enable printing and download."
                }
                action={
                  <div className="flex items-center gap-1.5">
                    <Button variant="ghost" size="sm" onClick={downloadPacket} disabled={!packet}>
                      <Download className="h-3.5 w-3.5" /> .txt
                    </Button>
                    <Button variant="secondary" size="sm" onClick={printPacket} disabled={!packet}>
                      <Printer className="h-3.5 w-3.5" /> Print
                    </Button>
                  </div>
                }
              >
                Evidence packet preview
              </CardTitle>
            </CardHeader>
            <div className="bg-slate-50/70 px-4 py-5 sm:px-7">
              <article
                className="print-area mx-auto max-w-[680px] rounded-lg border border-line bg-white px-6 py-7 shadow-[0_1px_2px_rgba(15,23,42,.05)] sm:px-10 sm:py-9"
                aria-label="Claim evidence packet preview"
              >
                <header className="border-b-2 border-slate-800 pb-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{workspace.name}</p>
                  <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-ink">Claim response packet</h2>
                  <p className="mt-1 text-[11px] text-muted">
                    {claim.claimant} · {claim.externalId} · {PLATFORMS[claim.platform].label}
                  </p>
                </header>
                <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-[11px]">
                  <div>
                    <dt className="text-muted">Claim type</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">{CLAIM_TYPE_LABELS[claim.claimType]}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Response deadline</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">{formatDate(claim.responseDeadline)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Content</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">{assetTitle}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Revenue withheld</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {claim.amountWithheldMinor > 0 ? money(claim.amountWithheldMinor) : "None"}
                    </dd>
                  </div>
                </dl>
                <section className="mt-6">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Evidence ({previewEvidence.length})
                  </h3>
                  <ul className="mt-2 space-y-2">
                    {previewEvidence.map((item, index) => (
                      <li key={`${item.label}-${index}`} className="flex gap-2.5">
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[9px] font-semibold text-slate-600">
                          {index + 1}
                        </span>
                        <div>
                          <p className="text-[12px] font-medium text-slate-800">
                            {item.label}
                            <span className="ml-1.5 rounded bg-slate-100 px-1 py-0.5 text-[9px] font-medium uppercase tracking-wide text-slate-500">
                              {EVIDENCE_KIND_LABELS[item.kind]}
                            </span>
                          </p>
                          {"note" in item && item.note ? (
                            <p className="mt-0.5 text-[11px] leading-4 text-muted">{item.note}</p>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
                <section className="mt-6">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Statement</h3>
                  <p className="mt-1.5 whitespace-pre-line text-[12px] leading-6 text-slate-700">{previewStatement}</p>
                </section>
                <footer className="mt-7 border-t border-line pt-4">
                  <p className="text-[11px] leading-5 text-slate-600">
                    I declare that the information and evidence above is accurate to the best of my knowledge.
                  </p>
                  <p className="mt-3 rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10px] leading-4 text-amber-900">
                    Draft evidence packet. This is not legal advice — review the evidence and statement before sending it
                    to the platform.
                  </p>
                  <div className="mt-4 flex items-end justify-between gap-6">
                    <div className="flex-1">
                      <p className="border-b border-slate-300 pb-1 font-[cursive] text-sm text-slate-700">{workspace.name}</p>
                      <p className="mt-1 text-[10px] text-muted">Creator · {formatDate(new Date().toISOString())}</p>
                    </div>
                    <span className="rounded border border-slate-300 px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                      {packet ? "Packet generated" : "Preview"}
                    </span>
                  </div>
                </footer>
              </article>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle subtitle="Platform response window.">Deadline</CardTitle>
              <CalendarClock className="h-4 w-4 text-slate-400" />
            </CardHeader>
            <CardBody className="space-y-3">
              <Countdown claim={claim} days={days} />
              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] text-muted">
                  <span>{formatDate(claim.receivedAt, "MMM d")}</span>
                  <span>{formatDate(claim.responseDeadline, "MMM d")}</span>
                </div>
                <Progress value={windowPercent} tone={claim.status === "resolved" ? "success" : days !== null && days <= 3 ? "danger" : "warning"} />
                <p className="mt-1.5 text-[11px] text-muted">
                  {claim.status === "resolved"
                    ? "Closed. Keep this packet for your records."
                    : `${Math.round(windowPercent)}% of the response window has elapsed.`}
                </p>
              </div>
              <Divider />
              <MetaRow label="Received">{formatDateTime(claim.receivedAt)}</MetaRow>
              <MetaRow label="Withheld">
                {claim.amountWithheldMinor > 0 ? money(claim.amountWithheldMinor) : "None"}
              </MetaRow>
              <MetaRow label="Evidence items">{selected.length}</MetaRow>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Working notes</CardTitle>
              {notesDirty ? <Badge tone="warning">Unsaved</Badge> : null}
            </CardHeader>
            <CardBody className="space-y-3">
              <Textarea
                rows={5}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                aria-label="Claim working notes"
                placeholder="What have you checked? Who did you contact?"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-muted">{notes.length} chars · private to this workspace</span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!notesDirty}
                  onClick={() => {
                    updateClaimNotes(claim.id, notes.trim());
                    toast({ title: "Notes saved" });
                  }}
                >
                  Save notes
                </Button>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Claim actions</CardTitle>
            </CardHeader>
            <CardBody className="space-y-2">
              {claim.status !== "disputed" && claim.status !== "resolved" ? (
                <Button variant="secondary" className="w-full" onClick={() => setPendingStatus("disputed")}>
                  <ShieldAlert className="h-4 w-4" /> Mark as disputed
                </Button>
              ) : null}
              {claim.status !== "resolved" ? (
                <Button className="w-full" onClick={() => setPendingStatus("resolved")}>
                  <ShieldCheck className="h-4 w-4" /> Mark resolved
                </Button>
              ) : (
                <Button variant="secondary" className="w-full" onClick={() => setPendingStatus("open")}>
                  <RotateCcw className="h-4 w-4" /> Reopen claim
                </Button>
              )}
              <Button variant="ghost" className="w-full" onClick={printPacket} disabled={!packet}>
                <Printer className="h-4 w-4" /> Print packet
              </Button>
              <p className="px-1 pt-1 text-[11px] leading-4 text-muted">
                Status changes are local to this demo workspace. No response is sent to the platform.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Claim activity</CardTitle>
              <Badge tone="neutral">{activity.length}</Badge>
            </CardHeader>
            <CardBody>
              {activity.length === 0 ? (
                <p className="text-xs leading-5 text-muted">
                  Status changes and packet generation will appear here.
                </p>
              ) : (
                <ul className="space-y-3">
                  {activity.map((event) => (
                    <li key={event.id} className="flex gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                        <FileText className="h-3 w-3" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[12px] leading-5 text-slate-700">{event.message}</p>
                        <p className="text-[10px] text-muted">{formatDateTime(event.at)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardBody>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Wallet className="h-3.5 w-3.5 text-accent" /> Rights context
              </p>
              <p className="mt-1 text-[11px] leading-5 text-muted">
                {assetLicenses.length
                  ? `This asset has ${assetLicenses.length} license record${assetLicenses.length === 1 ? "" : "s"} on file.`
                  : "No license record is attached to this asset — add one in the Vault before responding."}
              </p>
              <Link
                href="/vault"
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                Open asset licenses <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </CardBody>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={pendingStatus !== null}
        onClose={() => setPendingStatus(null)}
        onConfirm={() => pendingStatus && changeStatus(pendingStatus)}
        title={
          pendingStatus === "resolved"
            ? "Mark this claim resolved?"
            : pendingStatus === "disputed"
              ? "Dispute this claim?"
              : "Reopen this claim?"
        }
        description={
          pendingStatus === "resolved"
            ? "The claim will leave the open queue and stop counting against the response window. You can reopen it later."
            : pendingStatus === "disputed"
              ? "This marks the claim as escalated in the demo. Keep the evidence packet current before the deadline."
              : "The response window becomes active again and the claim returns to the open queue."
        }
        confirmLabel={
          pendingStatus === "resolved" ? "Mark resolved" : pendingStatus === "disputed" ? "Mark disputed" : "Reopen claim"
        }
        tone={pendingStatus === "disputed" ? "danger" : "primary"}
      />
    </div>
  );
}
