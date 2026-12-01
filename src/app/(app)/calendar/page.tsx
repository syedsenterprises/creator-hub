"use client";

import { useEffect, useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format as fmt,
  isSameDay,
  isSameMonth,
  parseISO,
  set as setDateParts,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lightbulb,
  Plus,
  Sparkles,
} from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/dialog";
import { SegmentedControl } from "@/components/ui/tabs";
import { PlatformMark, ChannelDot } from "@/components/platform";
import { toast } from "@/components/ui/toast";
import { useStore } from "@/lib/store";
import { useQuery } from "@/lib/use-query";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CalendarItem } from "@/lib/types";

const FORMATS = ["Video", "Short", "Newsletter", "Podcast", "Livestream", "Audiogram", "Post", "Recording"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function CalendarPage() {
  const { scope, createCalendarItem, updateCalendarItem, moveCalendarItem, addIdea } = useStore();
  const query = useQuery();
  const today = new Date();
  const [view, setView] = useState<"month" | "week">("month");
  const [anchor, setAnchor] = useState(today);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({
    id: null as string | null,
    title: "",
    format: "Video",
    date: fmt(today, "yyyy-MM-dd"),
    time: "09:00",
    channelId: "",
    status: "scheduled" as CalendarItem["status"],
  });
  const [ideaOpen, setIdeaOpen] = useState(false);
  const [idea, setIdea] = useState({ title: "", notes: "", format: "Video" });

  useEffect(() => {
    if (query.new === "1") {
      openCreate(new Date());
      window.history.replaceState({}, "", "/calendar");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.new]);

  const days = useMemo(() => {
    if (view === "month") {
      const start = startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 });
      const end = endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 });
      return eachDayOfInterval({ start, end });
    }
    const start = startOfWeek(anchor, { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end: addDays(start, 6) });
  }, [anchor, view]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    days.forEach((day) => {
      const key = fmt(day, "yyyy-MM-dd");
      map.set(
        key,
        scope.calendar
          .filter((item) => isSameDay(parseISO(item.scheduledAt), day))
          .sort((a, b) => (a.scheduledAt < b.scheduledAt ? -1 : 1)),
      );
    });
    return map;
  }, [days, scope.calendar]);

  const upcoming = scope.calendar
    .filter((item) => {
      const at = parseISO(item.scheduledAt);
      return at >= startOfDay(today) && at <= endOfDayLocal(addDays(today, 7));
    })
    .sort((a, b) => (a.scheduledAt < b.scheduledAt ? -1 : 1))
    .slice(0, 6);

  const ideas = scope.ideas.filter((item) => item.status === "inbox" || item.status === "planned").slice(0, 4);

  function openCreate(day: Date, seed?: { title: string; format: string }) {
    setForm({
      id: null,
      title: seed?.title ?? "",
      format: seed?.format ?? "Video",
      date: fmt(day, "yyyy-MM-dd"),
      time: "09:00",
      channelId: scope.channels[0]?.id ?? "",
      status: "scheduled",
    });
    setFormOpen(true);
  }

  function openEdit(item: CalendarItem) {
    const at = parseISO(item.scheduledAt);
    setForm({
      id: item.id,
      title: item.title,
      format: item.format,
      date: fmt(at, "yyyy-MM-dd"),
      time: fmt(at, "HH:mm"),
      channelId: item.channelId ?? "",
      status: item.status,
    });
    setFormOpen(true);
  }

  function submit() {
    if (!form.title.trim()) {
      toast({ title: "Add a title", description: "Give the scheduled post a clear name.", variant: "warning" });
      return;
    }
    const scheduledAt = new Date(`${form.date}T${form.time}:00`).toISOString();
    if (form.id) {
      updateCalendarItem(form.id, {
        title: form.title.trim(),
        format: form.format,
        scheduledAt,
        channelId: form.channelId || undefined,
        status: form.status,
      });
      toast({ title: "Post updated", description: `${form.title.trim()} · ${formatDate(scheduledAt, "MMM d, h:mm a")}` });
    } else {
      createCalendarItem({
        title: form.title.trim(),
        format: form.format,
        scheduledAt,
        channelId: form.channelId || undefined,
        status: form.status,
      });
      toast({ title: "Post scheduled", description: `${form.title.trim()} · ${formatDate(scheduledAt, "MMM d, h:mm a")}` });
    }
    setFormOpen(false);
  }

  function handleDrop(day: Date) {
    const id = window.__calendarDragId;
    setDragOver(null);
    if (!id) return;
    const item = scope.calendar.find((entry) => entry.id === id);
    if (!item) return;
    const original = parseISO(item.scheduledAt);
    const next = setDateParts(day, {
      hours: original.getHours(),
      minutes: original.getMinutes(),
      seconds: 0,
      milliseconds: 0,
    });
    moveCalendarItem(id, next.toISOString());
    toast({
      title: "Post rescheduled",
      description: `${item.title} moved to ${formatDate(next.toISOString(), "EEE, MMM d")}.`,
    });
  }

  const title =
    view === "month"
      ? fmt(anchor, "MMMM yyyy")
      : `${fmt(startOfWeek(anchor, { weekStartsOn: 1 }), "MMM d")} – ${fmt(addDays(startOfWeek(anchor, { weekStartsOn: 1 }), 6), "MMM d, yyyy")}`;

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow="Command center"
        title="Calendar"
        subtitle="A single publishing calendar across every channel. Drag a post to a new day, or open it to change the time, channel or status."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setAnchor(new Date());
              }}
            >
              <Clock className="h-4 w-4" /> Today
            </Button>
            <Button onClick={() => openCreate(new Date())}>
              <Plus className="h-4 w-4" /> New post
            </Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <Card className="min-w-0">
          <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                aria-label={view === "month" ? "Previous month" : "Previous week"}
                onClick={() => setAnchor(view === "month" ? subMonths(anchor, 1) : subWeeks(anchor, 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={view === "month" ? "Next month" : "Next week"}
                onClick={() => setAnchor(view === "month" ? addMonths(anchor, 1) : addWeeks(anchor, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <h2 className="ml-1 text-sm font-semibold text-ink">{title}</h2>
            </div>
            <SegmentedControl
              options={[
                { id: "month", label: "Month" },
                { id: "week", label: "Week" },
              ]}
              value={view}
              onChange={(value) => setView(value as "month" | "week")}
              ariaLabel="Calendar view"
            />
          </div>

          {view === "month" ? (
            <div className="overflow-x-auto">
              <div className="min-w-[680px]">
                <div className="grid grid-cols-7 border-b border-line bg-slate-50/60">
                  {WEEKDAYS.map((day) => (
                    <div key={day} className="px-2 py-1.5 text-center text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {days.map((day) => {
                    const key = fmt(day, "yyyy-MM-dd");
                    const items = itemsByDay.get(key) ?? [];
                    const inMonth = isSameMonth(day, anchor);
                    const isToday = isSameDay(day, today);
                    return (
                      <div
                        key={key}
                        onDragOver={(event) => {
                          event.preventDefault();
                          setDragOver(key);
                        }}
                        onDragLeave={() => setDragOver((value) => (value === key ? null : value))}
                        onDrop={(event) => {
                          event.preventDefault();
                          handleDrop(day);
                        }}
                        className={cn(
                          "group relative min-h-[104px] border-b border-r border-line/70 p-1.5 transition-colors last:border-r-0",
                          !inMonth && "bg-slate-50/60",
                          dragOver === key && "bg-accent-soft ring-2 ring-inset ring-accent/40",
                        )}
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <span
                            className={cn(
                              "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold",
                              isToday ? "bg-accent text-white" : inMonth ? "text-slate-600" : "text-slate-400",
                            )}
                          >
                            {fmt(day, "d")}
                          </span>
                          <button
                            type="button"
                            aria-label={`Add post on ${fmt(day, "MMM d")}`}
                            onClick={() => openCreate(day)}
                            className="rounded p-0.5 text-slate-300 opacity-0 transition hover:bg-slate-100 hover:text-accent group-hover:opacity-100 focus:opacity-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <div className="space-y-1">
                          {items.slice(0, 3).map((item) => (
                            <CalendarChip key={item.id} item={item} channels={scope.channels} onOpen={() => openEdit(item)} />
                          ))}
                          {items.length > 3 ? (
                            <p className="pl-1 text-[9px] font-medium text-muted">+{items.length - 3} more</p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="grid min-w-[760px] grid-cols-7">
                {days.map((day) => {
                  const key = fmt(day, "yyyy-MM-dd");
                  const items = itemsByDay.get(key) ?? [];
                  const isToday = isSameDay(day, today);
                  return (
                    <div
                      key={key}
                      onDragOver={(event) => {
                        event.preventDefault();
                        setDragOver(key);
                      }}
                      onDragLeave={() => setDragOver((value) => (value === key ? null : value))}
                      onDrop={(event) => {
                        event.preventDefault();
                        handleDrop(day);
                      }}
                      className={cn(
                        "min-h-[360px] border-r border-line/70 p-2 last:border-r-0",
                        dragOver === key && "bg-accent-soft ring-2 ring-inset ring-accent/40",
                      )}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <div>
                          <p className="text-[9px] font-semibold uppercase tracking-[0.06em] text-muted">{fmt(day, "EEE")}</p>
                          <p className={cn("text-sm font-semibold", isToday ? "text-accent" : "text-ink")}>{fmt(day, "d")}</p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Add post on ${fmt(day, "MMM d")}`}
                          onClick={() => openCreate(day)}
                          className="rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-accent"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {items.map((item) => (
                          <CalendarChip key={item.id} item={item} channels={scope.channels} onOpen={() => openEdit(item)} full />
                        ))}
                        {items.length === 0 ? <p className="rounded border border-dashed border-line px-2 py-3 text-center text-[10px] text-slate-400">Drop here</p> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2 text-[10px] text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-accent" /> Scheduled</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-slate-400" /> Draft</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-success" /> Published</span>
            <span className="ml-auto inline-flex items-center gap-1">
              <CalendarDays className="h-3 w-3" /> Drag any post to reschedule it.
            </span>
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle subtitle="The next seven days across all channels." action={<Badge tone="accent">{upcoming.length}</Badge>}>
                Next 7 days
              </CardTitle>
            </CardHeader>
            <div className="divide-y divide-line/70">
              {upcoming.map((item) => {
                const channel = scope.channels.find((entry) => entry.id === item.channelId);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openEdit(item)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50"
                  >
                    <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg border border-line bg-white">
                      <span className="text-[9px] font-semibold uppercase leading-none text-muted">{formatDate(item.scheduledAt, "MMM")}</span>
                      <span className="text-xs font-semibold leading-tight">{formatDate(item.scheduledAt, "d")}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-ink">{item.title}</p>
                      <p className="mt-0.5 truncate text-[10px] text-muted">
                        {formatDate(item.scheduledAt, "EEE h:mm a")} · {item.format}
                        {channel ? ` · ${channel.displayName}` : ""}
                      </p>
                    </div>
                    {channel ? <ChannelDot color={channel.color} /> : null}
                  </button>
                );
              })}
              {upcoming.length === 0 ? (
                <div className="px-4 py-8">
                  <EmptyState
                    icon={CalendarDays}
                    title="A clear week"
                    description="Nothing scheduled in the next seven days."
                    primary={<Button size="sm" onClick={() => openCreate(new Date())}>Schedule a post</Button>}
                    className="py-0"
                  />
                </div>
              ) : null}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle subtitle="Loose ideas waiting for a slot." action={<Button variant="ghost" size="sm" onClick={() => setIdeaOpen(true)}><Plus className="h-3.5 w-3.5" /> Add</Button>}>
                Idea inbox
              </CardTitle>
            </CardHeader>
            <div className="divide-y divide-line/70">
              {ideas.map((item) => (
                <div key={item.id} className="flex items-start gap-2.5 px-4 py-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
                    <Lightbulb className="h-3 w-3" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium leading-5 text-ink">{item.title}</p>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {item.format} · {item.source} · {item.status === "planned" ? "Planned" : "In inbox"}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0 text-[11px]"
                    onClick={() => openCreate(addDays(today, 3), { title: item.title, format: item.format })}
                  >
                    Schedule
                  </Button>
                </div>
              ))}
              {ideas.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-muted">No ideas in the inbox. Add one to capture it before it disappears.</p>
              ) : null}
            </div>
          </Card>

          <Card className="border-accent/20 bg-accent-soft/40">
            <CardBody className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-accent">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-ink">Repurposed clips land here</p>
                <p className="mt-0.5 text-[11px] leading-5 text-muted">
                  When you schedule approved clips from Studio, they are added as posts on the mapped platform channels.
                </p>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={form.id ? "Edit scheduled post" : "Schedule a post"}
        description="Calendar entries are local mock data and can be moved any time."
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={submit}>{form.id ? "Save changes" : "Add to calendar"}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Title" htmlFor="cal-title">
            <Input
              id="cal-title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="e.g. Issue #86 — The cash question"
              autoFocus
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Format" htmlFor="cal-format">
              <Select id="cal-format" value={form.format} onChange={(event) => setForm({ ...form, format: event.target.value })}>
                {FORMATS.map((item) => <option key={item} value={item}>{item}</option>)}
              </Select>
            </Field>
            <Field label="Channel" htmlFor="cal-channel">
              <Select id="cal-channel" value={form.channelId} onChange={(event) => setForm({ ...form, channelId: event.target.value })}>
                <option value="">No channel</option>
                {scope.channels.map((channel) => (
                  <option key={channel.id} value={channel.id}>{channel.displayName}</option>
                ))}
              </Select>
            </Field>
            <Field label="Date" htmlFor="cal-date">
              <Input id="cal-date" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
            </Field>
            <Field label="Time" htmlFor="cal-time">
              <Input id="cal-time" type="time" value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })} />
            </Field>
          </div>
          <Field label="Status" htmlFor="cal-status">
            <Select id="cal-status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as CalendarItem["status"] })}>
              <option value="draft">Draft</option>
              <option value="scheduled">Scheduled</option>
              <option value="published">Published</option>
            </Select>
          </Field>
          {form.channelId ? (
            <div className="flex items-center gap-2 rounded-lg border border-line bg-slate-50 px-3 py-2 text-xs text-muted">
              {scope.channels.find((channel) => channel.id === form.channelId) ? (
                <PlatformMark platform={scope.channels.find((channel) => channel.id === form.channelId)!.platform} size="xs" />
              ) : null}
              Publishing to {scope.channels.find((channel) => channel.id === form.channelId)?.displayName}
            </div>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={ideaOpen}
        onClose={() => setIdeaOpen(false)}
        title="Capture an idea"
        description="Ideas stay in the inbox until you schedule them."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIdeaOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                if (!idea.title.trim()) {
                  toast({ title: "Add a title", variant: "warning" });
                  return;
                }
                addIdea(idea.title.trim(), idea.notes.trim(), idea.format);
                toast({ title: "Idea captured", description: idea.title.trim() });
                setIdea({ title: "", notes: "", format: "Video" });
                setIdeaOpen(false);
              }}
            >
              Save idea
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Idea" htmlFor="idea-title">
            <Input id="idea-title" value={idea.title} onChange={(event) => setIdea({ ...idea, title: event.target.value })} placeholder="What's the hook?" autoFocus />
          </Field>
          <Field label="Notes" htmlFor="idea-notes" hint="Optional. Add a source, a guest or an angle.">
            <Textarea id="idea-notes" rows={3} value={idea.notes} onChange={(event) => setIdea({ ...idea, notes: event.target.value })} />
          </Field>
          <Field label="Format" htmlFor="idea-format">
            <Select id="idea-format" value={idea.format} onChange={(event) => setIdea({ ...idea, format: event.target.value })}>
              {FORMATS.map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function CalendarChip({
  item,
  channels,
  onOpen,
  full = false,
}: {
  item: CalendarItem;
  channels: { id: string; color: string; displayName: string }[];
  onOpen: () => void;
  full?: boolean;
}) {
  const channel = channels.find((entry) => entry.id === item.channelId);
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => {
        window.__calendarDragId = item.id;
        event.dataTransfer.setData("text/calendar-id", item.id);
        event.dataTransfer.effectAllowed = "move";
      }}
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      className={cn(
        "block w-full cursor-grab truncate rounded border-l-2 bg-slate-50 px-1.5 py-1 text-left text-[10px] font-medium leading-4 text-slate-700 transition hover:bg-slate-100 active:cursor-grabbing",
        item.status === "draft" && "border-dashed text-slate-500",
        item.status === "published" && "opacity-70",
        full && "px-2 py-1.5 text-[11px]",
      )}
      style={{ borderLeftColor: channel?.color ?? "#CBD5E1" }}
      title={`${item.title} · ${formatDate(item.scheduledAt, "MMM d, h:mm a")}`}
    >
      <span className="flex items-center gap-1">
        {full ? <span className="shrink-0 text-[9px] text-muted">{formatDate(item.scheduledAt, "h:mm a")}</span> : null}
        <span className="truncate">{item.title}</span>
      </span>
    </button>
  );
}

declare global {
  interface Window {
    __calendarDragId?: string;
  }
}

function endOfDayLocal(date: Date) {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
}
