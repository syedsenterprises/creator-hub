import {
  Gamepad2,
  Globe2,
  Instagram,
  Mail,
  Music2,
  Radio,
  Twitch,
  Video,
  Youtube,
  type LucideIcon,
} from "lucide-react";
import { PLATFORMS } from "@/lib/domain";
import type { Platform } from "@/lib/types";
import { cn } from "@/lib/utils";

const icons: Record<Platform, LucideIcon> = {
  youtube: Youtube,
  twitch: Twitch,
  instagram: Instagram,
  tiktok: Video,
  substack: Mail,
  beehiiv: Mail,
  spotify: Music2,
  apple: Music2,
  steam: Gamepad2,
  itch: Gamepad2,
  other: Globe2,
};

export function PlatformMark({
  platform,
  size = "md",
  className,
}: {
  platform: Platform;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const Icon = icons[platform];
  const sizes = {
    xs: "h-6 w-6",
    sm: "h-7 w-7",
    md: "h-9 w-9",
  };
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg border border-line bg-white text-slate-600 shadow-[0_1px_1px_rgba(15,23,42,.03)]",
        sizes[size],
        className,
      )}
      style={{ color: PLATFORMS[platform].color }}
      title={PLATFORMS[platform].label}
    >
      <Icon className={size === "md" ? "h-4 w-4" : "h-3.5 w-3.5"} strokeWidth={1.8} />
    </span>
  );
}

export function PlatformChip({ platform }: { platform: Platform }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: PLATFORMS[platform].color }} />
      {PLATFORMS[platform].label}
    </span>
  );
}

export function ChannelDot({ color, className }: { color: string; className?: string }) {
  return <span className={cn("inline-block h-2 w-2 shrink-0 rounded-full", className)} style={{ background: color }} />;
}

export function CreatorTypeIcon({ type, className }: { type: string; className?: string }) {
  const map: Record<string, LucideIcon> = {
    video: Video,
    newsletter: Mail,
    podcast: Radio,
    streaming: Twitch,
    gamedev: Gamepad2,
    social: Instagram,
  };
  const Icon = map[type] ?? Globe2;
  return <Icon className={className} />;
}
