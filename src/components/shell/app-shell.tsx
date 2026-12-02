"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  ChartLine,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  Command,
  Handshake,
  Home,
  Library,
  Link2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Avatar, EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Drawer, Modal, ConfirmDialog } from "@/components/ui/dialog";
import { CommandPalette } from "@/components/shell/command-palette";
import { toast } from "@/components/ui/toast";
import { useStore } from "@/lib/store";
import { nextActions } from "@/lib/rules";
import { licenseStatusFor } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { deadlineLabel } from "@/lib/format";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  hint?: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const mobileItems = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/vault", label: "Vault", icon: Library },
  { href: "/deals", label: "Deals", icon: Handshake },
  { href: "/studio", label: "Studio", icon: Scissors },
];

function useClickOutside<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent | TouchEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  return ref;
}

function isActive(pathname: string, href: string) {
  if (href === "/home") return pathname === "/home" || pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { scope } = useStore();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const actions = useMemo(() => nextActions(scope), [scope]);
  const openClaims = scope.claims.filter((claim) => claim.status === "open" || claim.status === "disputed").length;
  const riskyDeals = scope.deals.filter((deal) => {
    if (deal.stage === "paid" || deal.stage === "lead") return false;
    const days = Math.round((new Date(deal.dueDate).getTime() - Date.now()) / 86400000);
    return days <= 7;
  }).length;
  const reviewJobs = scope.jobs.filter((job) => job.status === "review").length;
  const rightsIssues = scope.licenses.filter((license) => licenseStatusFor(license) !== "active").length;

  const groups: NavGroup[] = [
    {
      label: "Command Center",
      items: [
        { href: "/home", label: "Home", icon: Home },
        { href: "/analytics", label: "Analytics", icon: ChartLine },
        { href: "/revenue", label: "Revenue", icon: Wallet },
        { href: "/calendar", label: "Calendar", icon: CalendarDays },
      ],
    },
    {
      label: "Library & rights",
      items: [
        { href: "/vault", label: "Vault", icon: Library, badge: rightsIssues, hint: "assets need rights attention" },
        { href: "/claims", label: "Claims", icon: ShieldAlert, badge: openClaims, hint: "open claims" },
      ],
    },
    {
      label: "Business",
      items: [{ href: "/deals", label: "Deals", icon: Handshake, badge: riskyDeals, hint: "deals due this week" }],
    },
    {
      label: "Create",
      items: [
        { href: "/studio", label: "Repurpose Studio", icon: Scissors, badge: reviewJobs, hint: "jobs ready for review" },
        { href: "/links", label: "Links", icon: Link2 },
        { href: "/agent", label: "Agent", icon: Sparkles },
      ],
    },
  ];

  const current = groups.flatMap((group) => group.items).find((item) => isActive(pathname, item.href));

  return (
    <div className="min-h-screen bg-canvas">
      <Sidebar groups={groups} pathname={pathname} onHelp={() => setHelpOpen(true)} />
      <div className="lg:pl-[248px]">
        <TopBar
          onSearch={() => setPaletteOpen(true)}
          onHelp={() => setHelpOpen(true)}
          actions={actions}
          title={current?.label ?? (pathname.startsWith("/settings") ? "Settings" : "Home")}
        />
        <main className="min-h-[calc(100vh-3.5rem)] pb-20 lg:pb-0">{children}</main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label="Primary"
      >
        {mobileItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                active ? "text-accent" : "text-slate-500",
              )}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.8} aria-hidden />
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium text-slate-500"
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden />
          More
        </button>
      </nav>

      <Drawer open={moreOpen} onClose={() => setMoreOpen(false)} title="More" description={scope.workspace.name} width="max-w-sm">
        <div className="space-y-1">
          {[
            { href: "/analytics", label: "Analytics", icon: ChartLine },
            { href: "/revenue", label: "Revenue", icon: Wallet },
            { href: "/calendar", label: "Calendar", icon: CalendarDays },
            { href: "/claims", label: "Claims", icon: ShieldAlert },
            { href: "/links", label: "Links", icon: Link2 },
            { href: "/agent", label: "Agent", icon: Sparkles },
            { href: "/settings", label: "Settings", icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Icon className="h-4 w-4 text-slate-400" aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </div>
        <div className="mt-4 space-y-2 border-t border-line pt-4">
          <Button variant="secondary" className="w-full justify-start" onClick={() => { setMoreOpen(false); setHelpOpen(true); }}>
            <CircleHelp className="h-4 w-4" /> Help & shortcuts
          </Button>
          <Link href="/onboarding" onClick={() => setMoreOpen(false)} className="block">
            <Button variant="secondary" className="w-full justify-start">
              <Plus className="h-4 w-4" /> Create a workspace
            </Button>
          </Link>
        </div>
      </Drawer>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} onOpenPalette={() => { setHelpOpen(false); setPaletteOpen(true); }} />
    </div>
  );
}

