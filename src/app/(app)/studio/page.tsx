"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Captions,
  CheckCircle2,
  Clock3,
  Film,
  Layers,
  Loader2,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Wand2,
} from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/misc";
import { NewJobDialog } from "@/components/studio/new-job-dialog";
import { useStore } from "@/lib/store";
import { useQuery } from "@/lib/use-query";
import { hoursSaved } from "@/lib/metrics";
import { durationLabel, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { JobStatus, RepurposeJob } from "@/lib/types";

const STATUS: Record<JobStatus, { label: string; tone: BadgeTone }> = {
  queued: { label: "Queued", tone: "neutral" },
  processing: { label: "Processing", tone: "info" },
  review: { label: "Ready for review", tone: "warning" },
  exported: { label: "Exported", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
};

function JobStatusBadge({ status }: { status: JobStatus }) {
  const meta = STATUS[status];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  );
}

function JobCard({ job }: { job: RepurposeJob }) {
  const { scope } = useStore();
  const outputs = scope.outputs.filter((output) => output.jobId === job.id);
  const approved = outputs.filter((output) => output.status === "approved").length;
  const source = job.sourceAssetId ? scope.assets.find((asset) => asset.id === job.sourceAssetId) : undefined;
  const action =
    job.status === "review"
      ? "Review clips"
      : job.status === "exported"
        ? "Open job"
        : job.status === "processing"
          ? "View progress"
          : "Continue setup";

  return (
    <Link
      href={`/studio/${job.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-line bg-white shadow-card transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-pop"
    >
      <div className="relative h-32 overflow-hidden bg-slate-100">
        {source?.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={source.thumbnailUrl}
            alt=""
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-50 via-slate-50 to-violet-50">
            <Scissors className="h-7 w-7 text-accent/60" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/10 to-transparent" />
        <div className="absolute left-3 top-3">
          <JobStatusBadge status={job.status} />
        </div>
        <div className="absolute inset-x-3 bottom-2.5 flex items-center gap-2 text-[10px] font-medium text-white/85">
          <span className="inline-flex items-center gap-1">
            <Clock3 className="h-3 w-3" /> {durationLabel(job.sourceDurationSec)}
          </span>
          <span>·</span>
          <span className="truncate">{job.sourceTitle}</span>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="line-clamp-2 text-[13px] font-semibold leading-5 text-ink">{job.sourceTitle}</p>
        <p className="mt-1 text-[11px] text-muted">
          {job.settings.outputCount} outputs · {job.settings.clipLength.replace("-", "–")}s · {job.settings.captionStyle}{" "}
          captions
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {job.settings.platforms.slice(0, 3).map((platform) => (
            <span key={platform} className="chip capitalize">
              {platform.replace("_", " ")}
            </span>
          ))}
          {job.settings.platforms.length > 3 ? <span className="chip">+{job.settings.platforms.length - 3}</span> : null}
        </div>
        <div className="mt-auto pt-4">
          {outputs.length > 0 ? (
            <div className="mb-2.5">
              <div className="mb-1 flex items-center justify-between text-[10px] text-muted">
                <span>
                  {approved} of {outputs.length} approved
                </span>
                <span>{Math.round((approved / outputs.length) * 100)}%</span>
              </div>
              <Progress value={(approved / outputs.length) * 100} tone={approved === outputs.length ? "success" : "accent"} />
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-muted">
              {job.creditsSpent} credits · {formatDate(job.createdAt, "MMM d")}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
              {action} <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export default function StudioPage() {
  const { scope } = useStore();
  const router = useRouter();
  const query = useQuery();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<JobStatus | "all">("all");

  useEffect(() => {
    if (query.new === "1") setOpen(true);
  }, [query.new]);

  const jobs = useMemo(
    () =>
      scope.jobs
        .filter((job) => {
          if (status !== "all" && job.status !== status) return false;
          if (!q.trim()) return true;
          return job.sourceTitle.toLowerCase().includes(q.trim().toLowerCase());
        })
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    [scope.jobs, status, q],
  );
  const outputs = scope.outputs;
  const approved = outputs.filter((output) => output.status === "approved").length;
  const credits = scope.jobs.reduce((sum, job) => sum + job.creditsSpent, 0);
  const reviewJobs = scope.jobs.filter((job) => job.status === "review").length;
  const savedHours = hoursSaved(outputs, scope.invoices, scope.licenses);

  return (
    <div className="page-wrap">
      <PageHeader
        title="Repurpose Studio"
        subtitle="Cut one long video or podcast into vertical clips with hooks, captions and per-platform copy."
        eyebrow="Create"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> New job
          </Button>
        }
      />

      <div className="mb-5 overflow-hidden rounded-xl bg-[radial-gradient(circle_at_85%_-20%,rgba(129,140,248,.55),transparent_55%),linear-gradient(120deg,#111827,#1e1b4b_55%,#312e81)] px-5 py-6 text-white shadow-card sm:px-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-indigo-100">
              <Sparkles className="h-3 w-3" /> Mock AI · runs locally
            </p>
            <h2 className="mt-3 text-2xl font-semibold leading-tight tracking-[-0.02em] text-white">
              Long video in.
              <br className="hidden sm:block" /> Platform-ready clips out.
            </h2>
            <p className="mt-2 max-w-md text-[13px] leading-5 text-indigo-100/80">
              Pick a source, choose 3–10 outputs, and review hooks, trims and copy before anything reaches the calendar
              or Vault.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => setOpen(true)}>
                <Scissors className="h-4 w-4" /> Start a job
              </Button>
              {reviewJobs > 0 ? (
                <Button
                  variant="secondary"
                  className="border-white/20 bg-white/10 text-white hover:bg-white/15"
                  onClick={() => setStatus("review")}
                >
                  <Layers className="h-4 w-4" /> {reviewJobs} ready for review
                </Button>
              ) : null}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:max-w-sm">
            {[
              { icon: Wand2, label: "Moment detection", sub: "Scored hooks" },
              { icon: Captions, label: "Caption styles", sub: "Clean to karaoke" },
              { icon: Film, label: "Per-platform copy", sub: "Shorts, TikTok, Reels" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="rounded-lg border border-white/10 bg-white/[0.06] px-3 py-3 backdrop-blur">
                  <Icon className="h-4 w-4 text-indigo-200" />
                  <p className="mt-2 text-[11px] font-semibold text-white">{item.label}</p>
                  <p className="mt-0.5 text-[10px] text-indigo-100/60">{item.sub}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Jobs", value: String(scope.jobs.length), sub: `${reviewJobs} awaiting review`, icon: Scissors },
          { label: "Clips generated", value: String(outputs.length), sub: `${approved} approved`, icon: Layers },
          { label: "Credits spent", value: String(credits), sub: "Mock credits", icon: Sparkles },
          { label: "Hours saved", value: String(savedHours), sub: "Estimated editing time", icon: Clock3 },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{item.label}</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums tracking-[-0.02em] text-ink">{item.value}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{item.sub}</p>
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-accent">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line/70 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
          <div className="relative sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search jobs by source title"
              className="pl-8"
              aria-label="Search repurpose jobs"
            />
          </div>
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 sm:ml-auto">
            {([
              { id: "all", label: "All" },
              { id: "queued", label: "Queued" },
              { id: "processing", label: "Processing" },
              { id: "review", label: "Review" },
              { id: "exported", label: "Exported" },
            ] as { id: JobStatus | "all"; label: string }[]).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setStatus(option.id)}
                className={cn(
                  "shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                  status === option.id
                    ? "border-accent bg-accent text-white"
                    : "border-line bg-white text-slate-600 hover:border-slate-300",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <CardBody>
          {jobs.length === 0 ? (
            <EmptyState
              icon={Scissors}
              title={q || status !== "all" ? "No jobs match these filters" : "No repurpose jobs yet"}
              description={
                q || status !== "all"
                  ? "Clear the search or pick a different status."
                  : "Turn a long video or podcast into vertical clips in a few clicks."
              }
              primary={
                q || status !== "all" ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setQ("");
                      setStatus("all");
                    }}
                  >
                    Clear filters
                  </Button>
                ) : (
                  <Button onClick={() => setOpen(true)}>
                    <Plus className="h-4 w-4" /> Start a job
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {jobs.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {scope.jobs.some((job) => job.status === "review" || job.status === "processing") ? (
        <Card className="mt-5">
          <CardHeader>
            <CardTitle subtitle="Jobs that still need a human decision.">In flight</CardTitle>
          </CardHeader>
          <ul className="divide-y divide-line/70">
            {scope.jobs
              .filter((job) => job.status === "review" || job.status === "processing")
              .map((job) => (
                <li key={job.id}>
                  <Link
                    href={`/studio/${job.id}`}
                    className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-slate-50/70 sm:px-5"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-accent">
                      {job.status === "processing" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-slate-800">{job.sourceTitle}</p>
                      <p className="text-[11px] text-muted">
                        {job.status === "processing"
                          ? "Finding moments and cutting clips…"
                          : `${scope.outputs.filter((output) => output.jobId === job.id && output.status === "pending").length} clips waiting for approval`}
                      </p>
                    </div>
                    <JobStatusBadge status={job.status} />
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300" />
                  </Link>
                </li>
              ))}
          </ul>
        </Card>
      ) : null}

      <NewJobDialog open={open} onClose={() => setOpen(false)} onCreated={(id) => router.push(`/studio/${id}`)} />
    </div>
  );
}
