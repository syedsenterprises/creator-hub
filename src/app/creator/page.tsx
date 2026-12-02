"use client";

import Link from "next/link";
import { ArrowUpRight, ExternalLink, Heart, Link2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { PlatformMark } from "@/components/platform";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Public links page — the shareable face of a workspace.
 * Renders the workspace's visible link cards from local state, plus a
 * GitHub Sponsors donate button. No tracking, no backend.
 */
export default function CreatorPage() {
  const { workspace, scope, recordLinkClick } = useStore();

  const links = scope.links.filter((link) => link.visible);
  const sponsorUrl = `https://github.com/sponsors/${workspace.sponsorHandle}`;

  return (
    <div className="flex min-h-screen flex-col items-center bg-canvas px-4 py-10 sm:py-14">
      <main className="w-full max-w-md">
        <div className="flex flex-col items-center text-center">
          <span
            className="flex h-20 w-20 items-center justify-center rounded-full text-2xl font-bold text-white shadow-card"
            style={{ background: workspace.brandKit.accentColor }}
          >
            {initials(workspace.name)}
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-[-0.02em] text-ink">{workspace.name}</h1>
          {workspace.tagline ? (
            <p className="mt-1.5 max-w-sm text-sm leading-6 text-muted">{workspace.tagline}</p>
          ) : null}
          <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">
            {workspace.presetLabel}
          </p>
        </div>

        <div className="mt-8 space-y-3">
          {links.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-white px-5 py-8 text-center">
              <Link2 className="mx-auto h-5 w-5 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-ink">No links yet</p>
              <p className="mt-1 text-xs leading-5 text-muted">
                {workspace.name} hasn&apos;t added any public links.
              </p>
            </div>
          ) : (
            links.map((link) => (
              <a
                key={link.id}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                onClick={() => recordLinkClick(link.id)}
                className={cn(
                  "group flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5",
                  "shadow-[0_1px_2px_rgba(15,23,42,.04)] transition hover:-translate-y-px hover:border-slate-300 hover:shadow-card",
                )}
              >
                <PlatformMark platform={link.platform} />
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold text-ink">{link.title}</span>
                  {link.description ? (
                    <span className="mt-0.5 block truncate text-xs text-muted">{link.description}</span>
                  ) : null}
                </span>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-accent" />
              </a>
            ))
          )}
        </div>

        <a
          href={sponsorUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-6 flex items-center gap-3 rounded-2xl border border-pink-100 bg-pink-50/70 px-4 py-3.5 transition hover:border-pink-200 hover:bg-pink-50"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pink-500 text-white">
            <Heart className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block text-sm font-semibold text-ink">Support {workspace.name}</span>
            <span className="mt-0.5 block text-xs leading-5 text-muted">
              If this work helps you, sponsoring keeps the tools free for everyone.
            </span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-pink-400" />
        </a>

        <p className="mt-8 text-center text-[11px] leading-5 text-muted">
          Made with{" "}
          <Link href="/home" className="font-medium text-accent hover:underline">
            Creator Hub
          </Link>{" "}
          — free &amp; open source. Your clicks stay in your browser; nothing is tracked.
        </p>
      </main>
    </div>
  );
}