function Sidebar({
  groups,
  pathname,
  onHelp,
}: {
  groups: NavGroup[];
  pathname: string;
  onHelp: () => void;
}) {
  const { scope, state } = useStore();
  const user = state.users.find((item) => item.id === scope.workspace.ownerId);

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-surface lg:flex">
      <div className="flex h-14 items-center gap-2 px-4">
        <Link href="/home" className="flex items-center gap-2.5" aria-label="Creator Hub home">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-[12px] font-bold tracking-wide text-white shadow-[0_1px_2px_rgba(79,70,229,.35)]">
            CH
          </span>
          <span className="text-sm font-semibold tracking-[-0.01em] text-ink">Creator Hub</span>
        </Link>
        <Badge tone="accent" className="ml-auto py-0 text-[9px] uppercase tracking-wide">Demo</Badge>
      </div>
      <div className="px-3 pb-3">
        <WorkspaceSwitcher />
      </div>
      <nav className="thin-scrollbar flex-1 overflow-y-auto px-3 pb-4" aria-label="Main navigation">
        {groups.map((group) => (
          <div key={group.label} className="mb-4">
            <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">{group.label}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "group flex items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] font-medium transition-colors",
                      active ? "bg-accent-soft text-accent" : "text-slate-600 hover:bg-slate-50 hover:text-ink",
                    )}
                  >
                    <Icon className={cn("h-4 w-4", active ? "text-accent" : "text-slate-400 group-hover:text-slate-600")} strokeWidth={1.9} aria-hidden />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge ? (
                      <span
                        title={item.hint}
                        className={cn(
                          "min-w-[18px] rounded-full px-1.5 py-0.5 text-center text-[10px] font-semibold leading-3",
                          active ? "bg-white/80 text-accent" : "bg-slate-100 text-slate-500",
                        )}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
        <div className="mt-1 border-t border-line/80 pt-3">
          <Link
            href="/settings"
            className={cn(
              "group flex items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] font-medium transition-colors",
              isActive(pathname, "/settings") ? "bg-accent-soft text-accent" : "text-slate-600 hover:bg-slate-50 hover:text-ink",
            )}
          >
            <Settings className="h-4 w-4 text-slate-400" aria-hidden />
            Settings
          </Link>
          <button
            type="button"
            onClick={onHelp}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-ink"
          >
            <CircleHelp className="h-4 w-4 text-slate-400" aria-hidden />
            Help
          </button>
        </div>
      </nav>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-1 py-1">
          <Avatar name={user?.name ?? "Creator"} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ink">{user?.name ?? "Creator"}</p>
            <p className="truncate text-[10px] text-muted">{user?.email ?? "demo@creatorhub.app"}</p>
          </div>
          <Link href="/settings" aria-label="Settings" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <Settings className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </aside>
  );
}

