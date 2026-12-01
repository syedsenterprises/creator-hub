"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Clock3,
  FileVideo,
  Link2,
  Library,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { Modal } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/tabs";
import { useStore } from "@/lib/store";
import { durationLabel } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { RepurposeSettings } from "@/lib/types";

type SourceMode = "library" | "upload" | "url" | "sample";

const PLATFORM_OPTIONS: { id: RepurposeSettings["platforms"][number]; label: string }[] = [
  { id: "youtube_shorts", label: "YouTube Shorts" },
  { id: "tiktok", label: "TikTok" },
  { id: "reels", label: "Instagram Reels" },
  { id: "linkedin", label: "LinkedIn" },
];

const ASPECT_OPTIONS: { id: RepurposeSettings["aspects"][number]; label: string }[] = [
  { id: "9:16", label: "Vertical 9:16" },
  { id: "1:1", label: "Square 1:1" },
  { id: "16:9", label: "Landscape 16:9" },
];

const DEFAULT_TITLE: Record<SourceMode, string> = {
  library: "",
  upload: "",
  url: "",
  sample: "Studio vlog — the $200 keyboard build",
};

export function NewJobDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (jobId: string) => void;
}) {
  const { scope, workspace, createJob } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const libraryAssets = scope.assets.filter(
    (asset) => asset.status !== "archived" && ["video", "audio", "clip"].includes(asset.type),
  );

  const [mode, setMode] = useState<SourceMode>(libraryAssets.length ? "library" : "sample");
  const [assetId, setAssetId] = useState(libraryAssets[0]?.id ?? "");
  const [url, setUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState(0);
  const [title, setTitle] = useState("");
  const [outputCount, setOutputCount] = useState<RepurposeSettings["outputCount"]>(3);
  const [clipLength, setClipLength] = useState<RepurposeSettings["clipLength"]>("30-60");
  const [aspects, setAspects] = useState<RepurposeSettings["aspects"]>(["9:16"]);
  const [captionStyle, setCaptionStyle] = useState<RepurposeSettings["captionStyle"]>("Clean");
  const [platforms, setPlatforms] = useState<RepurposeSettings["platforms"]>(["youtube_shorts", "tiktok"]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setMode(libraryAssets.length ? "library" : "sample");
    setAssetId(libraryAssets[0]?.id ?? "");
    setUrl("");
    setFileName("");
    setFileSize(0);
    setTitle("");
    setOutputCount(3);
    setClipLength("30-60");
    setAspects(["9:16"]);
    setCaptionStyle("Clean");
    setPlatforms(["youtube_shorts", "tiktok"]);
    setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const selectedAsset = libraryAssets.find((asset) => asset.id === assetId);
  const credits = outputCount === 3 ? 12 : outputCount === 5 ? 18 : 36;

  const onFile = (file: File | undefined) => {
    if (!file) return;
    setError("");
    if (!file.type.startsWith("video/") && !file.type.startsWith("audio/")) {
      setError("Choose a video or audio file.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("Files must be 25 MB or smaller in this demo.");
      return;
    }
    setFileName(file.name);
    setFileSize(file.size);
    setTitle(file.name.replace(/\.[a-z0-9]+$/i, ""));
  };

  const sourceDuration = () => {
    if (mode === "library") return selectedAsset?.durationSec ?? 600;
    if (mode === "sample") return 742;
    if (mode === "upload") return 600;
    return 900;
  };

  const sourceType = () => {
    if (mode === "library") return selectedAsset?.type === "audio" ? "podcast" : "long_video";
    if (mode === "sample") return "long_video";
    if (mode === "upload") return fileName.match(/\.(mp3|wav|m4a)$/i) ? "podcast" : "upload";
    return "long_video";
  };

  const submit = () => {
    let sourceTitle = "";
    let sourceAssetId: string | null = null;
    let sourceUrl: string | undefined;

    if (mode === "library") {
      if (!selectedAsset) {
        setError("Pick a video or audio file from your library.");
        return;
      }
      sourceTitle = selectedAsset.title;
      sourceAssetId = selectedAsset.id;
      sourceUrl = selectedAsset.sourceUrl;
    } else if (mode === "upload") {
      if (!fileName) {
        setError("Choose a file to mock-upload first.");
        return;
      }
      sourceTitle = title.trim() || fileName;
    } else if (mode === "url") {
      if (!/^https?:\/\/\S+\.\S+/.test(url.trim())) {
        setError("Paste a full http(s) URL.");
        return;
      }
      sourceTitle = title.trim() || "Linked source video";
      sourceUrl = url.trim();
    } else {
      sourceTitle = title.trim() || DEFAULT_TITLE.sample;
    }

    if (aspects.length === 0) {
      setError("Pick at least one aspect ratio.");
      return;
    }
    if (platforms.length === 0) {
      setError("Pick at least one destination platform.");
      return;
    }

    const jobId = createJob({
      sourceAssetId,
      sourceTitle,
      sourceType: sourceType(),
      sourceDurationSec: sourceDuration(),
      sourceLanguage: "English (US)",
      sourceUrl,
      settings: {
        outputCount,
        clipLength,
        aspects,
        captionStyle,
        platforms,
        brandColor: workspace.brandKit.accentColor,
        brandFont: workspace.brandKit.font,
      },
    });
    toast({
      title: "Repurpose job queued",
      description: `${outputCount} clips · ${credits} credits · mock processing only.`,
    });
    onClose();
    onCreated?.(jobId);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New repurpose job"
      description="Turn one long asset into platform-ready clips. Everything runs locally against mock media."
      size="lg"
      footer={
        <>
          <span className="mr-auto hidden items-center gap-1.5 text-[11px] text-muted sm:flex">
            <Sparkles className="h-3.5 w-3.5 text-accent" /> {credits} credits · {outputCount} clips
          </span>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>
            <Sparkles className="h-4 w-4" /> Start repurposing
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <section>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Source</p>
          <SegmentedControl
            options={[
              { id: "library", label: "From library" },
              { id: "upload", label: "Upload" },
              { id: "url", label: "Paste URL" },
              { id: "sample", label: "Sample" },
            ]}
            value={mode}
            onChange={(value) => {
              setMode(value as SourceMode);
              setError("");
            }}
            size="sm"
            ariaLabel="Source type"
          />
          <div className="mt-3">
            {mode === "library" ? (
              libraryAssets.length ? (
                <div className="space-y-3">
                  <Field label="Choose a source asset" htmlFor="job-source-asset">
                    <Select
                      id="job-source-asset"
                      value={assetId}
                      onChange={(event) => setAssetId(event.target.value)}
                    >
                      {libraryAssets.map((asset) => (
                        <option key={asset.id} value={asset.id}>
                          {asset.title} · {durationLabel(asset.durationSec)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {selectedAsset ? (
                    <div className="flex items-center gap-3 rounded-lg border border-line bg-slate-50/70 px-3 py-2.5">
                      <span className="h-10 w-16 shrink-0 overflow-hidden rounded-md bg-slate-200">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={selectedAsset.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-slate-800">{selectedAsset.title}</p>
                        <p className="text-[11px] text-muted">
                          {selectedAsset.type} · {durationLabel(selectedAsset.durationSec)} · {selectedAsset.tags.slice(0, 2).join(", ")}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="rounded-lg border border-line bg-slate-50 px-3 py-3 text-xs text-muted">
                  No eligible video or audio assets yet. Upload one in the Vault, or use the sample source.
                </p>
              )
            ) : null}

            {mode === "upload" ? (
              <div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="video/*,audio/*"
                  className="hidden"
                  onChange={(event) => onFile(event.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-7 text-center transition hover:border-accent/50 hover:bg-accent-soft/30"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-accent shadow-sm">
                    <UploadCloud className="h-4 w-4" />
                  </span>
                  <span className="text-[13px] font-medium text-slate-800">
                    {fileName ? fileName : "Choose a video or audio file"}
                  </span>
                  <span className="text-[11px] text-muted">
                    {fileName
                      ? `${(fileSize / (1024 * 1024)).toFixed(1)} MB · metadata only in this demo`
                      : "MP4, MOV, MP3 or WAV · up to 25 MB"}
                  </span>
                </button>
                {fileName ? (
                  <Field label="Clip title" htmlFor="job-upload-title" className="mt-3">
                    <Input
                      id="job-upload-title"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="Give the source a working title"
                    />
                  </Field>
                ) : null}
              </div>
            ) : null}

            {mode === "url" ? (
              <div className="space-y-3">
                <Field label="Source URL" htmlFor="job-url" hint="Mock only — nothing is fetched.">
                  <div className="relative">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="job-url"
                      value={url}
                      onChange={(event) => setUrl(event.target.value)}
                      placeholder="https://youtube.com/watch?v=…"
                      className="pl-8"
                    />
                  </div>
                </Field>
                <Field label="Working title (optional)" htmlFor="job-url-title">
                  <Input
                    id="job-url-title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="e.g. Desk setup tour 2026"
                  />
                </Field>
              </div>
            ) : null}

            {mode === "sample" ? (
              <div className="flex items-center gap-3 rounded-lg border border-line bg-slate-50/70 px-3 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-accent shadow-sm">
                  <FileVideo className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-slate-800">Sample source · 12 min studio vlog</p>
                  <p className="text-[11px] text-muted">Bundled demo footage with music and voiceover.</p>
                </div>
                <Badge tone="info">Included</Badge>
              </div>
            ) : null}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[10px] text-muted">
            <Clock3 className="h-3 w-3" /> Estimated source length: {durationLabel(sourceDuration())}
          </p>
        </section>

        <section>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Output settings</p>
          <div className="space-y-4 rounded-xl border border-line bg-white p-3.5">
            <div>
              <p className="label-text mb-1.5">Number of clips</p>
              <SegmentedControl
                options={[
                  { id: "3", label: "3 clips" },
                  { id: "5", label: "5 clips" },
                  { id: "10", label: "10 clips" },
                ]}
                value={String(outputCount)}
                onChange={(value) => setOutputCount(Number(value) as RepurposeSettings["outputCount"])}
                ariaLabel="Number of clips"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Clip length" htmlFor="job-length">
                <Select
                  id="job-length"
                  value={clipLength}
                  onChange={(event) => setClipLength(event.target.value as RepurposeSettings["clipLength"])}
                >
                  <option value="15-30">15–30 seconds</option>
                  <option value="30-60">30–60 seconds</option>
                  <option value="60-90">60–90 seconds</option>
                </Select>
              </Field>
              <Field label="Caption style" htmlFor="job-captions">
                <Select
                  id="job-captions"
                  value={captionStyle}
                  onChange={(event) => setCaptionStyle(event.target.value as RepurposeSettings["captionStyle"])}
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
                {ASPECT_OPTIONS.map((option) => {
                  const active = aspects.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setAspects((prev) =>
                          prev.includes(option.id) ? prev.filter((item) => item !== option.id) : [...prev, option.id],
                        )
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
                        active
                          ? "border-accent/40 bg-accent-soft text-accent"
                          : "border-line bg-white text-slate-600 hover:border-slate-300",
                      )}
                    >
                      {active ? <Check className="h-3 w-3" /> : null}
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="label-text mb-1.5">Publish to</p>
              <div className="flex flex-wrap gap-2">
                {PLATFORM_OPTIONS.map((option) => {
                  const active = platforms.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setPlatforms((prev) =>
                          prev.includes(option.id) ? prev.filter((item) => item !== option.id) : [...prev, option.id],
                        )
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
                        active
                          ? "border-accent/40 bg-accent-soft text-accent"
                          : "border-line bg-white text-slate-600 hover:border-slate-300",
                      )}
                    >
                      {active ? <Check className="h-3 w-3" /> : null}
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <div className="flex items-start gap-2 rounded-lg border border-indigo-100 bg-accent-soft/50 px-3 py-2.5">
          <Library className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
          <p className="text-[11px] leading-4 text-indigo-900/80">
            This is a simulation: no video is rendered or uploaded. Processing completes in about six seconds and the
            clips can be saved to the Vault and scheduled on the calendar.
          </p>
        </div>

        {error ? <p className="text-xs font-medium text-danger">{error}</p> : null}
      </div>
    </Modal>
  );
}
