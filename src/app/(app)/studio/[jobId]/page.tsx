"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  Download,
  FileText,
  FileVideo,
  Film,
  FolderPlus,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Wand2,
  XCircle,
} from "lucide-react";
import { PageHeader, EmptyState, MetaRow, Divider, Progress } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Drawer } from "@/components/ui/dialog";
import { SegmentedControl } from "@/components/ui/tabs";
import { NewJobDialog } from "@/components/studio/new-job-dialog";
import { useStore } from "@/lib/store";
import { durationLabel, formatDate, formatDateTime } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { JobStatus, RepurposeJob, RepurposeOutput, RepurposeSettings } from "@/lib/types";

const JOB_STATUS: Record<JobStatus, { label: string; tone: BadgeTone }> = {
  queued: { label: "Queued", tone: "neutral" },
  processing: { label: "Processing", tone: "info" },
  review: { label: "Ready for review", tone: "warning" },
  exported: { label: "Exported", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
};

const SOURCE_TYPE_LABELS: Record<RepurposeJob["sourceType"], string> = {
  long_video: "Long video",
  podcast: "Podcast",
  livestream: "Livestream",
  newsletter: "Newsletter",
  upload: "Upload",
};

const PLATFORM_LABELS: Record<string, string> = {
  youtube_shorts: "YouTube Shorts",
  tiktok: "TikTok",
  reels: "Instagram Reels",
  linkedin: "LinkedIn",
};

const PROCESS_STAGES = [
  { label: "Transcribing audio", detail: "Separating speech from music and building a timestamped transcript." },
  { label: "Finding high-signal moments", detail: "Scoring hooks, payoffs and self-contained segments." },
  { label: "Cutting vertical clips", detail: "Reframing the source and normalizing loudness for each clip." },
  { label: "Adding captions & brand kit", detail: "Applying caption style, accent color and your font." },
];

const STEP_META = [
  { label: "Source", icon: FileVideo },
  { label: "Settings", icon: SlidersHorizontal },
  { label: "Processing", icon: Wand2 },
  { label: "Review", icon: Film },
  { label: "Export", icon: Download },
];

function JobStatusBadge({ status }: { status: JobStatus }) {
  return (
    <Badge tone={JOB_STATUS[status].tone} dot>
      {JOB_STATUS[status].label}
    </Badge>
  );
}

function OutputStatusBadge({ status }: { status: RepurposeOutput["status"] }) {
  const map: Record<RepurposeOutput["status"], { tone: BadgeTone; label: string }> = {
    pending: { tone: "warning", label: "Needs review" },
    approved: { tone: "success", label: "Approved" },
    rejected: { tone: "danger", label: "Rejected" },
  };
  return (
    <Badge tone={map[status].tone} dot>
      {map[status].label}
    </Badge>
  );
}

function clock(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

interface Draft {
  title: string;
  hook: string;
  captionText: string;
  startSec: string;
  endSec: string;
  platformCopy: Record<string, string>;
}

export default function StudioJobPage() {
  const params = useParams<{ jobId: string }>();
  const router = useRouter();
  const { scope } = useStore();
  const job = scope.jobs.find((item) => item.id === params.jobId);

  if (!job) {
    return (
      <div className="page-wrap">
        <Link href="/studio" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to studio
        </Link>
        <Card>
          <EmptyState
            icon={Scissors}
            title="Job not found"
            description="This repurpose job may have been removed, or it belongs to another workspace."
            primary={<Button onClick={() => router.push("/studio")}>Back to studio</Button>}
          />
        </Card>
      </div>
    );
  }

  return <StudioJobView key={job.id} job={job} />;
}

function StudioJobView({ job }: { job: RepurposeJob }) {
  const router = useRouter();
  const {
    scope,
    updateJob,
    completeJob,
    updateOutput,
    regenerateOutput,
    saveOutputsToVault,
    scheduleOutputs,
  } = useStore();

  const samples = useMemo(
    () => scope.outputs.filter((output) => output.jobId === job.id).sort((a, b) => b.score - a.score),
    [scope.outputs, job.id],
  );
  const approved = samples.filter((output) => output.status === "approved");
  const pending = samples.filter((output) => output.status === "pending");
  const source = job.sourceAssetId ? scope.assets.find((asset) => asset.id === job.sourceAssetId) : undefined;

  const initialStep = (): number => {
    if (job.status === "queued" || job.status === "failed") return 0;
    if (job.status === "processing") return 2;
    if (job.status === "review") return 3;
    return 4;
  };

  const [step, setStep] = useState(initialStep);
  const [processingStep, setProcessingStep] = useState(0);
  const [settings, setSettings] = useState<RepurposeSettings>(job.settings);
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [settingsError, setSettingsError] = useState("");

  const editing = editId ? samples.find((output) => output.id === editId) : undefined;

  useEffect(() => {
    if (step !== 2 || job.status !== "processing") return;
    let tick = 0;
    setProcessingStep(0);
    const timer = window.setInterval(() => {
      tick += 1;
      setProcessingStep(tick);
      if (tick >= PROCESS_STAGES.length) {
        window.clearInterval(timer);
        completeJob(job.id);
        setStep(3);
        toast({
          title: "Clips ready to review",
          description: `${job.settings.outputCount} outputs generated · mock render finished.`,
        });
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [step, job.status, job.id, job.settings.outputCount, completeJob]);

  const credits = settings.outputCount === 3 ? 12 : settings.outputCount === 5 ? 18 : 36;

  const startProcessing = () => {
    if (settings.aspects.length === 0) {
      setSettingsError("Pick at least one aspect ratio.");
      return;
    }
    if (settings.platforms.length === 0) {
      setSettingsError("Pick at least one destination platform.");
      return;
    }
    setSettingsError("");
    updateJob(job.id, { settings, status: "processing", stageIndex: 2 });
    setStep(2);
  };

  const openEditor = (output: RepurposeOutput) => {
    setEditId(output.id);
    setDraftError("");
    setDraft({
      title: output.title,
      hook: output.hook,
      captionText: output.captionText,
      startSec: String(output.startSec),
      endSec: String(output.endSec),
      platformCopy: { ...output.platformCopy },
    });
  };

  const closeEditor = () => {
    setEditId(null);
    setDraft(null);
    setDraftError("");
  };

  const saveDraft = () => {
    if (!editing || !draft) return;
    const start = Number(draft.startSec);
    const end = Number(draft.endSec);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
      setDraftError("Trim values must be valid, with the end after the start.");
      return;
    }
    if (end > job.sourceDurationSec) {
      setDraftError(`The clip must end within the ${durationLabel(job.sourceDurationSec)} source.`);
      return;
    }
    if (!draft.title.trim()) {
      setDraftError("Give the clip a title.");
      return;
    }
    updateOutput(editing.id, {
      title: draft.title.trim(),
      hook: draft.hook.trim(),
      captionText: draft.captionText.trim(),
      startSec: start,
      endSec: end,
      platformCopy: draft.platformCopy,
    });
    closeEditor();
    toast({ title: "Clip updated", description: "Copy and trim saved to the job." });
  };

  const setOutputStatus = (output: RepurposeOutput, status: RepurposeOutput["status"]) => {
    updateOutput(output.id, { status });
    toast({
      title: status === "approved" ? "Clip approved" : "Clip rejected",
      description: output.title,
      variant: status === "approved" ? "success" : "warning",
    });
  };

  const approveAll = () => {
    if (pending.length === 0) return;
    pending.forEach((output) => updateOutput(output.id, { status: "approved" }));
    toast({
      title: `${pending.length} clips approved`,
      description: "Ready to save to the Vault or schedule.",
    });
  };

  const saveToVault = () => {
    const count = saveOutputsToVault(job.id, approved.map((output) => output.id));
    if (count > 0) {
      toast({
        title: `${count} clip${count === 1 ? "" : "s"} saved to Vault`,
        description: "Source licenses were inherited on each new clip.",
      });
    } else {
      toast({
        title: "Already in Vault",
        description: "Every approved clip from this job has been filed already.",
        variant: "info",
      });
    }
  };

  const addToCalendar = () => {
    const count = scheduleOutputs(job.id, approved.map((output) => output.id));
    if (count > 0) {
      toast({
        title: `${count} scheduled slot${count === 1 ? "" : "s"} added`,
        description: "Open the calendar to adjust times and channels.",
      });
    } else {
      toast({
        title: "Nothing new to schedule",
        description: "These clips already have calendar slots for their platforms.",
        variant: "info",
      });
    }
  };

  const downloadClip = (output: RepurposeOutput) => {
    const asset = output.assetId ? scope.assets.find((item) => item.id === output.assetId) : undefined;
    const link = document.createElement("a");
    link.href = asset?.fileUrl ?? "/samples/sample-clip.mp4";
    link.download = `${output.title.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}.mp4`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast({ title: "Download started", description: "Bundled sample clip — mock export." });
  };

  const downloadAll = () => {
    approved.slice(0, 3).forEach((output, index) => {
      window.setTimeout(() => downloadClip(output), index * 350);
    });
    if (approved.length > 3) {
      toast({
        title: "First three downloads started",
        description: "Your browser may block multiple automatic downloads. Use each row for the rest.",
        variant: "info",
      });
    }
  };

  const reachable = (index: number) => {
    if (job.status === "failed") return index === 0;
    if (job.status === "queued") return index <= 1;
    if (job.status === "processing") return index <= 2;
    return true;
  };

  const canEditSettings = job.status === "queued" || job.status === "failed";

  return (
    <div className="page-wrap">
      <Link href="/studio" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to studio
      </Link>

      <PageHeader
        title={job.sourceTitle}
        subtitle={`${SOURCE_TYPE_LABELS[job.sourceType]} · ${durationLabel(job.sourceDurationSec)} · ${job.settings.outputCount} outputs · ${job.creditsSpent} credits`}
        eyebrow={
          <span className="flex flex-wrap items-center gap-2">
            <JobStatusBadge status={job.status} />
            <span className="text-[11px] text-muted">Created {formatDateTime(job.createdAt)}</span>
          </span>
        }
        actions={
          <>
            {source ? (
              <Link href={`/vault/${source.id}`}>
                <Button variant="secondary">
                  <FileText className="h-4 w-4" /> Source asset
                </Button>
              </Link>
            ) : null}
            <Button onClick={() => setNewOpen(true)}>
              <Plus className="h-4 w-4" /> New job
            </Button>
          </>
        }
      />

      <div className="mb-5 overflow-hidden rounded-xl border border-line bg-white p-1.5 shadow-card">
        <ol className="no-scrollbar flex min-w-full items-center gap-1 overflow-x-auto">
          {STEP_META.map((item, index) => {
            const Icon = item.icon;
            const active = step === index;
            const complete =
              (index < 3 && step > index) || (index === 3 && job.status === "exported") || (index === 4 && job.status === "exported");
            return (
              <li key={item.label} className="flex min-w-0 flex-1 items-center">
                <button
                  type="button"
                  disabled={!reachable(index)}
                  onClick={() => {
                    if (index === 3 && job.status === "queued") return;
                    if (index === 4 && approved.length === 0 && job.status !== "exported") return;
                    setStep(index);
                  }}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-45 sm:px-3",
                    active ? "bg-accent-soft" : "hover:bg-slate-50",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                      active
                        ? "border-accent bg-accent text-white"
                        : complete
                          ? "border-emerald-200 bg-emerald-50 text-success"
                          : "border-line bg-white text-slate-400",
                    )}
                  >
                    {complete && !active ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block truncate text-[12px] font-medium", active ? "text-accent" : "text-slate-700")}>
                      {item.label}
                    </span>
                    <span className="hidden text-[10px] text-muted sm:block">
                      {index === 2 && job.status === "processing"
                        ? "In progress"
                        : index === 3
                          ? `${approved.length}/${samples.length} approved`
                          : index === 4
                            ? job.savedAt
                              ? "Saved"
                              : "Pending"
                            : `Step ${index + 1}`}
                    </span>
                  </span>
                </button>
                {index < STEP_META.length - 1 ? (
                  <span className="hidden h-px w-4 shrink-0 bg-line sm:block" aria-hidden />
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>

      {step === 0 ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            <CardHeader>
              <CardTitle subtitle="The long-form asset this job was built from.">Source</CardTitle>
              <Badge tone="neutral">{SOURCE_TYPE_LABELS[job.sourceType]}</Badge>
            </CardHeader>
            <CardBody className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-slate-900 sm:w-64">
                  {source?.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={source.thumbnailUrl} alt="" className="h-full w-full object-cover opacity-90" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-800 text-indigo-300">
                      <Scissors className="h-7 w-7" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{job.sourceTitle}</p>
                  <p className="mt-1 text-xs text-muted">
                    {SOURCE_TYPE_LABELS[job.sourceType]} · {durationLabel(job.sourceDurationSec)} · {job.sourceLanguage}
                  </p>
                  <div className="mt-3 space-y-1">
                    <MetaRow label="Created">{formatDateTime(job.createdAt)}</MetaRow>
                    <MetaRow label="Credits spent">{job.creditsSpent}</MetaRow>
                    <MetaRow label="Source id">
                      {source ? (
                        <Link href={`/vault/${source.id}`} className="text-accent hover:underline">
                          {source.id}
                        </Link>
                      ) : (
                        job.sourceUrl ? (
                          <a href={job.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
                            External link <ArrowUpRight className="h-3 w-3" />
                          </a>
                        ) : "Uploaded file"
                      )}
                    </MetaRow>
                  </div>
                </div>
              </div>
              <Divider />
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-line bg-slate-50/60 px-3 py-2.5">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted">Outputs</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">{job.settings.outputCount} clips</p>
                </div>
                <div className="rounded-lg border border-line bg-slate-50/60 px-3 py-2.5">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted">Clip length</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">{job.settings.clipLength.replace("-", "–")}s</p>
                </div>
                <div className="rounded-lg border border-line bg-slate-50/60 px-3 py-2.5">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted">Captions</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">{job.settings.captionStyle}</p>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-muted">Destinations</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {job.settings.platforms.map((platform) => (
                    <Badge key={platform} tone="info">
                      {PLATFORM_LABELS[platform] ?? platform}
                    </Badge>
                  ))}
                  {job.settings.aspects.map((aspect) => (
                    <span key={aspect} className="chip">{aspect}</span>
                  ))}
                </div>
              </div>
            </CardBody>
          </Card>

          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Next step</CardTitle>
              </CardHeader>
              <CardBody className="space-y-3">
                {job.status === "queued" || job.status === "failed" ? (
                  <>
                    <p className="text-xs leading-5 text-muted">
                      Review the output settings, then start the mock render. Processing takes about six seconds.
                    </p>
                    <Button className="w-full" onClick={() => setStep(1)}>
                      Continue to settings <ArrowRight className="h-4 w-4" />
                    </Button>
                  </>
                ) : job.status === "processing" ? (
                  <>
                    <p className="text-xs leading-5 text-muted">The job is processing. Open the progress view.</p>
                    <Button className="w-full" onClick={() => setStep(2)}>
                      View progress <Loader2 className="h-4 w-4" />
                    </Button>
                  </>
                ) : job.status === "review" ? (
                  <>
                    <p className="text-xs leading-5 text-muted">
                      {approved.length} of {samples.length} clips are approved.
                    </p>
                    <Button className="w-full" onClick={() => setStep(3)}>
                      Review clips <Film className="h-4 w-4" />
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-xs leading-5 text-muted">
                      This job is exported. Save more clips, schedule them, or download the finished files.
                    </p>
                    <Button className="w-full" onClick={() => setStep(4)}>
                      Open export <Download className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardBody>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <Sparkles className="h-3.5 w-3.5 text-accent" /> Brand kit
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="h-5 w-5 rounded-full border border-line" style={{ background: job.settings.brandColor ?? "#4F46E5" }} />
                  <span className="text-xs text-slate-700">{job.settings.brandFont ?? "Inter"}</span>
                </div>
                <p className="mt-2 text-[11px] leading-4 text-muted">
                  Captions and lower-thirds pick up your workspace brand color and typeface.
                </p>
                <Link href="/settings" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
                  Edit brand kit <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            <CardHeader>
              <CardTitle subtitle={canEditSettings ? "Tune the output before processing." : "These settings are locked once processing starts."}>
                Output settings
              </CardTitle>
              <Badge tone="neutral">{credits} credits</Badge>
            </CardHeader>
            <CardBody className="space-y-5">
              <div>
                <p className="label-text mb-1.5">Number of clips</p>
                <SegmentedControl
                  options={[
                    { id: "3", label: "3 clips" },
                    { id: "5", label: "5 clips" },
                    { id: "10", label: "10 clips" },
                  ]}
                  value={String(settings.outputCount)}
                  onChange={(value) =>
                    canEditSettings &&
                    setSettings((prev) => ({ ...prev, outputCount: Number(value) as RepurposeSettings["outputCount"] }))
                  }
                  ariaLabel="Number of clips"
                />
                <p className="mt-1.5 text-[11px] text-muted">
                  {settings.outputCount === 3 ? 12 : settings.outputCount === 5 ? 18 : 36} credits will be deducted.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Clip length" htmlFor="studio-length">
                  <Select
                    id="studio-length"
                    disabled={!canEditSettings}
                    value={settings.clipLength}
                    onChange={(event) =>
                      setSettings((prev) => ({ ...prev, clipLength: event.target.value as RepurposeSettings["clipLength"] }))
                    }
                  >
                    <option value="15-30">15–30 seconds</option>
                    <option value="30-60">30–60 seconds</option>
                    <option value="60-90">60–90 seconds</option>
                  </Select>
                </Field>
                <Field label="Caption style" htmlFor="studio-captions">
                  <Select
                    id="studio-captions"
                    disabled={!canEditSettings}
                    value={settings.captionStyle}
                    onChange={(event) =>
                      setSettings((prev) => ({ ...prev, captionStyle: event.target.value as RepurposeSettings["captionStyle"] }))
                    }
                  >
                    <option value="Clean">Clean</option>
                    <option value="Bold">Bold</option>
                    <option value="Karaoke">Karaoke</option>
                  </Select>
                </Field>
              </div>
              <div>
                <p className="label-text mb-1.5">Aspect ratios</p>
                <div className="flex flex-wrap gap-2">
                  {(["9:16", "1:1", "16:9"] as RepurposeSettings["aspects"]).map((aspect) => {
                    const active = settings.aspects.includes(aspect);
                    return (
                      <button
                        key={aspect}
                        type="button"
                        disabled={!canEditSettings}
                        aria-pressed={active}
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            aspects: prev.aspects.includes(aspect)
                              ? prev.aspects.filter((item) => item !== aspect)
                              : [...prev.aspects, aspect],
                          }))
                        }
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition disabled:opacity-60",
                          active
                            ? "border-accent/40 bg-accent-soft text-accent"
                            : "border-line bg-white text-slate-600 hover:border-slate-300",
                        )}
                      >
                        {active ? <Check className="h-3 w-3" /> : null} {aspect}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="label-text mb-1.5">Publish to</p>
                <div className="flex flex-wrap gap-2">
                  {(["youtube_shorts", "tiktok", "reels", "linkedin"] as RepurposeSettings["platforms"]).map((platform) => {
                    const active = settings.platforms.includes(platform);
                    return (
                      <button
                        key={platform}
                        type="button"
                        disabled={!canEditSettings}
                        aria-pressed={active}
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            platforms: prev.platforms.includes(platform)
                              ? prev.platforms.filter((item) => item !== platform)
                              : [...prev.platforms, platform],
                          }))
                        }
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition disabled:opacity-60",
                          active
                            ? "border-accent/40 bg-accent-soft text-accent"
                            : "border-line bg-white text-slate-600 hover:border-slate-300",
                        )}
                      >
                        {active ? <Check className="h-3 w-3" /> : null} {PLATFORM_LABELS[platform]}
                      </button>
                    );
                  })}
                </div>
              </div>
              {settingsError ? <p className="text-xs font-medium text-danger">{settingsError}</p> : null}
              <Divider />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button variant="ghost" onClick={() => setStep(0)}>
                  <ArrowLeft className="h-4 w-4" /> Back
                </Button>
                {canEditSettings ? (
                  <Button onClick={startProcessing}>
                    <Wand2 className="h-4 w-4" /> Start processing
                  </Button>
                ) : (
                  <Button onClick={() => setStep(job.status === "processing" ? 2 : job.status === "review" ? 3 : 4)}>
                    {job.status === "processing" ? "View progress" : job.status === "review" ? "Go to review" : "Go to export"}{" "}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>What happens next</CardTitle>
            </CardHeader>
            <CardBody>
              <ol className="space-y-3">
                {PROCESS_STAGES.map((stage, index) => (
                  <li key={stage.label} className="flex gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-500">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-[12px] font-medium text-slate-700">{stage.label}</p>
                      <p className="mt-0.5 text-[11px] leading-4 text-muted">{stage.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <Divider />
              <p className="text-[11px] leading-4 text-muted">
                Nothing is uploaded or rendered. The job produces deterministic mock timestamps, hooks and captions you
                can edit before export.
              </p>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            <CardBody className="px-5 py-8 sm:px-8">
              <div className="mx-auto max-w-md text-center">
                <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                  {job.status === "processing" ? <Loader2 className="h-7 w-7 animate-spin" /> : <CheckCircle2 className="h-7 w-7" />}
                </span>
                <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-ink">
                  {job.status === "processing" ? "Cutting your clips" : "Processing complete"}
                </h2>
                <p className="mt-1 text-xs leading-5 text-muted">
                  {job.status === "processing"
                    ? "Four lightweight stages run locally. You can leave this page — the job resumes when you return."
                    : "Open the review step to approve, edit and export your clips."}
                </p>
                <div className="mt-5">
                  <Progress value={(processingStep / PROCESS_STAGES.length) * 100} />
                  <p className="mt-1.5 text-[11px] text-muted">
                    Stage {Math.min(processingStep + 1, PROCESS_STAGES.length)} of {PROCESS_STAGES.length} ·{" "}
                    {Math.min(processingStep / PROCESS_STAGES.length, 1) * 100}% complete
                  </p>
                </div>
              </div>
              <ol className="mx-auto mt-7 max-w-md space-y-3">
                {PROCESS_STAGES.map((stage, index) => {
                  const done = processingStep > index || job.status !== "processing";
                  const current = job.status === "processing" && processingStep === index;
                  return (
                    <li
                      key={stage.label}
                      className={cn(
                        "flex items-start gap-3 rounded-lg border px-3 py-2.5 transition",
                        current ? "border-accent/40 bg-accent-soft/50" : "border-line bg-white",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                          done
                            ? "border-emerald-200 bg-emerald-50 text-success"
                            : current
                              ? "border-accent bg-accent text-white"
                              : "border-line bg-white text-slate-300",
                        )}
                      >
                        {done ? (
                          <Check className="h-3 w-3" />
                        ) : current ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className={cn("text-[12px] font-medium", current ? "text-accent" : done ? "text-slate-700" : "text-slate-400")}>
                          {stage.label}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-4 text-muted">{stage.detail}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {job.status !== "processing" ? (
                <div className="mt-6 flex justify-center">
                  <Button onClick={() => setStep(3)}>
                    Review {job.settings.outputCount} clips <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              ) : null}
            </CardBody>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Job details</CardTitle>
            </CardHeader>
            <CardBody>
              <MetaRow label="Source">{job.sourceTitle}</MetaRow>
              <MetaRow label="Length">{durationLabel(job.sourceDurationSec)}</MetaRow>
              <MetaRow label="Outputs">{job.settings.outputCount}</MetaRow>
              <MetaRow label="Clip length">{job.settings.clipLength.replace("-", "–")}s</MetaRow>
              <MetaRow label="Captions">{job.settings.captionStyle}</MetaRow>
              <MetaRow label="Credits">{job.creditsSpent}</MetaRow>
              <Divider />
              <p className="text-[11px] leading-4 text-muted">
                Mock processing is deterministic for each source, so regenerating the page produces the same clip
                selection.
              </p>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {step === 3 ? (
        <div>
          <Card className="mb-5">
            <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="success">{approved.length} approved</Badge>
                <Badge tone="warning">{pending.length} pending</Badge>
                <Badge tone="danger">{samples.length - approved.length - pending.length} rejected</Badge>
                <span className="text-[11px] text-muted">
                  {job.settings.outputCount} outputs · {job.settings.clipLength.replace("-", "–")}s ·{" "}
                  {job.settings.captionStyle} captions
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button variant="secondary" size="sm" onClick={approveAll} disabled={pending.length === 0}>
                  <ThumbsUp className="h-3.5 w-3.5" /> Approve all pending
                </Button>
                <Button size="sm" onClick={() => setStep(4)} disabled={approved.length === 0}>
                  Continue to export <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </Card>

          {samples.length === 0 ? (
            <Card>
              <EmptyState
                icon={Film}
                title="No outputs yet"
                description="Finish processing to generate clips, then review each hook and caption."
                primary={
                  <Button
                    onClick={() => {
                      completeJob(job.id);
                      toast({ title: "Outputs generated", description: "Review the clips below." });
                    }}
                  >
                    <RefreshCw className="h-4 w-4" /> Generate outputs
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {samples.map((output, index) => (
                <div
                  key={output.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-line bg-white shadow-card transition hover:border-slate-300 hover:shadow-pop"
                >
                  <button
                    type="button"
                    onClick={() => openEditor(output)}
                    className="relative aspect-video w-full overflow-hidden bg-slate-900 text-left"
                    aria-label={`Edit ${output.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={output.thumbnailUrl} alt="" className="h-full w-full object-cover opacity-90 transition group-hover:scale-[1.02]" />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/10 to-transparent" />
                    <span className="absolute left-2.5 top-2.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 shadow-sm">
                      #{index + 1} · {output.score}
                    </span>
                    <span className="absolute right-2.5 top-2.5 rounded-md bg-slate-950/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      {clock(output.endSec - output.startSec)}
                    </span>
                    <span className="absolute inset-x-2.5 bottom-2 line-clamp-2 text-[12px] font-semibold leading-4 text-white">
                      {output.hook}
                    </span>
                  </button>
                  <div className="flex flex-1 flex-col p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-[13px] font-medium leading-5 text-ink">{output.title}</p>
                      <OutputStatusBadge status={output.status} />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-4 text-muted">{output.captionText}</p>
                    <p className="mt-2 text-[10px] text-muted">
                      {clock(output.startSec)}–{clock(output.endSec)} · {output.platformCopy ? Object.keys(output.platformCopy).length : 0} platform copy
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t border-line/70 pt-2.5">
                      <Button variant="ghost" size="sm" onClick={() => openEditor(output)}>
                        Edit clip
                      </Button>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setOutputStatus(output, "approved")}
                          aria-label={`Approve ${output.title}`}
                          className={cn(
                            "rounded-md p-1.5 transition",
                            output.status === "approved" ? "bg-success-soft text-success" : "text-slate-400 hover:bg-slate-100 hover:text-success",
                          )}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setOutputStatus(output, "rejected")}
                          aria-label={`Reject ${output.title}`}
                          className={cn(
                            "rounded-md p-1.5 transition",
                            output.status === "rejected" ? "bg-danger-soft text-danger" : "text-slate-400 hover:bg-slate-100 hover:text-danger",
                          )}
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            regenerateOutput(output.id);
                            toast({ title: "Clip regenerated", description: "A fresh moment and caption were generated." });
                          }}
                          aria-label={`Regenerate ${output.title}`}
                          className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-accent"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {step === 4 ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            {job.savedAt ? (
              <div className="flex flex-col gap-2 rounded-xl border border-emerald-100 bg-success-soft/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-2 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" /> Saved to Vault {formatDateTime(job.savedAt)}
                </p>
                <div className="flex items-center gap-3">
                  <Link href="/vault" className="text-xs font-semibold text-emerald-900 hover:underline">
                    Open Vault
                  </Link>
                  <Link href="/calendar" className="text-xs font-semibold text-emerald-900 hover:underline">
                    Open calendar
                  </Link>
                </div>
              </div>
            ) : null}
            <Card>
              <CardHeader>
                <CardTitle subtitle={`${approved.length} approved clip${approved.length === 1 ? "" : "s"} ready to file.`}>
                  Export queue
                </CardTitle>
                <Button variant="ghost" size="sm" onClick={() => setStep(3)}>
                  Back to review
                </Button>
              </CardHeader>
              {approved.length === 0 ? (
                <EmptyState
                  icon={Layers}
                  title="No approved clips yet"
                  description="Approve at least one clip in the review step before exporting."
                  primary={<Button onClick={() => setStep(3)}>Go to review</Button>}
                />
              ) : (
                <ul className="divide-y divide-line/70">
                  {approved.map((output) => {
                    const asset = output.assetId ? scope.assets.find((item) => item.id === output.assetId) : undefined;
                    return (
                      <li key={output.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                        <span className="h-12 w-20 shrink-0 overflow-hidden rounded-md bg-slate-100">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={output.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-slate-800">{output.title}</p>
                          <p className="text-[11px] text-muted">
                            {clock(output.endSec - output.startSec)} · score {output.score} ·{" "}
                            {output.scheduled ? "On calendar" : "Not scheduled"}
                          </p>
                          {asset ? (
                            <Link href={`/vault/${asset.id}`} className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline">
                              In Vault <ArrowUpRight className="h-3 w-3" />
                            </Link>
                          ) : null}
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => downloadClip(output)}>
                          <Download className="h-3.5 w-3.5" /> MP4
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Finish the job</CardTitle>
              </CardHeader>
              <CardBody className="space-y-2">
                <Button className="w-full" onClick={saveToVault} disabled={approved.length === 0}>
                  <FolderPlus className="h-4 w-4" /> Save approved to Vault
                </Button>
                <Button variant="secondary" className="w-full" onClick={addToCalendar} disabled={approved.length === 0}>
                  <CalendarPlus className="h-4 w-4" /> Add to calendar
                </Button>
                <Button variant="ghost" className="w-full" onClick={downloadAll} disabled={approved.length === 0}>
                  <Download className="h-4 w-4" /> Download approved clips
                </Button>
                <p className="px-1 pt-1 text-[11px] leading-4 text-muted">
                  Saving is idempotent — clips already in the Vault are skipped. Calendar slots follow each selected
                  platform.
                </p>
              </CardBody>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Summary</CardTitle>
              </CardHeader>
              <CardBody>
                <MetaRow label="Source">{durationLabel(job.sourceDurationSec)}</MetaRow>
                <MetaRow label="Outputs generated">{samples.length}</MetaRow>
                <MetaRow label="Approved">{approved.length}</MetaRow>
                <MetaRow label="Scheduled">{approved.filter((output) => output.scheduled).length}</MetaRow>
                <MetaRow label="In Vault">{approved.filter((output) => output.assetId).length}</MetaRow>
                <MetaRow label="Credits">{job.creditsSpent}</MetaRow>
                <Divider />
                <p className="text-[11px] leading-4 text-muted">
                  Completed {job.completedAt ? formatDate(job.completedAt) : "—"}. Export is a local mock; files use the
                  bundled sample clip.
                </p>
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}

      <Drawer
        open={Boolean(editing && draft)}
        onClose={closeEditor}
        title={editing ? "Edit clip" : "Clip"}
        description={
          editing
            ? `${clock(editing.startSec)}–${clock(editing.endSec)} · score ${editing.score} · ${editing.status}`
            : undefined
        }
        width="max-w-2xl"
        footer={
          editing && draft ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    regenerateOutput(editing.id);
                    closeEditor();
                    toast({ title: "Clip regenerated", description: "New trim and caption generated." });
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                </Button>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setOutputStatus(editing, "rejected");
                    closeEditor();
                  }}
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </Button>
                <Button variant="secondary" size="sm" onClick={saveDraft}>
                  Save changes
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    updateOutput(editing.id, {
                      title: draft.title.trim() || editing.title,
                      hook: draft.hook.trim(),
                      captionText: draft.captionText.trim(),
                      startSec: Number(draft.startSec),
                      endSec: Number(draft.endSec),
                      platformCopy: draft.platformCopy,
                      status: "approved",
                    });
                    closeEditor();
                    toast({ title: "Clip approved", description: "Saved and marked approved." });
                  }}
                >
                  <Check className="h-3.5 w-3.5" /> Approve
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {editing && draft ? (
          <div className="space-y-4">
            <div className="relative aspect-video overflow-hidden rounded-lg bg-slate-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={editing.thumbnailUrl} alt="" className="h-full w-full object-cover opacity-90" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 to-transparent" />
              <span className="absolute bottom-2.5 left-3 right-3 line-clamp-2 text-sm font-semibold text-white">
                {draft.hook || editing.hook}
              </span>
              <span className="absolute right-2.5 top-2.5 rounded-md bg-slate-950/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
                {clock(Number(draft.endSec || 0) - Number(draft.startSec || 0))}
              </span>
            </div>
            <Field label="Title" htmlFor="clip-title">
              <Input
                id="clip-title"
                value={draft.title}
                onChange={(event) => setDraft((prev) => (prev ? { ...prev, title: event.target.value } : prev))}
              />
            </Field>
            <Field label="Opening hook" htmlFor="clip-hook" hint="The first line viewers see on the card.">
              <Input
                id="clip-hook"
                value={draft.hook}
                onChange={(event) => setDraft((prev) => (prev ? { ...prev, hook: event.target.value } : prev))}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start (seconds)" htmlFor="clip-start">
                <Input
                  id="clip-start"
                  type="number"
                  min="0"
                  value={draft.startSec}
                  onChange={(event) => setDraft((prev) => (prev ? { ...prev, startSec: event.target.value } : prev))}
                />
              </Field>
              <Field label="End (seconds)" htmlFor="clip-end">
                <Input
                  id="clip-end"
                  type="number"
                  min="1"
                  value={draft.endSec}
                  onChange={(event) => setDraft((prev) => (prev ? { ...prev, endSec: event.target.value } : prev))}
                />
              </Field>
            </div>
            <Field label="Caption" htmlFor="clip-caption" hint="Used for auto-captions and the post description.">
              <Textarea
                id="clip-caption"
                rows={4}
                value={draft.captionText}
                onChange={(event) => setDraft((prev) => (prev ? { ...prev, captionText: event.target.value } : prev))}
              />
            </Field>
            <div>
              <p className="label-text mb-1.5">Platform copy</p>
              <div className="space-y-3">
                {Array.from(new Set([...job.settings.platforms, ...Object.keys(draft.platformCopy)])).map((platform) => (
                  <Field key={platform} label={PLATFORM_LABELS[platform] ?? platform} htmlFor={`copy-${platform}`}>
                    <Textarea
                      id={`copy-${platform}`}
                      rows={2}
                      value={draft.platformCopy[platform] ?? ""}
                      onChange={(event) =>
                        setDraft((prev) =>
                          prev ? { ...prev, platformCopy: { ...prev.platformCopy, [platform]: event.target.value } } : prev,
                        )
                      }
                      placeholder="Caption and hashtags for this platform"
                    />
                  </Field>
                ))}
              </div>
            </div>
            {draftError ? <p className="text-xs font-medium text-danger">{draftError}</p> : null}
          </div>
        ) : null}
      </Drawer>

      <NewJobDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onCreated={(id) => router.push(`/studio/${id}`)}
      />
    </div>
  );
}
