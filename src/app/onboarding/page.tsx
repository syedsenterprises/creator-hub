"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Link2,
  Loader2,
  Plug,
  Scissors,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Toggle } from "@/components/ui/input";
import { CreatorTypeIcon, PlatformMark } from "@/components/platform";
import { useStore } from "@/lib/store";
import { CHANNEL_CATALOG, CREATOR_TYPES, PLATFORMS, PRODUCT_NAME } from "@/lib/domain";
import { compactNumber } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { CreatorType, Platform } from "@/lib/types";

const STEPS = ["Preset", "Channels", "Workspace"];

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

const suggestedChannels = (type: CreatorType) => {
  const preset = CREATOR_TYPES.find((item) => item.id === type);
  return CHANNEL_CATALOG.filter((item) => preset?.channels.includes(item.platform));
};

export default function OnboardingPage() {
  const router = useRouter();
  const { createWorkspaceFromOnboarding, loadDemoIntoWorkspace } = useStore();

  const [step, setStep] = useState(0);
  const [type, setType] = useState<CreatorType>("video");
  const [selected, setSelected] = useState<Platform[]>(
    suggestedChannels("video").slice(0, 2).map((item) => item.platform),
  );
  const [connected, setConnected] = useState<Platform[]>([]);
  const [connecting, setConnecting] = useState(false);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [timezone, setTimezone] = useState("America/Los_Angeles");
  const [loadDemo, setLoadDemo] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const preset = CREATOR_TYPES.find((item) => item.id === type) ?? CREATOR_TYPES[0];
  const options = suggestedChannels(type);

  const choosePreset = (next: CreatorType) => {
    setType(next);
    setSelected(suggestedChannels(next).slice(0, 2).map((item) => item.platform));
    setConnected([]);
    setError("");
  };

  const toggleChannel = (platform: Platform) => {
    if (connected.length > 0) return;
    setSelected((prev) =>
      prev.includes(platform) ? prev.filter((item) => item !== platform) : [...prev, platform],
    );
    setError("");
  };

  const connect = () => {
    if (selected.length === 0) {
      setError("Pick at least one channel to connect.");
      return;
    }
    setError("");
    setConnecting(true);
    window.setTimeout(() => {
      setConnected(selected);
      setConnecting(false);
      toast({
        title: `${selected.length} channel${selected.length === 1 ? "" : "s"} connected`,
        description: "Mock connections only — no OAuth or platform login.",
      });
    }, 1200);
  };

  const finish = () => {
    if (name.trim().length < 2) {
      setError("Give the workspace a name with at least two characters.");
      return;
    }
    setError("");
    setCreating(true);
    const channels = (connected.length ? connected : selected).map((platform) => {
      const catalog = CHANNEL_CATALOG.find((item) => item.platform === platform);
      return {
        platform,
        handle: catalog?.handle ?? PLATFORMS[platform].short.toLowerCase(),
        displayName: catalog?.displayName ?? PLATFORMS[platform].label,
        followerCount: catalog?.followerCount ?? 5000,
      };
    });

    window.setTimeout(() => {
      const id = createWorkspaceFromOnboarding({
        name: name.trim(),
        creatorType: type,
        presetLabel: preset.label,
        currency,
        timezone,
        channels,
        loadDemoData: false,
      });
      if (loadDemo) loadDemoIntoWorkspace(id);
      toast({
        title: `${name.trim()} is ready`,
        description: loadDemo
          ? "A quarter of sample studio data was loaded."
          : "Start with a clean workspace — you can load sample data later.",
      });
      router.push("/home");
    }, 650);
  };

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[1.02fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[radial-gradient(circle_at_20%_0%,rgba(129,140,248,.35),transparent_45%),linear-gradient(150deg,#0f172a,#1e1b4b_55%,#312e81)] p-10 text-white lg:flex lg:flex-col">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 backdrop-blur">
            <Scissors className="h-4 w-4" />
          </span>
          <span className="text-[13px] font-semibold tracking-[-0.01em]">{PRODUCT_NAME}</span>
          <Badge tone="violet" className="ml-1 border-white/15 bg-white/10 text-indigo-100">
            Demo
          </Badge>
        </div>
        <div className="mt-auto max-w-md pb-6">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-indigo-200/70">Workspace setup</p>
          <h1 className="mt-3 text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] text-white">
            One workspace for the business of creating.
          </h1>
          <p className="mt-3 text-sm leading-6 text-indigo-100/75">
            Analytics, money, rights, sponsorships and repurposing — linked through one data model, with no real
            integrations.
          </p>
          <ul className="mt-7 space-y-3">
            {[
              { icon: ShieldCheck, title: "Rights radar", body: "Licenses, claims and evidence packets before deadlines." },
              { icon: Wallet, title: "Revenue that reconciles", body: "Contracts to invoices to payouts in one ledger." },
              { icon: Scissors, title: "Repurpose Studio", body: "Long video to platform clips with review and export." },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.07]">
                    <Icon className="h-4 w-4 text-indigo-200" />
                  </span>
                  <div>
                    <p className="text-[13px] font-medium text-white">{item.title}</p>
                    <p className="mt-0.5 text-[11px] leading-4 text-indigo-100/60">{item.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-8 rounded-xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-indigo-200/70">A typical Tuesday</p>
            <div className="mt-2.5 space-y-2">
              {[
                { label: "Invoice paid", value: "+$7,500", tone: "text-emerald-300" },
                { label: "Claim response due", value: "6 days", tone: "text-amber-300" },
                { label: "Clips ready to review", value: "5", tone: "text-indigo-200" },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between text-[11px]">
                  <span className="text-indigo-100/70">{row.label}</span>
                  <span className={cn("font-semibold tabular-nums", row.tone)}>{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-[10px] text-indigo-200/50">
          <span>Local-only demo · no data leaves this browser</span>
          <Link href="/home" className="inline-flex items-center gap-1 font-medium text-indigo-200 hover:text-white">
            Explore demo <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col bg-white">
        <header className="flex items-center justify-between border-b border-line px-5 py-4 lg:px-10">
          <div className="flex items-center gap-2 lg:hidden">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-white">
              <Scissors className="h-3.5 w-3.5" />
            </span>
            <span className="text-[13px] font-semibold">{PRODUCT_NAME}</span>
          </div>
          <div className="hidden items-center gap-2 text-[11px] text-muted lg:flex">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            Guided setup · about a minute
          </div>
          <Link href="/home" className="text-[11px] font-medium text-muted transition hover:text-ink">
            Skip for now
          </Link>
        </header>

        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 py-7 sm:px-8 lg:py-10">
          <div className="mb-7">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-700">
                Step {step + 1} of {STEPS.length} · {STEPS[step]}
              </span>
              <span className="text-muted">{Math.round((step / STEPS.length) * 100)}% complete</span>
            </div>
            <div className="mt-2 flex gap-1.5" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={3}>
              {STEPS.map((label, index) => (
                <span
                  key={label}
                  className={cn(
                    "h-1 flex-1 rounded-full transition-colors",
                    index <= step ? "bg-accent" : "bg-slate-200",
                  )}
                />
              ))}
            </div>
          </div>

          {step === 0 ? (
            <div className="flex-1">
              <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">What kind of creator are you?</h2>
              <p className="mt-1 text-[13px] leading-5 text-muted">
                This picks the starter modules, channel suggestions and the metrics that matter most.
              </p>
              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {CREATOR_TYPES.map((option) => {
                  const active = option.id === type;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => choosePreset(option.id)}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border p-3.5 text-left transition",
                        active
                          ? "border-accent/50 bg-accent-soft/50 shadow-[0_0_0_1px_rgba(79,70,229,.15)]"
                          : "border-line bg-white hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                          active ? "bg-accent text-white" : "bg-slate-100 text-slate-500",
                        )}
                      >
                        <CreatorTypeIcon type={option.id} className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className={cn("block text-[13px] font-semibold", active ? "text-accent" : "text-slate-800")}>
                          {option.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-4 text-muted">{option.description}</span>
                        <span className="mt-1.5 flex flex-wrap gap-1">
                          {option.channels.slice(0, 3).map((platform) => (
                            <span key={platform} className="rounded bg-white/80 px-1.5 py-0.5 text-[9px] font-medium text-slate-500">
                              {PLATFORMS[platform].label}
                            </span>
                          ))}
                        </span>
                      </span>
                      {active ? (
                        <span className="ml-auto mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <div className="mt-7 flex items-center justify-between gap-3">
                <p className="text-[11px] text-muted">
                  {preset.kpis.join(" · ")}
                </p>
                <Button onClick={() => setStep(1)}>
                  Continue <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="flex-1">
              <button
                type="button"
                onClick={() => setStep(0)}
                className="mb-3 inline-flex items-center gap-1.5 text-[11px] font-medium text-muted transition hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to presets
              </button>
              <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">Connect your channels</h2>
              <p className="mt-1 text-[13px] leading-5 text-muted">
                Suggested for {preset.short.toLowerCase()} creators. This is a mock connection — no login, no tokens, no
                API calls.
              </p>

              <div className="mt-5 space-y-2">
                {options.map((option) => {
                  const isSelected = selected.includes(option.platform);
                  const isConnected = connected.includes(option.platform);
                  return (
                    <button
                      key={option.platform}
                      type="button"
                      onClick={() => toggleChannel(option.platform)}
                      disabled={connected.length > 0}
                      aria-pressed={isSelected}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition disabled:cursor-default",
                        isConnected
                          ? "border-emerald-200 bg-success-soft/50"
                          : isSelected
                            ? "border-accent/40 bg-accent-soft/40"
                            : "border-line bg-white hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <PlatformMark platform={option.platform} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-medium text-slate-800">{PLATFORMS[option.platform].label}</span>
                          <span className="text-[11px] text-muted">{option.handle}</span>
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted">
                          {compactNumber(option.followerCount)} {PLATFORMS[option.platform].followerLabel} · suggested
                        </span>
                      </span>
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                          isConnected
                            ? "border-emerald-500 bg-success text-white"
                            : isSelected
                              ? "border-accent bg-accent text-white"
                              : "border-slate-300 bg-white",
                        )}
                      >
                        {isConnected || isSelected ? <Check className="h-3 w-3" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-col gap-2 rounded-xl border border-line bg-slate-50/70 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[12px] font-medium text-slate-800">
                    {connected.length > 0
                      ? `${connected.length} channel${connected.length === 1 ? "" : "s"} mock-connected`
                      : `${selected.length} selected`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {connected.length > 0
                      ? "You can connect more later in Settings."
                      : "Connecting adds 90 days of synthetic analytics."}
                  </p>
                </div>
                <Button variant="secondary" onClick={connect} loading={connecting} disabled={connected.length > 0 || selected.length === 0}>
                  {connected.length > 0 ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-success" /> Connected
                    </>
                  ) : connecting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Connecting…
                    </>
                  ) : (
                    <>
                      <Plug className="h-4 w-4" /> Connect selected
                    </>
                  )}
                </Button>
              </div>

              {error ? <p className="mt-2 text-xs font-medium text-danger">{error}</p> : null}

              <div className="mt-7 flex items-center justify-between gap-3 border-t border-line pt-4">
                <p className="flex items-center gap-1.5 text-[11px] text-muted">
                  <Clock3 className="h-3.5 w-3.5" /> Takes a moment — it&apos;s simulated.
                </p>
                <Button onClick={() => setStep(2)} disabled={connected.length === 0 || connecting}>
                  Continue <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="flex-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="mb-3 inline-flex items-center gap-1.5 text-[11px] font-medium text-muted transition hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to channels
              </button>
              <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">Name your workspace</h2>
              <p className="mt-1 text-[13px] leading-5 text-muted">
                You can change everything later in Settings. The workspace becomes the active profile in the demo shell.
              </p>

              <div className="mt-5 space-y-4">
                <Field label="Workspace name" htmlFor="onboarding-name">
                  <Input
                    id="onboarding-name"
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      setError("");
                    }}
                    placeholder="e.g. Maya Chen Studio"
                    autoFocus
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Reporting currency" htmlFor="onboarding-currency">
                    <Select id="onboarding-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                      {CURRENCIES.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Timezone" htmlFor="onboarding-timezone">
                    <Select id="onboarding-timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)}>
                      {TIMEZONES.map((item) => (
                        <option key={item} value={item}>
                          {item.replace("_", " ")}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>

                <div className="rounded-xl border border-line bg-slate-50/70 px-4 py-3.5">
                  <Toggle
                    checked={loadDemo}
                    onChange={setLoadDemo}
                    label="Load a sample quarter"
                    description="Assets, a claim, six deals, invoices, a calendar and a repurpose job — so every screen has something to show."
                  />
                </div>

                <div className="rounded-xl border border-line bg-white p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Summary</p>
                  <div className="mt-2 space-y-2 text-[12px]">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">Preset</span>
                      <span className="font-medium text-slate-800">{preset.label}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">Channels</span>
                      <span className="flex items-center gap-1.5 font-medium text-slate-800">
                        {connected.map((platform) => (
                          <PlatformMark key={platform} platform={platform} size="xs" />
                        ))}
                        {connected.length} mock-connected
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">Currency &amp; locale</span>
                      <span className="font-medium text-slate-800">
                        {currency} · {timezone.split("/").pop()?.replace("_", " ")}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted">Sample data</span>
                      <Badge tone={loadDemo ? "success" : "neutral"}>{loadDemo ? "Included" : "Clean workspace"}</Badge>
                    </div>
                  </div>
                </div>

                {error ? <p className="text-xs font-medium text-danger">{error}</p> : null}

                <div className="flex items-center justify-between gap-3">
                  <p className="flex items-center gap-1.5 text-[11px] text-muted">
                    <Link2 className="h-3.5 w-3.5" /> {connected.length} of {options.length} suggested channels
                  </p>
                  <Button onClick={finish} loading={creating} disabled={creating}>
                    {creating ? "Creating…" : "Create workspace"} <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          <footer className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-[10px] text-muted">
            <span>All data is stored locally in your browser.</span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-success" /> No real accounts or payments
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
}