function WorkspaceSwitcher({ compact = false }: { compact?: boolean }) {
  const { state, scope, setActiveWorkspace } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(open, () => setOpen(false));

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          "flex w-full items-center gap-2 rounded-lg border border-line bg-white px-2.5 text-left transition hover:border-slate-300 hover:bg-slate-50",
          compact ? "h-9" : "py-2",
        )}
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-900 text-[10px] font-bold text-white">
          {scope.workspace.brandKit.logoText.slice(0, 2).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-ink">{scope.workspace.name}</span>
          {!compact ? <span className="block truncate text-[10px] text-muted">{scope.workspace.presetLabel}</span> : null}
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 min-w-[264px] animate-slideUp overflow-hidden rounded-xl border border-line bg-white shadow-pop"
        >
          <p className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">Workspaces</p>
          {state.workspaces.map((workspace) => {
            const active = workspace.id === scope.workspace.id;
            return (
              <button
                key={workspace.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setActiveWorkspace(workspace.id);
                  setOpen(false);
                  toast({ title: `Switched to ${workspace.name}`, description: workspace.presetLabel });
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition hover:bg-slate-50"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ background: workspace.brandKit.accentColor }}>
                  {workspace.brandKit.logoText.slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-ink">{workspace.name}</span>
                  <span className="block truncate text-[10px] text-muted">{workspace.presetLabel}</span>
                </span>
                {active ? <Check className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden /> : null}
              </button>
            );
          })}
          <div className="mt-1 border-t border-line p-1.5">
            <Link
              href="/onboarding"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" /> New workspace
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TopBar({
  onSearch,
  onHelp,
  actions,
  title,
}: {
  onSearch: () => void;
  onHelp: () => void;
  actions: ReturnType<typeof nextActions>;
  title: string;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/85 backdrop-blur">
      <div className="flex h-14 items-center gap-2 px-3 sm:px-5 lg:px-8">
        <div className="flex items-center gap-2 lg:hidden">
          <Link href="/home" className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-[11px] font-bold text-white" aria-label="Creator Hub home">
            CH
          </Link>
          <div className="w-[178px] sm:w-[230px]">
            <WorkspaceSwitcher compact />
          </div>
        </div>
        <div className="hidden items-center gap-2 text-xs text-muted lg:flex">
          <span className="font-medium text-slate-400">{scopeNamePlaceholder(title)}</span>
          <span className="text-slate-300">/</span>
          <span className="font-semibold text-ink">{title}</span>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSearch}
            className="hidden h-8 w-[220px] items-center gap-2 rounded-lg border border-line bg-white px-2.5 text-left text-xs text-slate-400 transition hover:border-slate-300 md:flex xl:w-[260px]"
          >
            <Search className="h-3.5 w-3.5" aria-hidden />
            <span className="flex-1">Search or jump to…</span>
            <kbd className="inline-flex items-center gap-0.5 rounded border border-line bg-slate-50 px-1 py-0.5 text-[10px] font-medium text-slate-500">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>
          <button
            type="button"
            onClick={onSearch}
            aria-label="Search"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-ink md:hidden"
          >
            <Search className="h-4 w-4" />
          </button>
          <NotificationMenu actions={actions} />
          <button
            type="button"
            onClick={onHelp}
            aria-label="Help"
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-ink sm:flex"
          >
            <CircleHelp className="h-4 w-4" />
          </button>
          <ProfileMenu />
        </div>
      </div>
    </header>
  );
}

function scopeNamePlaceholder(title: string) {
  const map: Record<string, string> = {
    Home: "Command Center",
    Analytics: "Command Center",
    Revenue: "Command Center",
    Calendar: "Command Center",
    Vault: "Library & rights",
    Claims: "Library & rights",
    Deals: "Business",
    "Repurpose Studio": "Create",
    Links: "Create",
    Agent: "Create",
    Settings: "Workspace",
  };
  return map[title] ?? "Creator Hub";
}

function NotificationMenu({ actions }: { actions: ReturnType<typeof nextActions> }) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(open, () => setOpen(false));
  const critical = actions.filter((action) => action.severity === "critical").length;
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications${actions.length ? `, ${actions.length} open items` : ""}`}
        aria-expanded={open}
        className="relative flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-ink"
      >
        <Bell className="h-4 w-4" />
        {actions.length ? (
          <span
            className={cn(
              "absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-0.5 text-[8px] font-bold text-white",
              critical > 0 ? "bg-danger" : "bg-accent",
            )}
          >
            {actions.length > 9 ? "9+" : actions.length}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-[min(92vw,360px)] animate-slideUp overflow-hidden rounded-xl border border-line bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <p className="text-xs font-semibold text-ink">Needs attention</p>
            <Badge tone={critical ? "danger" : "neutral"}>{actions.length} open</Badge>
          </div>
          <div className="max-h-[320px] overflow-y-auto thin-scrollbar">
            {actions.slice(0, 6).map((action) => (
              <Link
                key={action.id}
                href={action.href}
                onClick={() => setOpen(false)}
                className="flex gap-2.5 border-b border-line/60 px-3 py-2.5 transition hover:bg-slate-50"
              >
                <span
                  className={cn(
                    "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                    action.severity === "critical" ? "bg-danger" : action.severity === "warning" ? "bg-warning" : "bg-info",
                  )}
                />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-medium text-ink">{action.title}</span>
                  <span className="mt-0.5 block truncate text-[10px] text-muted">{action.detail}</span>
                  <span className="mt-0.5 block text-[10px] font-medium text-slate-500">{deadlineLabel(action.dueAt)}</span>
                </span>
              </Link>
            ))}
            {actions.length === 0 ? (
              <div className="px-3 py-8">
                <EmptyState icon={Check} title="You're all clear" description="No claims, invoices, licenses or deliverables need attention today." className="py-0" />
              </div>
            ) : null}
          </div>
          <Link href="/home#next-actions" onClick={() => setOpen(false)} className="block px-3 py-2.5 text-center text-xs font-semibold text-accent hover:bg-slate-50">
            Review all actions
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function ProfileMenu() {
  const router = useRouter();
  const { state, scope, setActiveWorkspace, resetDemo } = useStore();
  const [open, setOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(open, () => setOpen(false));
  const user = state.users.find((item) => item.id === scope.workspace.ownerId);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Account menu"
        aria-expanded={open}
        className="flex items-center gap-1 rounded-lg p-0.5 transition hover:bg-slate-100"
      >
        <Avatar name={user?.name ?? "Creator"} size="sm" />
        <ChevronDown className="hidden h-3 w-3 text-slate-400 sm:block" aria-hidden />
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-[250px] animate-slideUp overflow-hidden rounded-xl border border-line bg-white shadow-pop">
          <div className="flex items-center gap-2.5 border-b border-line px-3 py-3">
            <Avatar name={user?.name ?? "Creator"} size="md" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink">{user?.name ?? "Creator"}</p>
              <p className="truncate text-[10px] text-muted">{user?.email ?? "demo@creatorhub.app"}</p>
            </div>
          </div>
          <div className="p-1.5">
            {state.workspaces.map((workspace) => (
              <button
                key={workspace.id}
                type="button"
                onClick={() => {
                  setActiveWorkspace(workspace.id);
                  setOpen(false);
                  toast({ title: `Switched to ${workspace.name}` });
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-slate-600 hover:bg-slate-50"
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: workspace.brandKit.accentColor }} />
                <span className="flex-1 truncate">{workspace.name}</span>
                {workspace.id === scope.workspace.id ? <Check className="h-3 w-3 text-accent" /> : null}
              </button>
            ))}
          </div>
          <div className="border-t border-line p-1.5">
            <Link href="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50">
              <Settings className="h-3.5 w-3.5 text-slate-400" /> Workspace settings
            </Link>
            <Link href="/onboarding" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50">
              <Sparkles className="h-3.5 w-3.5 text-slate-400" /> Create a workspace
            </Link>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setResetOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5 text-slate-400" /> Reset demo data
            </button>
          </div>
        </div>
      ) : null}
      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => {
          resetDemo();
          setResetOpen(false);
          toast({ title: "Demo data reset", description: "All three sample studios were rebuilt from seed." });
          router.push("/home");
        }}
        title="Reset demo data?"
        description="This restores Maya, Diego and Aria to their original seed state. Any changes you made in this browser will be discarded."
        confirmLabel="Reset demo"
        tone="danger"
      />
    </div>
  );
}

function HelpDialog({ open, onClose, onOpenPalette }: { open: boolean; onClose: () => void; onOpenPalette: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Help & demo guide"
      description="Everything here runs locally in your browser with mock data."
      size="md"
    >
      <div className="space-y-4 text-sm text-slate-600">
        <div className="rounded-lg border border-line bg-slate-50/60 p-3">
          <p className="text-xs font-semibold text-ink">This is a working prototype</p>
          <p className="mt-1 text-xs leading-5 text-muted">
            Channel connections, invoices, contracts, claims and repurposing are simulated. No platform APIs, payments,
            email or rendering services are called. Changes persist in this browser only.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold text-ink">Keyboard shortcuts</p>
          <div className="mt-2 divide-y divide-line rounded-lg border border-line">
            {[
              { keys: ["⌘", "K"], label: "Open the command palette" },
              { keys: ["Esc"], label: "Close a dialog, drawer or menu" },
              { keys: ["↑", "↓", "↵"], label: "Move and open in the palette" },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between px-3 py-2">
                <span className="text-xs text-slate-600">{row.label}</span>
                <span className="flex gap-1">
                  {row.keys.map((key) => (
                    <kbd key={key} className="rounded border border-line bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                      {key}
                    </kbd>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold text-ink">Try the main flows</p>
          <ul className="mt-2 space-y-1.5 text-xs leading-5 text-muted">
            <li>• Drag a card between columns in Deals, or move a scheduled post on the calendar.</li>
            <li>• Generate a claim packet, print it, and mark the dispute resolved.</li>
            <li>• Run a repurpose job, approve clips, then save them to Vault and schedule them.</li>
            <li>• Create and send an invoice, then mark it paid and watch revenue update.</li>
          </ul>
        </div>
        <Button variant="secondary" onClick={onOpenPalette} className="w-full">
          <Command className="h-4 w-4" /> Open command palette
        </Button>
      </div>
    </Modal>
  );
}
