"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Download,
  FileSignature,
  FileText,
  Mail,
  MessageSquare,
  PenLine,
  Plus,
  Receipt,
  Send,
  Sparkles,
  TrendingUp,
  UserRound,
  Wallet,
  XCircle,
} from "lucide-react";
import { PageHeader, EmptyState, MetaRow, Divider, Progress } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Input, Select, Field } from "@/components/ui/input";
import { Modal, ConfirmDialog } from "@/components/ui/dialog";
import { Tabs } from "@/components/ui/tabs";
import { DealStageBadge, InvoiceStatusBadge } from "@/components/ui/status";
import { useStore } from "@/lib/store";
import { useQuery } from "@/lib/use-query";
import { DEAL_STAGES, STAGE_INDEX, effectiveInvoiceStatus } from "@/lib/domain";
import {
  daysUntil,
  deadlineLabel,
  downloadFile,
  formatDate,
  formatDateTime,
  initials,
  money,
} from "@/lib/format";
import { invoicesForDeal } from "@/lib/metrics";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { ActivityEvent, Deal, Deliverable, Invoice } from "@/lib/types";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "deliverables", label: "Deliverables" },
  { id: "contract", label: "Contract" },
  { id: "invoice", label: "Invoices" },
  { id: "activity", label: "Activity" },
];

const CONTRACT_TEMPLATES = [
  {
    id: "sponsorship",
    name: "Brand sponsorship",
    description: "One-off sponsored integration with usage, exclusivity and approval terms.",
  },
  {
    id: "ugc_usage",
    name: "UGC & usage license",
    description: "Content produced for the brand's own paid media and whitelisting.",
  },
  {
    id: "retainer",
    name: "Monthly retainer",
    description: "Recurring deliverables with priority scheduling and a rolling term.",
  },
];

interface Clause {
  heading: string;
  body: string[];
}

function contractClauses(
  templateId: string,
  deal: Deal,
  deliverables: Deliverable[],
  workspaceName: string,
): Clause[] {
  const brand = deal.brandName;
  const creator = workspaceName;
  const scope =
    deliverables.length > 0
      ? deliverables.map((item, index) => `${index + 1}. ${item.title} (due ${formatDate(item.dueDate)})`).join("\n")
      : `One sponsored integration to be agreed in writing before production.`;
  const fee = money(deal.valueMinor, deal.currency);
  const base: Clause[] = [
    {
      heading: "1. Parties",
      body: [
        `This agreement is entered into between ${creator} ("Creator") and ${brand} ("Brand"), represented by ${deal.contactName}${deal.contactEmail ? ` (${deal.contactEmail})` : ""}.`,
      ],
    },
    {
      heading: "2. Scope of work",
      body: [scope],
    },
    {
      heading: "3. Compensation",
      body: [
        `Brand will pay Creator ${fee} for the deliverables described above. Payment is due Net 14 from a valid invoice. Late payments accrue 1.5% interest per month.`,
      ],
    },
    {
      heading: "4. Exclusivity",
      body: [
        deal.exclusivity
          ? `${deal.exclusivity}. Exclusivity begins on the start date and ends 30 days after the final deliverable is published unless stated otherwise.`
          : "No category exclusivity applies to this engagement.",
      ],
    },
    {
      heading: "5. Usage rights",
      body: [
        `${deal.usageRightsSummary || "Organic usage on Creator's owned channels for 12 months."} Usage is limited to the territories and channels listed here; paid media, whitelisting or sublicensing requires written approval.`,
      ],
    },
    {
      heading: "6. Disclosure",
      body: [
        "Creator will include a clear, conspicuous sponsorship disclosure in each deliverable in line with FTC and platform guidelines.",
      ],
    },
    {
      heading: "7. Approval & revisions",
      body: [
        "Brand will review each deliverable within three business days. One round of reasonable revisions is included per deliverable; additional changes are billed at Creator's standard day rate.",
      ],
    },
    {
      heading: "8. Termination",
      body: [
        "Either party may terminate with seven days' written notice before delivery. If production has started, Brand pays a 50% kill fee of the total compensation.",
      ],
    },
    {
      heading: "9. Governing law",
      body: ["This agreement is governed by the laws of the Creator's country of residence."],
    },
    {
      heading: "10. Signatures",
      body: [
        `Creator: ${creator}\nBrand: ${brand} — ${deal.contactName}`,
      ],
    },
  ];

  if (templateId === "ugc_usage") {
    base[1] = {
      heading: "2. Deliverables & production",
      body: [
        scope,
        "Creator retains editorial control over style while following the agreed shot list and talking points.",
      ],
    };
    base[4] = {
      heading: "5. Usage license",
      body: [
        `Brand receives a non-exclusive, worldwide license to ${deal.usageRightsSummary || "use the deliverables in paid social, website and email"} for 12 months from delivery.`,
        "Whitelisting or running the content as an ad from Creator's handle requires a separate paid media addendum.",
      ],
    };
  }

  if (templateId === "retainer") {
    base[2] = {
      heading: "3. Retainer fee",
      body: [
        `Brand pays Creator ${fee} per month, invoiced on the first business day of each month. The retainer covers the deliverables listed above and up to two revision rounds.`,
      ],
    };
    base[7] = {
      heading: "8. Term & renewal",
      body: [
        "The retainer starts on the start date and renews monthly until either party gives 14 days' written notice.",
      ],
    };
  }

  return base;
}

