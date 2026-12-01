"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  ChartLine,
  Handshake,
  Home,
  Library,
  Plus,
  RefreshCw,
  Scissors,
  Settings,
  ShieldAlert,
  Upload,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Modal } from "@/components/ui/dialog";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

interface Command {
  id: string;
  label: string;
  group: string;
  hint?: string;
  href?: string;
  icon: LucideIcon;
  run?: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { state, scope, setActiveWorkspace, resetDemo } = useStore();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
    }
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const base: Command[] = [
      { id: "home", label: "Go to Home", group: "Navigate", href: "/home", icon: Home },
      { id: "analytics", label: "Go to Analytics", group: "Navigate", href: "/analytics", icon: ChartLine },
      { id: "revenue", label: "Go to Revenue", group: "Navigate", href: "/revenue", icon: Wallet },
      { id: "calendar", label: "Go to Calendar", group: "Navigate", href: "/calendar", icon: CalendarDays },
      { id: "vault", label: "Go to Vault", group: "Navigate", href: "/vault", icon: Library },
      { id: "claims", label: "Go to Claims", group: "Navigate", href: "/claims", icon: ShieldAlert },
      { id: "deals", label: "Go to Deals", group: "Navigate", href: "/deals", icon: Handshake },
      { id: "studio", label: "Go to Repurpose Studio", group: "Navigate", href: "/studio", icon: Scissors },
      { id: "settings", label: "Go to Settings", group: "Navigate", href: "/settings", icon: Settings },
      { id: "new-deal", label: "Create a deal", group: "Quick actions", href: "/deals?new=1", icon: Plus },
      { id: "upload", label: "Upload an asset", group: "Quick actions", href: "/vault?upload=1", icon: Upload },
      { id: "new-job", label: "New repurpose job", group: "Quick actions", href: "/studio?new=1", icon: Scissors },
      { id: "new-calendar", label: "Schedule a post", group: "Quick actions", href: "/calendar?new=1", icon: CalendarDays },
      {
        id: "reset",
        label: "Reset demo data",
        group: "Demo",
        hint: "Restores the three sample studios",
        icon: RefreshCw,
        run: () => {
          resetDemo();
          router.push("/home");
        },
      },
    ];
    state.workspaces.forEach((workspace) => {
      base.push({
        id: `ws-${workspace.id}`,
        label: `Switch to ${workspace.name}`,
        group: "Workspaces",
        hint: workspace.presetLabel,
        icon: Home,
        run: () => setActiveWorkspace(workspace.id),
        href: "/home",
      });
    });
    return base;
  }, [router, setActiveWorkspace, resetDemo, state.workspaces]);

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return commands;
    return commands.filter(
      (command) =>
        command.label.toLowerCase().includes(value) ||
        command.group.toLowerCase().includes(value) ||
        command.hint?.toLowerCase().includes(value),
    );
  }, [commands, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, Command[]>();
    filtered.forEach((command) => {
      const list = map.get(command.group) ?? [];
      list.push(command);
      map.set(command.group, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const run = (command: Command) => {
    onClose();
    command.run?.();
    if (command.href) router.push(command.href);
  };

  return (
    <Modal open={open} onClose={onClose} hideClose size="md" className="sm:max-w-xl" title={undefined}>
      <div className="-mx-1 -mt-1">
        <div className="flex items-center gap-2 border-b border-line pb-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Jump to</span>
          <span className="ml-auto rounded border border-line bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-muted">
            {scope.workspace.name}
          </span>
        </div>
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((value) => Math.min(value + 1, filtered.length - 1));
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((value) => Math.max(value - 1, 0));
            }
            if (event.key === "Enter" && filtered[active]) {
              event.preventDefault();
              run(filtered[active]);
            }
          }}
          placeholder="Search pages, actions, workspaces…"
          aria-label="Command palette search"
          className="mt-3 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
        />
        <div className="mt-2 max-h-[52vh] overflow-y-auto pb-1 thin-scrollbar">
          {filtered.length === 0 ? (
            <p className="px-2 py-8 text-center text-xs text-muted">No matches. Try &ldquo;vault&rdquo;, &ldquo;invoice&rdquo; or &ldquo;studio&rdquo;.</p>
          ) : (
            grouped.map(([group, items]) => (
              <div key={group} className="mt-2">
                <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">{group}</p>
                {items.map((command) => {
                  const index = filtered.indexOf(command);
                  const Icon = command.icon;
                  return (
                    <button
                      key={command.id}
                      type="button"
                      onMouseEnter={() => setActive(index)}
                      onClick={() => run(command)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[13px] transition-colors",
                        active === index ? "bg-accent-soft text-ink" : "text-slate-600 hover:bg-slate-50",
                      )}
                    >
                      <Icon className={cn("h-4 w-4 shrink-0", active === index ? "text-accent" : "text-slate-400")} aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{command.label}</span>
                      {command.hint ? <span className="hidden truncate text-[10px] text-muted sm:block">{command.hint}</span> : null}
                      <ArrowRight className={cn("h-3 w-3 shrink-0", active === index ? "text-accent" : "text-slate-300")} />
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-[10px] text-muted">
          <span className="inline-flex items-center gap-2">
            <kbd className="rounded border border-line bg-slate-50 px-1 py-0.5">↑</kbd>
            <kbd className="rounded border border-line bg-slate-50 px-1 py-0.5">↓</kbd> to move
            <kbd className="rounded border border-line bg-slate-50 px-1 py-0.5">↵</kbd> to open
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded border border-line bg-slate-50 px-1 py-0.5">esc</kbd> to close
          </span>
        </div>
      </div>
    </Modal>
  );
}
