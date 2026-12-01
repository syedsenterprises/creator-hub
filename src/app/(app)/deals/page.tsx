"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  GripVertical,
  Handshake,
  Plus,
  Search,
} from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Field, Textarea } from "@/components/ui/input";
import { Modal, ConfirmDialog } from "@/components/ui/dialog";
import { SegmentedControl } from "@/components/ui/tabs";
import { DealStageBadge, InvoiceStatusBadge } from "@/components/ui/status";
import { useStore } from "@/lib/store";
import { useQuery } from "@/lib/use-query";
import { DEAL_STAGES, effectiveInvoiceStatus, STAGE_INDEX } from "@/lib/domain";
import { formatDate, deadlineLabel, money, moneyCompact, daysUntil } from "@/lib/format";
import { invoicesForDeal, pipelineValue } from "@/lib/metrics";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { Deal, DealStage } from "@/lib/types";

export default function DealsPage() {
  const { scope, updateDealStage, createDeal } = useStore();
  const router = useRouter();
  const query = useQuery();
  const [view, setView] = useState<"kanban" | "table">("kanban");
  const [createOpen, setCreateOpen] = useState(false);
  const [dragOver, setDragOver] = useState<DealStage | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [pendingPaid, setPendingPaid] = useState<Deal | null>(null);
  const [q, setQ] = useState("");
  const [stageFilter, setStageFilter] = useState<DealStage | "all">("all");
  const [mobileStage, setMobileStage] = useState<DealStage>("lead");
  const [form, setForm] = useState({
    brandName: "",
    contactName: "",
    contactEmail: "",
    value: "",
    stage: "lead" as DealStage,
    dueDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
    exclusivity: "",
    usageRightsSummary: "",
    notes: "",
  });
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (query.new === "1") {
      setCreateOpen(true);
      window.history.replaceState({}, "", "/deals");
    }
  }, [query.new]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return scope.deals.filter((deal) => {
      if (stageFilter !== "all" && deal.stage !== stageFilter) return false;
      if (!needle) return true;
      return `${deal.brandName} ${deal.contactName} ${deal.contactEmail}`.toLowerCase().includes(needle);
    });
  }, [scope.deals, q, stageFilter]);

  const grouped = (stage: DealStage) =>
    filtered
      .filter((deal) => deal.stage === stage)
      .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1));

  const weighted = scope.deals
    .filter((deal) => deal.stage !== "paid")
    .reduce((sum, deal) => sum + (deal.valueMinor * deal.probability) / 100, 0);
  const won = scope.deals.filter((deal) => deal.stage === "paid").reduce((sum, deal) => sum + deal.valueMinor, 0);
  const atRisk = scope.deals.filter((deal) => {
    if (deal.stage === "paid" || deal.stage === "lead") return false;
    return daysUntil(deal.dueDate) <= 7;
  });
  const pipeline = pipelineValue(scope);

  const invoiceFor = (deal: Deal) => invoicesForDeal(scope, deal.id)[0];

  const moveDeal = (deal: Deal, stage: DealStage) => {
    if (deal.stage === stage) return;
    if (stage === "paid" && invoicesForDeal(scope, deal.id).length === 0) {
      setPendingPaid(deal);
      return;
    }
    updateDealStage(deal.id, stage);
    toast({
      title: `Moved to ${DEAL_STAGES.find((item) => item.id === stage)?.label}`,
      description: `${deal.brandName} · ${money(deal.valueMinor)}`,
    });
  };

  const submit = () => {
    if (!form.brandName.trim() || !form.contactName.trim()) {
      setFormError("Brand and contact name are required.");
      return;
    }
    const value = Number(form.value);
    if (!Number.isFinite(value) || value <= 0) {
      setFormError("Enter a deal value greater than zero.");
      return;
    }
    const stage = DEAL_STAGES.find((item) => item.id === form.stage);
    const id = createDeal({
      brandName: form.brandName.trim(),
      contactName: form.contactName.trim(),
      contactEmail: form.contactEmail.trim() || `${form.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "")}@example.com`,
      valueMinor: Math.round(value * 100),
      stage: form.stage,
      dueDate: new Date(`${form.dueDate}T17:00:00`).toISOString(),
      startDate: new Date().toISOString(),
      exclusivity: form.exclusivity.trim() || "Category exclusivity — 14 days",
      usageRightsSummary: form.usageRightsSummary.trim() || "One sponsored integration, worldwide, 6 months.",
      notes: form.notes.trim(),
    });
    toast({ title: "Deal created", description: `${form.brandName.trim()} added at ${stage?.label ?? form.stage}.` });
    setCreateOpen(false);
    setFormError("");
    setForm({
      brandName: "",
      contactName: "",
      contactEmail: "",
      value: "",
      stage: "lead",
      dueDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
      exclusivity: "",
      usageRightsSummary: "",
      notes: "",
    });
    router.push(`/deals/${id}`);
  };

  return (
    <div className="page-wrap">
      <PageHeader
        eyebrow="Business"
        title="Deals"
        subtitle="Brand partnerships from first pitch to paid. Drag a card between stages, or open it to manage deliverables, contracts and invoices."
        actions={
          <>
            <Button variant="secondary" onClick={() => setView(view === "kanban" ? "table" : "kanban")}>
              {view === "kanban" ? "Table view" : "Kanban view"}
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> New deal
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted">Open pipeline</p>
          <p className="mt-1 text-[22px] font-semibold tracking-[-0.02em] num">{money(pipeline)}</p>
          <p className="mt-0.5 text-[11px] text-muted">{scope.deals.filter((deal) => deal.stage !== "paid").length} active deals</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted">Weighted pipeline</p>
          <p className="mt-1 text-[22px] font-semibold tracking-[-0.02em] num">{money(weighted)}</p>
          <p className="mt-0.5 text-[11px] text-muted">Stage probability applied</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted">Won</p>
          <p className="mt-1 text-[22px] font-semibold tracking-[-0.02em] text-success num">{money(won)}</p>
          <p className="mt-0.5 text-[11px] text-muted">{scope.deals.filter((deal) => deal.stage === "paid").length} paid deals</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted">At risk</p>
          <p className="mt-1 text-[22px] font-semibold tracking-[-0.02em] num">{atRisk.length}</p>
          <p className="mt-0.5 text-[11px] text-muted">Due in the next 7 days</p>
        </Card>
      </div>

      <div className="mt-4 flex flex-col gap-2 rounded-lg border border-line bg-white px-3 py-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search brands or contacts…" className="h-8 border-0 pl-8 text-xs shadow-none focus:ring-0" aria-label="Search deals" />
        </div>
        <div className="flex items-center gap-2">
          <SegmentedControl
            options={[
              { id: "kanban", label: "Board" },
              { id: "table", label: "Table" },
            ]}
            value={view}
            onChange={(value) => setView(value as "kanban" | "table")}
            size="sm"
            ariaLabel="Deals view"
          />
          <Select value={stageFilter} onChange={(event) => setStageFilter(event.target.value as DealStage | "all")} className="h-8 w-[140px] text-xs" aria-label="Filter by stage">
            <option value="all">All stages</option>
            {DEAL_STAGES.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
          </Select>
        </div>
      </div>

      {view === "kanban" ? (
        <>
          <div className="mt-3 hidden gap-2 overflow-x-auto pb-3 md:flex">
            {DEAL_STAGES.map((stage) => {
              const deals = grouped(stage.id);
              const total = deals.reduce((sum, deal) => sum + deal.valueMinor, 0);
              return (
                <div
                  key={stage.id}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragOver(stage.id);
                  }}
                  onDragLeave={() => setDragOver((value) => (value === stage.id ? null : value))}
                  onDrop={(event) => {
                    event.preventDefault();
                    const id = event.dataTransfer.getData("text/deal-id") || dragging;
                    setDragOver(null);
                    setDragging(null);
                    const deal = scope.deals.find((item) => item.id === id);
                    if (deal) moveDeal(deal, stage.id);
                  }}
                  className={cn(
                    "flex w-[264px] shrink-0 flex-col rounded-xl border bg-slate-50/70 transition-colors",
                    dragOver === stage.id ? "border-accent/40 bg-accent-soft/60 ring-2 ring-accent/20" : "border-line",
                  )}
                >
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className={cn("h-1.5 w-1.5 rounded-full", stage.tone === "emerald" ? "bg-success" : stage.tone === "amber" ? "bg-warning" : stage.tone === "violet" ? "bg-violet-500" : stage.tone === "indigo" ? "bg-accent" : "bg-slate-400")} />
                      <p className="truncate text-[11px] font-semibold uppercase tracking-[0.05em] text-slate-600">{stage.label}</p>
                      <span className="rounded-full bg-white px-1.5 text-[10px] font-semibold text-slate-500">{deals.length}</span>
                    </div>
                    <span className="text-[10px] font-medium text-muted num">{moneyCompact(total)}</span>
                  </div>
                  <div className="flex-1 space-y-2 px-2 pb-2">
                    {deals.map((deal) => (
                      <DealCard key={deal.id} deal={deal} invoice={invoiceFor(deal)} onDragStart={() => setDragging(deal.id)} />
                    ))}
                    {deals.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-line bg-white/60 px-3 py-6 text-center">
                        <p className="text-[10px] text-slate-400">Drop a deal here</p>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 md:hidden">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-2">
              {DEAL_STAGES.map((stage) => {
                const count = scope.deals.filter((deal) => deal.stage === stage.id).length;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setMobileStage(stage.id)}
                    className={cn(
                      "shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium",
                      mobileStage === stage.id ? "border-accent bg-accent-soft text-accent" : "border-line bg-white text-slate-500",
                    )}
                  >
                    {stage.label} {count ? <span className="opacity-60">{count}</span> : null}
                  </button>
                );
              })}
            </div>
            <div className="space-y-2">
              {grouped(mobileStage).map((deal) => (
                <DealCard key={deal.id} deal={deal} invoice={invoiceFor(deal)} onDragStart={() => setDragging(deal.id)} mobile />
              ))}
              {grouped(mobileStage).length === 0 ? (
                <p className="rounded-lg border border-dashed border-line bg-white px-3 py-8 text-center text-xs text-muted">
                  No deals in this stage.
                </p>
              ) : null}
            </div>
          </div>
        </>
      ) : (
        <Card className="mt-3 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse">
              <thead>
                <tr>
                  <th className="table-th">Brand</th>
                  <th className="table-th">Stage</th>
                  <th className="table-th text-right">Value</th>
                  <th className="table-th">Contact</th>
                  <th className="table-th">Due</th>
                  <th className="table-th">Deliverables</th>
                  <th className="table-th">Invoice</th>
                  <th className="table-th" />
                </tr>
              </thead>
              <tbody>
                {filtered
                  .sort((a, b) => STAGE_INDEX[b.stage] - STAGE_INDEX[a.stage] || (a.dueDate < b.dueDate ? -1 : 1))
                  .map((deal) => {
                    const invoice = invoiceFor(deal);
                    const deliverables = scope.deliverables.filter((item) => item.dealId === deal.id);
                    const done = deliverables.filter((item) => item.status === "delivered").length;
                    return (
                      <tr key={deal.id} className="group">
                        <td className="table-td">
                          <Link href={`/deals/${deal.id}`} className="flex items-center gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[9px] font-bold text-white" style={{ background: deal.logoColor }}>
                              {deal.brandName.slice(0, 2).toUpperCase()}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-ink group-hover:text-accent">{deal.brandName}</span>
                              <span className="block text-[10px] text-muted">{deal.source}</span>
                            </span>
                          </Link>
                        </td>
                        <td className="table-td"><DealStageBadge stage={deal.stage} /></td>
                        <td className="table-td text-right font-medium text-ink num">{money(deal.valueMinor)}</td>
                        <td className="table-td">
                          <p className="text-xs">{deal.contactName}</p>
                          <p className="text-[10px] text-muted">{deal.contactEmail}</p>
                        </td>
                        <td className="table-td whitespace-nowrap text-xs">{formatDate(deal.dueDate, "MMM d")}</td>
                        <td className="table-td text-xs">{deliverables.length ? `${done}/${deliverables.length} delivered` : "—"}</td>
                        <td className="table-td">{invoice ? <InvoiceStatusBadge status={effectiveInvoiceStatus(invoice)} /> : <span className="text-[10px] text-muted">No invoice</span>}</td>
                        <td className="table-td text-right">
                          <Link href={`/deals/${deal.id}`} aria-label={`Open ${deal.brandName}`} className="inline-flex rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-accent">
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          {filtered.length === 0 ? (
            <EmptyState icon={Handshake} title="No deals match" description="Try a different search or stage filter." primary={<Button size="sm" onClick={() => setCreateOpen(true)}>Create a deal</Button>} />
          ) : null}
        </Card>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a deal"
        description="Track a brand from first contact. You can add deliverables, a contract and an invoice from the deal page."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={submit}>Create deal</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Brand" htmlFor="deal-brand">
              <Input id="deal-brand" value={form.brandName} onChange={(event) => setForm({ ...form, brandName: event.target.value })} placeholder="e.g. Northwind Audio" autoFocus />
            </Field>
            <Field label="Value (USD)" htmlFor="deal-value">
              <Input id="deal-value" type="number" min="1" step="100" value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} placeholder="4500" />
            </Field>
            <Field label="Contact name" htmlFor="deal-contact">
              <Input id="deal-contact" value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} placeholder="Jordan Lee" />
            </Field>
            <Field label="Contact email" htmlFor="deal-email">
              <Input id="deal-email" type="email" value={form.contactEmail} onChange={(event) => setForm({ ...form, contactEmail: event.target.value })} placeholder="jordan@brand.example" />
            </Field>
            <Field label="Stage" htmlFor="deal-stage">
              <Select id="deal-stage" value={form.stage} onChange={(event) => setForm({ ...form, stage: event.target.value as DealStage })}>
                {DEAL_STAGES.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
              </Select>
            </Field>
            <Field label="Due date" htmlFor="deal-due">
              <Input id="deal-due" type="date" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} />
            </Field>
            <Field label="Exclusivity" htmlFor="deal-exclusive" hint="Optional. Category and window.">
              <Input id="deal-exclusive" value={form.exclusivity} onChange={(event) => setForm({ ...form, exclusivity: event.target.value })} placeholder="Audio hardware — 30 days" />
            </Field>
            <Field label="Usage rights" htmlFor="deal-usage" hint="Optional. Deliverables and duration.">
              <Input id="deal-usage" value={form.usageRightsSummary} onChange={(event) => setForm({ ...form, usageRightsSummary: event.target.value })} placeholder="One integration, 6 months, worldwide" />
            </Field>
          </div>
          <Field label="Notes" htmlFor="deal-notes">
            <Textarea id="deal-notes" rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Context from the pitch, budget signals, next steps…" />
          </Field>
          {formError ? <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</p> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingPaid)}
        onClose={() => setPendingPaid(null)}
        onConfirm={() => {
          if (!pendingPaid) return;
          updateDealStage(pendingPaid.id, "paid");
          toast({
            title: "Deal marked paid",
            description: `${pendingPaid.brandName} moved to Paid without an invoice. No revenue entry was created.`,
            variant: "warning",
          });
          setPendingPaid(null);
        }}
        title="Mark paid without an invoice?"
        description={
          pendingPaid ? (
            <span>
              <strong className="text-ink">{pendingPaid.brandName}</strong> has no invoice. Moving it to Paid will not add
              money to the ledger. Create an invoice first if you need the revenue recorded and a payout tracked.
            </span>
          ) : null
        }
        confirmLabel="Move to Paid anyway"
        cancelLabel="Keep current stage"
        tone="danger"
      />
    </div>
  );
}

function DealCard({
  deal,
  invoice,
  onDragStart,
  mobile = false,
}: {
  deal: Deal;
  invoice?: ReturnType<typeof invoicesForDeal>[number];
  onDragStart: () => void;
  mobile?: boolean;
}) {
  const deliverableCount = 0;
  return (
    <div
      draggable={!mobile}
      onDragStart={(event) => {
        event.dataTransfer.setData("text/deal-id", deal.id);
        event.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      className={cn(
        "group relative rounded-lg border border-line bg-white p-2.5 shadow-[0_1px_1px_rgba(15,23,42,.03)] transition hover:border-slate-300 hover:shadow-card",
        !mobile && "cursor-grab active:cursor-grabbing",
      )}
    >
      <div className="flex items-start gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[9px] font-bold text-white" style={{ background: deal.logoColor }}>
          {deal.brandName.slice(0, 2).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <Link href={`/deals/${deal.id}`} className="block">
            <p className="truncate text-xs font-semibold text-ink group-hover:text-accent">{deal.brandName}</p>
          </Link>
          <p className="mt-0.5 truncate text-[10px] text-muted">{deal.contactName}</p>
        </div>
        {!mobile ? <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" /> : null}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-sm font-semibold tracking-[-0.01em] text-ink num">{money(deal.valueMinor)}</span>
        <span className="text-[10px] font-medium text-slate-500">{deal.probability}%</span>
      </div>
      <div className="mt-2 flex items-center gap-1.5 border-t border-line/70 pt-2">
        <CalendarClock className={cn("h-3 w-3 shrink-0", daysUntil(deal.dueDate) < 0 ? "text-danger" : "text-slate-400")} />
        <span className={cn("truncate text-[10px]", daysUntil(deal.dueDate) < 0 ? "text-danger" : "text-muted")}>{deadlineLabel(deal.dueDate)}</span>
        {invoice ? <span className="ml-auto"><InvoiceStatusBadge status={effectiveInvoiceStatus(invoice)} /></span> : null}
      </div>
      {deliverableCount ? <span className="sr-only">{deliverableCount} deliverables</span> : null}
    </div>
  );
}