function contractText(deal: Deal, clauses: Clause[], status: string) {
  return [
    `SERVICES AGREEMENT — ${deal.brandName}`,
    `Status: ${status}`,
    `Prepared ${formatDate(new Date().toISOString())}`,
    "",
    ...clauses.flatMap((clause) => [clause.heading, ...clause.body, ""]),
  ].join("\n");
}

const approvalTone: Record<Deliverable["approvalStatus"], BadgeTone> = {
  pending: "warning",
  approved: "success",
  revision: "danger",
};

const activityIcon: Record<string, { icon: typeof Sparkles; tone: string }> = {
  stage_changed: { icon: TrendingUp, tone: "bg-indigo-50 text-accent" },
  contract_sent: { icon: Send, tone: "bg-sky-50 text-info" },
  contract_signed: { icon: FileSignature, tone: "bg-emerald-50 text-success" },
  invoice_created: { icon: Receipt, tone: "bg-slate-100 text-slate-600" },
  invoice_sent: { icon: Send, tone: "bg-sky-50 text-info" },
  invoice_paid: { icon: Wallet, tone: "bg-emerald-50 text-success" },
  deliverable_added: { icon: Plus, tone: "bg-slate-100 text-slate-600" },
  deliverable_status: { icon: CheckCircle2, tone: "bg-violet-50 text-violet-600" },
  deal_created: { icon: Sparkles, tone: "bg-indigo-50 text-accent" },
};

function ActivityRow({ event, last }: { event: ActivityEvent; last: boolean }) {
  const meta = activityIcon[event.type] ?? { icon: Sparkles, tone: "bg-slate-100 text-slate-600" };
  const Icon = meta.icon;
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last ? <span className="absolute left-[15px] top-8 bottom-0 w-px bg-line" aria-hidden /> : null}
      <span className={cn("relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full", meta.tone)}>
        <Icon className="h-3.5 w-3.5" aria-hidden />
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="text-[13px] font-medium leading-5 text-slate-800">{event.message}</p>
        <p className="mt-0.5 text-[11px] text-muted">{formatDateTime(event.at)}</p>
      </div>
    </li>
  );
}

export default function DealDetailPage() {
  const params = useParams<{ dealId: string }>();
  const router = useRouter();
  const query = useQuery();
  const {
    scope,
    workspace,
    updateDealStage,
    addDeliverable,
    updateDeliverable,
    createInvoice,
    sendInvoice,
    markInvoicePaid,
    updateContract,
    sendContract,
    signContract,
  } = useStore();

  const deal = useMemo(
    () => scope.deals.find((item) => item.id === params.dealId),
    [scope.deals, params.dealId],
  );
  const contract = deal ? scope.contracts.find((item) => item.dealId === deal.id) : undefined;
  const invoices = deal ? invoicesForDeal(scope, deal.id) : [];
  const deliverables = deal
    ? scope.deliverables
        .filter((item) => item.dealId === deal.id)
        .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
    : [];
  const events = deal
    ? scope.activities
        .filter((item) => item.dealId === deal.id)
        .sort((a, b) => (a.at < b.at ? 1 : -1))
    : [];

  const [tab, setTab] = useState("overview");
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [deliverableOpen, setDeliverableOpen] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const [pendingPaid, setPendingPaid] = useState<Invoice | null>(null);
  const [pendingStage, setPendingStage] = useState<string | null>(null);
  const [invoiceForm, setInvoiceForm] = useState({
    amount: "",
    tax: "0",
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    paymentMethod: "ACH transfer",
  });
  const [invoiceError, setInvoiceError] = useState("");
  const [deliverableForm, setDeliverableForm] = useState({
    title: "",
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    assetId: "",
    channelId: "",
  });
  const [deliverableError, setDeliverableError] = useState("");

  useEffect(() => {
    if (query.tab && TABS.some((item) => item.id === query.tab)) setTab(query.tab);
    if (query.create === "1" || query.create === "invoice") setInvoiceOpen(true);
  }, [query.tab, query.create]);

  if (!deal) {
    return (
      <div className="page-wrap">
        <Link href="/deals" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to deals
        </Link>
        <Card>
          <EmptyState
            icon={Building2}
            title="Deal not found"
            description="This deal may have been removed, or it belongs to another workspace."
            primary={<Button onClick={() => router.push("/deals")}>Back to pipeline</Button>}
          />
        </Card>
      </div>
    );
  }

  const template = CONTRACT_TEMPLATES.find((item) => item.id === contract?.templateId) ?? CONTRACT_TEMPLATES[0];
  const clauses = contractClauses(template.id, deal, deliverables, workspace.name);
  const contractStatus = contract?.status ?? "draft";
  const days = daysUntil(deal.dueDate);
  const paidInvoices = invoices.filter((invoice) => effectiveInvoiceStatus(invoice) === "paid");
  const openInvoiceTotal = invoices
    .filter((invoice) => effectiveInvoiceStatus(invoice) !== "paid")
    .reduce((sum, invoice) => sum + invoice.amountMinor + invoice.taxMinor, 0);

  const setStage = (stage: string) => {
    if (!DEAL_STAGES.some((item) => item.id === stage) || stage === deal.stage) return;
    if (stage === "paid" && invoices.length === 0) {
      setPendingStage(stage);
      return;
    }
    updateDealStage(deal.id, stage as Deal["stage"]);
    toast({
      title: "Stage updated",
      description: `${deal.brandName} is now ${DEAL_STAGES.find((item) => item.id === stage)?.label}.`,
    });
  };

  const openInvoiceModal = () => {
    setInvoiceForm({
      amount: String(Math.round(deal.valueMinor / 100)),
      tax: "0",
      issueDate: new Date().toISOString().slice(0, 10),
      dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      paymentMethod: "ACH transfer",
    });
    setInvoiceError("");
    setInvoiceOpen(true);
  };

  const submitInvoice = () => {
    const amount = Number(invoiceForm.amount);
    const tax = Number(invoiceForm.tax || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      setInvoiceError("Enter an amount greater than zero.");
      return;
    }
    if (!Number.isFinite(tax) || tax < 0) {
      setInvoiceError("Tax cannot be negative.");
      return;
    }
    if (invoiceForm.dueDate < invoiceForm.issueDate) {
      setInvoiceError("The due date must be on or after the issue date.");
      return;
    }
    createInvoice(deal.id, {
      amountMinor: Math.round(amount * 100),
      taxMinor: Math.round(tax * 100),
      issueDate: invoiceForm.issueDate,
      dueDate: invoiceForm.dueDate,
      paymentMethod: invoiceForm.paymentMethod,
    });
    setInvoiceOpen(false);
    toast({
      title: "Invoice drafted",
      description: "Send it from the Invoices tab when the deliverables are approved.",
    });
    setTab("invoice");
  };

  const submitDeliverable = () => {
    if (!deliverableForm.title.trim()) {
      setDeliverableError("Give the deliverable a clear title.");
      return;
    }
    if (!deliverableForm.dueDate) {
      setDeliverableError("Pick a due date.");
      return;
    }
    addDeliverable(deal.id, {
      title: deliverableForm.title.trim(),
      dueDate: deliverableForm.dueDate,
      assetId: deliverableForm.assetId || undefined,
      channelId: deliverableForm.channelId || undefined,
    });
    setDeliverableOpen(false);
    setDeliverableForm({
      title: "",
      dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      assetId: "",
      channelId: "",
    });
    toast({ title: "Deliverable added", description: "It shows up on the deal and weekly digest." });
    setTab("deliverables");
  };

  const confirmPaid = () => {
    if (!pendingPaid) return;
    markInvoicePaid(pendingPaid.id);
    toast({
      title: `${pendingPaid.number} marked paid`,
      description: `${money(pendingPaid.amountMinor + pendingPaid.taxMinor, deal.currency)} booked to revenue.`,
    });
    setPendingPaid(null);
  };

  const handleSign = () => {
    signContract(deal.id);
    if (STAGE_INDEX[deal.stage] < STAGE_INDEX.contracted) updateDealStage(deal.id, "contracted");
    setSignOpen(false);
    toast({
      title: "Contract signed",
      description: `${deal.contactName} signed (mock e-sign). Deal moved to Contracted.`,
    });
  };

  const changeTemplate = (templateId: string) => {
    updateContract(deal.id, templateId);
    toast({ title: "Template applied", description: CONTRACT_TEMPLATES.find((item) => item.id === templateId)?.name });
  };

  const downloadContract = () => {
    downloadFile(
      `${deal.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-contract.txt`,
      contractText(deal, clauses, contractStatus),
      "text/plain;charset=utf-8",
    );
    toast({ title: "Contract downloaded", description: "Local mock draft — no files leave this browser." });
  };

  const downloadInvoice = (invoice: Invoice) => {
    downloadFile(
      `${invoice.number}.txt`,
      [
        `INVOICE ${invoice.number}`,
        `${workspace.name} → ${deal.brandName}`,
        `Issued ${formatDate(invoice.issueDate)} · Due ${formatDate(invoice.dueDate)}`,
        "",
        `Subtotal: ${money(invoice.amountMinor, invoice.currency)}`,
        `Tax: ${money(invoice.taxMinor, invoice.currency)}`,
        `Total: ${money(invoice.amountMinor + invoice.taxMinor, invoice.currency)}`,
        `Payment method: ${invoice.paymentMethod}`,
        "",
        "This is a mock invoice generated by the Creator Hub demo.",
      ].join("\n"),
      "text/plain;charset=utf-8",
    );
  };

  return (
    <div className="page-wrap">
      <Link href="/deals" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to deals
      </Link>

      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-semibold text-white shadow-sm"
              style={{ backgroundColor: deal.logoColor }}
              aria-hidden
            >
              {initials(deal.brandName)}
            </span>
            <span className="min-w-0">{deal.brandName}</span>
          </span>
        }
        subtitle={`${money(deal.valueMinor, deal.currency)} · ${deal.source} · Due ${formatDate(deal.dueDate)}`}
        eyebrow={
          <span className="flex items-center gap-2">
            <DealStageBadge stage={deal.stage} />
            {deal.stage !== "paid" && days <= 7 ? (
              <Badge tone={days < 0 ? "danger" : "warning"}>
                {days < 0 ? `${Math.abs(days)}d overdue` : deadlineLabel(deal.dueDate)}
              </Badge>
            ) : null}
          </span>
        }
        actions={
          <>
            <Select
              aria-label="Change deal stage"
              className="h-9 w-[160px] text-[13px]"
              value={deal.stage}
              onChange={(event) => setStage(event.target.value)}
            >
              {DEAL_STAGES.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.label}
                </option>
              ))}
            </Select>
            <Button variant="secondary" onClick={openInvoiceModal}>
              <Receipt className="h-4 w-4" /> New invoice
            </Button>
            <Button onClick={() => setDeliverableOpen(true)}>
              <Plus className="h-4 w-4" /> Add deliverable
            </Button>
          </>
        }
      />

      <Card className="mb-5 overflow-hidden">
        <div className="grid divide-y divide-line/70 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {[
            { label: "Deal value", value: money(deal.valueMinor, deal.currency), sub: "Contracted scope" },
            {
              label: "Invoices",
              value: invoices.length ? `${paidInvoices.length}/${invoices.length} paid` : "None yet",
              sub: openInvoiceTotal ? `${money(openInvoiceTotal, deal.currency)} outstanding` : "Nothing outstanding",
            },
            {
              label: "Deliverables",
              value: `${deliverables.filter((item) => item.status === "delivered").length}/${deliverables.length || 0}`,
              sub: "Delivered / planned",
            },
            {
              label: "Next deadline",
              value: deliverables.length ? formatDate(deliverables[0].dueDate, "MMM d") : "—",
              sub: deliverables.length ? deliverables[0].title : "Add a deliverable",
            },
          ].map((item) => (
            <div key={item.label} className="px-4 py-3.5 sm:px-5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{item.label}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums tracking-[-0.02em] text-ink">{item.value}</p>
              <p className="mt-0.5 truncate text-[11px] text-muted">{item.sub}</p>
            </div>
          ))}
        </div>
      </Card>

      <Tabs
        tabs={TABS.map((item) =>
          item.id === "deliverables"
            ? { ...item, count: deliverables.length }
            : item.id === "invoice"
              ? { ...item, count: invoices.length }
              : item.id === "activity"
                ? { ...item, count: events.length }
                : item,
        )}
        value={tab}
        onChange={setTab}
        className="mb-5"
        ariaLabel="Deal sections"
      />

      {tab === "overview" ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-5">
            <Card>
              <CardHeader>
                <CardTitle subtitle="What was sold, and what the brand expects.">Deal brief</CardTitle>
                <Badge tone="accent">Probability {deal.probability}%</Badge>
              </CardHeader>
              <CardBody className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-muted">Usage rights</p>
                  <p className="mt-1 text-sm leading-6 text-slate-700">
                    {deal.usageRightsSummary || "No usage rights recorded yet."}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted">Exclusivity</p>
                  <p className="mt-1 text-sm leading-6 text-slate-700">
                    {deal.exclusivity || "No category exclusivity."}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted">Internal notes</p>
                  <p className="mt-1 rounded-lg border border-line bg-slate-50/70 px-3 py-2.5 text-sm leading-6 text-slate-700">
                    {deal.notes || "No notes yet."}
                  </p>
                </div>
                <Divider />
                <div className="grid gap-x-8 sm:grid-cols-2">
                  <MetaRow label="Source">{deal.source}</MetaRow>
                  <MetaRow label="Stage">{DEAL_STAGES.find((item) => item.id === deal.stage)?.label}</MetaRow>
                  <MetaRow label="Start date">{formatDate(deal.startDate)}</MetaRow>
                  <MetaRow label="Due date">{formatDate(deal.dueDate)}</MetaRow>
                  <MetaRow label="Created">{formatDate(deal.createdAt)}</MetaRow>
                  <MetaRow label="Owner">{deal.ownerId}</MetaRow>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle
                  subtitle="A snapshot of production progress."
                  action={
                    <Button variant="ghost" size="sm" onClick={() => setTab("deliverables")}>
                      Open <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  }
                >
                  Deliverables
                </CardTitle>
              </CardHeader>
              <CardBody className="space-y-3">
                {deliverables.length === 0 ? (
                  <EmptyState
                    icon={FileText}
                    title="No deliverables yet"
                    description="Add what the brand is paying for so production and approvals stay on track."
                    primary={
                      <Button size="sm" onClick={() => setDeliverableOpen(true)}>
                        <Plus className="h-3.5 w-3.5" /> Add deliverable
                      </Button>
                    }
                  />
                ) : (
                  deliverables.slice(0, 4).map((item) => (
                    <div key={item.id} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5">
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                          item.status === "delivered" ? "bg-emerald-50 text-success" : "bg-slate-100 text-slate-500",
                        )}
                      >
                        {item.status === "delivered" ? <Check className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-slate-800">{item.title}</p>
                        <p className="text-[11px] text-muted">
                          Due {formatDate(item.dueDate)} · {item.status.replace(/_/g, " ")}
                        </p>
                      </div>
                      <Badge tone={approvalTone[item.approvalStatus]}>{item.approvalStatus}</Badge>
                    </div>
                  ))
                )}
              </CardBody>
            </Card>
          </div>

          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Contact</CardTitle>
              </CardHeader>
              <CardBody>
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                    <UserRound className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{deal.contactName || "Not recorded"}</p>
                    <p className="text-xs text-muted">{deal.brandName}</p>
                  </div>
                </div>
                <Divider />
                <a
                  href={`mailto:${deal.contactEmail || "hello@example.com"}`}
                  className="flex items-center gap-2 rounded-lg px-2 py-2 text-[13px] text-slate-700 transition hover:bg-slate-50"
                >
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span className="truncate">{deal.contactEmail || "No email on file"}</span>
                </a>
                <Link
                  href={`/deals?q=${encodeURIComponent(deal.brandName)}`}
                  className="flex items-center gap-2 rounded-lg px-2 py-2 text-[13px] text-slate-700 transition hover:bg-slate-50"
                >
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  View in pipeline
                  <ArrowUpRight className="ml-auto h-3.5 w-3.5 text-slate-400" />
                </Link>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle subtitle="Drag the deal in the pipeline or change stage here.">Pipeline stage</CardTitle>
              </CardHeader>
              <CardBody>
                <ol className="space-y-3">
                  {DEAL_STAGES.map((stage) => {
                    const done = STAGE_INDEX[stage.id] <= STAGE_INDEX[deal.stage];
                    const current = stage.id === deal.stage;
                    return (
                      <li key={stage.id} className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px]",
                            current
                              ? "border-accent bg-accent text-white"
                              : done
                                ? "border-emerald-200 bg-emerald-50 text-success"
                                : "border-line bg-white text-slate-300",
                          )}
                        >
                          {done ? <Check className="h-3 w-3" /> : null}
                        </span>
                        <span className={cn("text-xs", current ? "font-semibold text-ink" : done ? "text-slate-600" : "text-slate-400")}>
                          {stage.label}
                        </span>
                        {current ? <Badge tone="accent" className="ml-auto">Now</Badge> : null}
                      </li>
                    );
                  })}
                </ol>
                <Divider />
                <p className="mb-1.5 flex items-center justify-between text-[11px] text-muted">
                  <span>Close probability</span>
                  <span className="font-medium text-slate-700">{deal.probability}%</span>
                </p>
                <Progress value={deal.probability} />
              </CardBody>
            </Card>

            <Card>
              <CardBody>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <CircleDollarSign className="h-3.5 w-3.5 text-accent" /> Payment health
                </p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  {invoices.length === 0
                    ? "No invoice issued yet. Create one when the first deliverable is approved."
                    : openInvoiceTotal > 0
                      ? `${money(openInvoiceTotal, deal.currency)} still outstanding across ${invoices.length} invoice${invoices.length > 1 ? "s" : ""}.`
                      : "Every invoice is paid. Nice."}
                </p>
                <Button variant="subtle" size="sm" className="mt-3 w-full" onClick={() => setTab("invoice")}>
                  <Receipt className="h-3.5 w-3.5" /> Open invoices
                </Button>
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "deliverables" ? (
        <Card>
          <CardHeader>
            <CardTitle
              subtitle="Track production, delivery and brand approval."
              action={
                <Button size="sm" onClick={() => setDeliverableOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add deliverable
                </Button>
              }
            >
              Deliverables
            </CardTitle>
          </CardHeader>
          {deliverables.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No deliverables yet"
              description="Add the first deliverable so the production deadline and approval flow are visible."
              primary={
                <Button onClick={() => setDeliverableOpen(true)}>
                  <Plus className="h-4 w-4" /> Add deliverable
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-line/70">
              {deliverables.map((item) => {
                const asset = item.assetId ? scope.assets.find((a) => a.id === item.assetId) : undefined;
                const channel = item.channelId ? scope.channels.find((c) => c.id === item.channelId) : undefined;
                return (
                  <li key={item.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={cn(
                          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                          item.status === "delivered" ? "bg-emerald-50 text-success" : item.status === "in_progress" ? "bg-amber-50 text-warning" : "bg-slate-100 text-slate-500",
                        )}
                      >
                        {item.status === "delivered" ? <CheckCircle2 className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">{item.title}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                          <span>Due {formatDate(item.dueDate)}</span>
                          {channel ? <span>· {channel.displayName}</span> : null}
                          {asset ? (
                            <Link href={`/vault/${asset.id}`} className="inline-flex items-center gap-0.5 text-accent hover:underline">
                              · {asset.title} <ArrowUpRight className="h-3 w-3" />
                            </Link>
                          ) : null}
                          {item.publishedUrl ? (
                            <a
                              href={item.publishedUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 text-accent hover:underline"
                            >
                              · Published <ArrowUpRight className="h-3 w-3" />
                            </a>
                          ) : null}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge tone={item.status === "delivered" ? "success" : item.status === "in_progress" ? "warning" : "neutral"} dot>
                            {item.status.replace(/_/g, " ")}
                          </Badge>
                          <Badge tone={approvalTone[item.approvalStatus]}>Approval {item.approvalStatus}</Badge>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                      {item.status !== "delivered" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            updateDeliverable(item.id, { status: "delivered" });
                            toast({ title: "Marked delivered", description: item.title });
                          }}
                        >
                          <Check className="h-3.5 w-3.5" /> Delivered
                        </Button>
                      ) : null}
                      {item.approvalStatus !== "approved" ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            updateDeliverable(item.id, { approvalStatus: "approved" });
                            toast({ title: "Approved", description: `${item.title} is approved by ${deal.brandName}.` });
                          }}
                        >
                          Approve
                        </Button>
                      ) : null}
                      {item.approvalStatus !== "revision" ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            updateDeliverable(item.id, { approvalStatus: "revision" });
                            toast({
                              title: "Revision requested",
                              description: `${deal.brandName} asked for changes to ${item.title}.`,
                              variant: "warning",
                            });
                          }}
                        >
                          <XCircle className="h-3.5 w-3.5" /> Revision
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      ) : null}

      {tab === "contract" ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader>
              <CardTitle
                subtitle={`${template.name} · ${contract?.status === "signed" ? "Fully executed" : "Mock e-sign flow"}`}
                action={
                  <Badge tone={contractStatus === "signed" ? "success" : contractStatus === "sent" ? "info" : "neutral"} dot>
                    {contractStatus === "signed" ? "Signed" : contractStatus === "sent" ? "Awaiting signature" : "Draft"}
                  </Badge>
                }
              >
                Services agreement
              </CardTitle>
            </CardHeader>
            <div className="bg-slate-50/60 px-4 py-5 sm:px-8">
              <article className="mx-auto max-w-[640px] rounded-lg border border-line bg-white px-6 py-7 shadow-[0_1px_2px_rgba(15,23,42,.04)] sm:px-9 sm:py-10">
                <div className="border-b border-line pb-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{workspace.name}</p>
                  <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-ink">Services agreement</h2>
                  <p className="mt-1 text-xs text-muted">
                    {deal.brandName} · {formatDate(deal.startDate)} · {template.name}
                  </p>
                </div>
                <div className="mt-5 space-y-5">
                  {clauses.map((clause) => (
                    <section key={clause.heading}>
                      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{clause.heading}</h3>
                      {clause.body.map((paragraph, index) => (
                        <p key={index} className="mt-1.5 whitespace-pre-line text-[13px] leading-6 text-slate-700">
                          {paragraph}
                        </p>
                      ))}
                    </section>
                  ))}
                </div>
                <div className="mt-7 grid gap-5 border-t border-line pt-5 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-medium text-muted">Creator</p>
                    <p className="mt-3 border-b border-slate-300 pb-1 font-[cursive] text-base text-slate-700">
                      {workspace.name}
                    </p>
                    <p className="mt-1.5 text-[11px] text-muted">Signed digitally</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-muted">Brand</p>
                    <p className="mt-3 border-b border-slate-300 pb-1 font-[cursive] text-base text-slate-700">
                      {contract?.status === "signed" ? contract.signerName ?? deal.contactName : " "}
                    </p>
                    <p className="mt-1.5 text-[11px] text-muted">
                      {contract?.status === "signed" && contract.signedAt
                        ? `Signed ${formatDate(contract.signedAt)}`
                        : contractStatus === "sent"
                          ? "Sent — awaiting signature"
                          : "Not sent"}
                    </p>
                  </div>
                </div>
                {contract?.status === "signed" ? (
                  <div className="mt-5 flex items-center gap-2 rounded-lg border border-emerald-100 bg-success-soft px-3 py-2 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Executed {formatDateTime(contract.signedAt)}
                  </div>
                ) : null}
              </article>
            </div>
          </Card>

          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle subtitle={contract?.status === "signed" ? "The signed template is locked." : "Pick the agreement that matches the deal."}>
                  Template
                </CardTitle>
              </CardHeader>
              <CardBody className="space-y-2">
                {CONTRACT_TEMPLATES.map((option) => {
                  const active = option.id === template.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={contract?.status === "signed"}
                      onClick={() => changeTemplate(option.id)}
                      className={cn(
                        "flex w-full items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-60",
                        active ? "border-accent/40 bg-accent-soft/60" : "border-line hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                          active ? "border-accent bg-accent text-white" : "border-slate-300 bg-white",
                        )}
                      >
                        {active ? <Check className="h-2.5 w-2.5" /> : null}
                      </span>
                      <span>
                        <span className={cn("block text-[13px] font-medium", active ? "text-accent" : "text-slate-800")}>{option.name}</span>
                        <span className="mt-0.5 block text-[11px] leading-4 text-muted">{option.description}</span>
                      </span>
                    </button>
                  );
                })}
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Signature</CardTitle>
              </CardHeader>
              <CardBody className="space-y-2">
                {contract?.status !== "signed" ? (
                  <>
                    <Button
                      className="w-full"
                      onClick={() => {
                        sendContract(deal.id);
                        toast({
                          title: "Contract sent",
                          description: `A mock e-sign request went to ${deal.contactEmail || deal.contactName}.`,
                        });
                      }}
                    >
                      <Send className="h-4 w-4" /> {contract?.status === "sent" ? "Resend request" : "Send for signature"}
                    </Button>
                    <Button variant="secondary" className="w-full" onClick={() => setSignOpen(true)}>
                      <PenLine className="h-4 w-4" /> Record signature
                    </Button>
                  </>
                ) : (
                  <div className="rounded-lg border border-line bg-slate-50/70 px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <FileSignature className="h-3.5 w-3.5 text-success" /> Signed by {contract.signerName}
                    </p>
                    <p className="mt-1 text-[11px] text-muted">{contract.signedAt ? formatDateTime(contract.signedAt) : ""}</p>
                  </div>
                )}
                <Button variant="ghost" className="w-full" onClick={downloadContract}>
                  <Download className="h-4 w-4" /> Download draft (.txt)
                </Button>
                <p className="px-1 pt-1 text-[11px] leading-4 text-muted">
                  Mock e-sign only — no email is sent and nothing is legally binding.
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardBody>
                <p className="text-xs font-semibold text-ink">Contract checklist</p>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-600">
                  {[
                    { label: "Deliverables agreed", done: deliverables.length > 0 },
                    { label: "Usage rights documented", done: Boolean(deal.usageRightsSummary) },
                    { label: "Exclusivity recorded", done: Boolean(deal.exclusivity) },
                    { label: "Signed by both parties", done: contract?.status === "signed" },
                  ].map((item) => (
                    <li key={item.label} className="flex items-center gap-2">
                      {item.done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <span className="h-3.5 w-3.5 rounded-full border border-slate-300" />
                      )}
                      <span className={item.done ? "" : "text-muted"}>{item.label}</span>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "invoice" ? (
        <Card>
          <CardHeader>
            <CardTitle
              subtitle="Draft, send and reconcile payments. Marking paid books revenue automatically."
              action={
                <Button size="sm" onClick={openInvoiceModal}>
                  <Plus className="h-3.5 w-3.5" /> New invoice
                </Button>
              }
            >
              Invoices
            </CardTitle>
          </CardHeader>
          {invoices.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No invoices yet"
              description="Create an invoice for the agreed fee. Sending and paid states update revenue and the pipeline."
              primary={
                <Button onClick={openInvoiceModal}>
                  <Plus className="h-4 w-4" /> Create invoice
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-line/70">
              {invoices.map((invoice) => {
                const status = effectiveInvoiceStatus(invoice);
                const total = invoice.amountMinor + invoice.taxMinor;
                return (
                  <li key={invoice.id} className="px-4 py-4 sm:px-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-ink">{invoice.number}</p>
                          <InvoiceStatusBadge status={status} />
                        </div>
                        <p className="mt-1 text-xl font-semibold tabular-nums tracking-[-0.02em]">
                          {money(total, invoice.currency)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          Issued {formatDate(invoice.issueDate)} · Due {formatDate(invoice.dueDate)}
                          {invoice.paidAt ? ` · Paid ${formatDate(invoice.paidAt)}` : ""} · {invoice.paymentMethod}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {status === "draft" ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              sendInvoice(invoice.id);
                              toast({ title: `${invoice.number} sent`, description: `Sent to ${deal.contactEmail}.` });
                            }}
                          >
                            <Send className="h-3.5 w-3.5" /> Send
                          </Button>
                        ) : null}
                        {status !== "paid" && status !== "draft" ? (
                          <Button size="sm" onClick={() => setPendingPaid(invoice)}>
                            <Wallet className="h-3.5 w-3.5" /> Mark paid
                          </Button>
                        ) : null}
                        <Button variant="ghost" size="sm" onClick={() => downloadInvoice(invoice)}>
                          <Download className="h-3.5 w-3.5" /> PDF
                        </Button>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-3 rounded-lg border border-line bg-slate-50/60 px-3 py-2.5 text-[11px]">
                      <div>
                        <p className="text-muted">Subtotal</p>
                        <p className="mt-0.5 font-medium tabular-nums text-slate-700">{money(invoice.amountMinor, invoice.currency)}</p>
                      </div>
                      <div>
                        <p className="text-muted">Tax</p>
                        <p className="mt-0.5 font-medium tabular-nums text-slate-700">{money(invoice.taxMinor, invoice.currency)}</p>
                      </div>
                      <div>
                        <p className="text-muted">Total</p>
                        <p className="mt-0.5 font-medium tabular-nums text-slate-700">{money(total, invoice.currency)}</p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      ) : null}

      {tab === "activity" ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle subtitle="Every stage move, signature and payment in one place.">Activity log</CardTitle>
              <Badge tone="neutral">{events.length} events</Badge>
            </CardHeader>
            <CardBody>
              {events.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No activity yet"
                  description="Stage changes, contract events and invoice actions appear here as you work the deal."
                />
              ) : (
                <ol>
                  {events.map((event, index) => (
                    <ActivityRow key={event.id} event={event} last={index === events.length - 1} />
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Deal timeline</CardTitle>
            </CardHeader>
            <CardBody>
              <MetaRow label="Created">{formatDate(deal.createdAt)}</MetaRow>
              <MetaRow label="Start">{formatDate(deal.startDate)}</MetaRow>
              <MetaRow label="Due">{formatDate(deal.dueDate)}</MetaRow>
              <MetaRow label="Stage">{DEAL_STAGES.find((item) => item.id === deal.stage)?.label}</MetaRow>
              <MetaRow label="Last activity">{events[0] ? formatDateTime(events[0].at) : "—"}</MetaRow>
              <Divider />
              <p className="flex items-start gap-2 text-[11px] leading-5 text-muted">
                <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Due dates drive the weekly digest and at-risk pipeline warnings.
              </p>
            </CardBody>
          </Card>
        </div>
      ) : null}

      <Modal
        open={deliverableOpen}
        onClose={() => setDeliverableOpen(false)}
        title="Add deliverable"
        description={`Track one more piece of work for ${deal.brandName}.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeliverableOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submitDeliverable}>Add deliverable</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Title" htmlFor="deliverable-title">
            <Input
              id="deliverable-title"
              value={deliverableForm.title}
              onChange={(event) => setDeliverableForm((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="e.g. 60-second integration in the desk setup video"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Due date" htmlFor="deliverable-due">
              <Input
                id="deliverable-due"
                type="date"
                value={deliverableForm.dueDate}
                onChange={(event) => setDeliverableForm((prev) => ({ ...prev, dueDate: event.target.value }))}
              />
            </Field>
            <Field label="Channel (optional)" htmlFor="deliverable-channel">
              <Select
                id="deliverable-channel"
                value={deliverableForm.channelId}
                onChange={(event) => setDeliverableForm((prev) => ({ ...prev, channelId: event.target.value }))}
              >
                <option value="">No channel</option>
                {scope.channels.map((channel) => (
                  <option key={channel.id} value={channel.id}>
                    {channel.displayName}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Link a vault asset (optional)" htmlFor="deliverable-asset" hint="Keeps the deliverable and the source file connected.">
            <Select
              id="deliverable-asset"
              value={deliverableForm.assetId}
              onChange={(event) => setDeliverableForm((prev) => ({ ...prev, assetId: event.target.value }))}
            >
              <option value="">No asset</option>
              {scope.assets
                .filter((asset) => asset.status !== "archived")
                .map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.title}
                  </option>
                ))}
            </Select>
          </Field>
          {deliverableError ? <p className="text-xs font-medium text-danger">{deliverableError}</p> : null}
        </div>
      </Modal>

      <Modal
        open={invoiceOpen}
        onClose={() => setInvoiceOpen(false)}
        title="New invoice"
        description={`Bill ${deal.brandName} for the agreed deliverables.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setInvoiceOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submitInvoice}>Create draft</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount (USD)" htmlFor="invoice-amount">
              <Input
                id="invoice-amount"
                type="number"
                min="0"
                step="0.01"
                value={invoiceForm.amount}
                onChange={(event) => setInvoiceForm((prev) => ({ ...prev, amount: event.target.value }))}
              />
            </Field>
            <Field label="Tax (USD)" htmlFor="invoice-tax">
              <Input
                id="invoice-tax"
                type="number"
                min="0"
                step="0.01"
                value={invoiceForm.tax}
                onChange={(event) => setInvoiceForm((prev) => ({ ...prev, tax: event.target.value }))}
              />
            </Field>
            <Field label="Issue date" htmlFor="invoice-issue">
              <Input
                id="invoice-issue"
                type="date"
                value={invoiceForm.issueDate}
                onChange={(event) => setInvoiceForm((prev) => ({ ...prev, issueDate: event.target.value }))}
              />
            </Field>
            <Field label="Due date" htmlFor="invoice-due">
              <Input
                id="invoice-due"
                type="date"
                value={invoiceForm.dueDate}
                onChange={(event) => setInvoiceForm((prev) => ({ ...prev, dueDate: event.target.value }))}
              />
            </Field>
          </div>
          <Field label="Payment method" htmlFor="invoice-method">
            <Select
              id="invoice-method"
              value={invoiceForm.paymentMethod}
              onChange={(event) => setInvoiceForm((prev) => ({ ...prev, paymentMethod: event.target.value }))}
            >
              {["ACH transfer", "Wire", "PayPal", "Stripe", "Check"].map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </Select>
          </Field>
          <div className="rounded-lg border border-line bg-slate-50/70 px-3 py-2.5 text-xs text-muted">
            Deal value is {money(deal.valueMinor, deal.currency)}. The invoice starts as a draft so you can review the
            number before sending.
          </div>
          {invoiceError ? <p className="text-xs font-medium text-danger">{invoiceError}</p> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingPaid)}
        onClose={() => setPendingPaid(null)}
        onConfirm={confirmPaid}
        title="Mark invoice paid?"
        description={
          pendingPaid
            ? `${pendingPaid.number} · ${money(pendingPaid.amountMinor + pendingPaid.taxMinor, deal.currency)} will be recorded as sponsorship revenue and ${deal.brandName} will move to Paid.`
            : undefined
        }
        confirmLabel="Mark paid"
      />

      <ConfirmDialog
        open={Boolean(pendingStage)}
        onClose={() => setPendingStage(null)}
        onConfirm={() => {
          if (pendingStage) {
            updateDealStage(deal.id, pendingStage as Deal["stage"]);
            toast({ title: "Stage updated", description: `${deal.brandName} is now Paid.` });
          }
          setPendingStage(null);
        }}
        title="Move to Paid without an invoice?"
        description="No invoice exists for this deal, so no revenue entry will be created. You can still issue an invoice later from the Invoices tab."
        confirmLabel="Move to Paid"
      />

      <ConfirmDialog
        open={signOpen}
        onClose={() => setSignOpen(false)}
        onConfirm={handleSign}
        title="Record signature?"
        description={`This mock flow records ${deal.contactName} as the signer for ${deal.brandName}. No email is sent and the document is not legally binding. The deal will move to Contracted.`}
        confirmLabel="Record signature"
      />
    </div>
  );
}
