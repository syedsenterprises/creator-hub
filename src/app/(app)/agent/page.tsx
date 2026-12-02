"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  FileText,
  Handshake,
  Lightbulb,
  Mail,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, Field, Textarea } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { loadAgentSettings, type AgentSettings } from "@/lib/agent-settings";
import {
  draftDealReply,
  draftInvoiceReminder,
  suggestIdeas,
  summarizeClaim,
  type ContentIdea,
} from "@/lib/agent";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

type ToolId = "dealReply" | "claimSummary" | "invoiceReminder" | "contentIdeas";

const TOOLS: {
  id: ToolId;
  title: string;
  description: string;
  icon: typeof Handshake;
  setting: keyof AgentSettings["helpers"];
}[] = [
  {
    id: "dealReply",
    title: "Deal reply",
    description: "Draft a reply to a brand, tuned to the deal's stage and value.",
    icon: Handshake,
    setting: "dealReply",
  },
  {
    id: "claimSummary",
    title: "Claim summary",
    description: "Plain-language summary of a claim, your position, and the next step.",
    icon: ShieldAlert,
    setting: "claimSummary",
  },
  {
    id: "invoiceReminder",
    title: "Invoice reminder",
    description: "A polite nudge for an unpaid or overdue invoice.",
    icon: Mail,
    setting: "invoiceReminder",
  },
  {
    id: "contentIdeas",
    title: "Content ideas",
    description: "Ideas built from your best-performing work — no generic lists.",
    icon: Lightbulb,
    setting: "contentIdeas",
  },
];

export default function AgentPage() {
  const { scope, workspace, addIdea } = useStore();
  const [settings] = useState<AgentSettings>(() => loadAgentSettings());
  const [tool, setTool] = useState<ToolId | null>(null);
  const [entityId, setEntityId] = useState("");
  const [output, setOutput] = useState("");
  const [ideas, setIdeas] = useState<ContentIdea[]>([]);
  const [savedIdeas, setSavedIdeas] = useState<Set<string>>(new Set());

  const activeTool = TOOLS.find((item) => item.id === tool) ?? null;
  const helperEnabled = activeTool ? settings.helpers[activeTool.setting] : true;

  const entities = useMemo(() => {
    if (tool === "dealReply") {
      return scope.deals.map((deal) => ({ id: deal.id, label: `${deal.brandName} — ${deal.contactName}` }));
    }
    if (tool === "claimSummary") {
      return scope.claims.map((claim) => ({ id: claim.id, label: `${claim.claimant} — ${claim.claimType.replace(/_/g, " ")}` }));
    }
    if (tool === "invoiceReminder") {
      return scope.invoices.map((invoice) => {
        const deal = scope.deals.find((item) => item.id === invoice.dealId);
        return { id: invoice.id, label: `${invoice.number} — ${deal?.brandName ?? "Unknown deal"} (${invoice.status})` };
      });
    }
    return [];
  }, [tool, scope]);

  const selectTool = (id: ToolId) => {
    setTool(id);
    setEntityId("");
    setOutput("");
    setIdeas([]);
  };

  const generate = () => {
    if (!activeTool) return;
    if (activeTool.id === "contentIdeas") {
      const list = suggestIdeas(scope);
      setIdeas(list);
      setOutput("");
      if (list.length === 0) {
        toast({ title: "No ideas yet", description: "Publish a few pieces first — ideas come from your own performance.", variant: "warning" });
      }
      return;
    }
    if (!entityId) {
      toast({ title: "Pick one first", description: "Choose a deal, claim or invoice to draft from.", variant: "warning" });
      return;
    }
    if (activeTool.id === "dealReply") {
      const deal = scope.deals.find((item) => item.id === entityId);
      if (deal) setOutput(draftDealReply(deal, workspace));
    } else if (activeTool.id === "claimSummary") {
      const claim = scope.claims.find((item) => item.id === entityId);
      if (claim) {
        const asset = scope.assets.find((item) => item.id === claim.assetId);
        const licenses = scope.licenses.filter((item) => item.assetId === claim.assetId);
        setOutput(summarizeClaim(claim, asset, licenses));
      }
    } else if (activeTool.id === "invoiceReminder") {
      const invoice = scope.invoices.find((item) => item.id === entityId);
      const deal = invoice ? scope.deals.find((item) => item.id === invoice.dealId) : undefined;
      if (invoice && deal) setOutput(draftInvoiceReminder(invoice, deal, workspace));
    }
    setIdeas([]);
  };

  const copyOutput = async () => {
    try {
      await navigator.clipboard.writeText(output);
      toast({ title: "Copied", description: "Draft is on your clipboard — edit it before sending." });
    } catch {
      toast({ title: "Copy failed", description: "Select the text and copy it manually.", variant: "warning" });
    }
  };

  const saveIdea = (idea: ContentIdea) => {
    addIdea(idea.title, `${idea.notes}\n\nWhy: ${idea.reason}`, idea.format);
    setSavedIdeas((prev) => new Set(prev).add(idea.title));
    toast({ title: "Saved to Ideas", description: idea.title });
  };

  return (
    <div className="page-wrap">
      <PageHeader
        title="Agent"
        subtitle="Free, on-device helpers. They read your workspace data and draft text for you — nothing is sent anywhere, no key needed."
        eyebrow="Create"
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TOOLS.map((item) => {
          const Icon = item.icon;
          const enabled = settings.helpers[item.setting];
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTool(item.id)}
              className={cn(
                "rounded-2xl border bg-white p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,.04)] transition",
                active ? "border-accent ring-2 ring-accent/20" : "border-line hover:border-slate-300",
                !enabled && "opacity-70",
              )}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <Icon className="h-4 w-4" />
              </span>
              <span className="mt-3 flex items-center gap-2 text-sm font-semibold text-ink">
                {item.title}
                {!enabled ? <Badge tone="neutral">Off</Badge> : null}
              </span>
              <span className="mt-1 block text-xs leading-5 text-muted">{item.description}</span>
            </button>
          );
        })}
      </div>

      {activeTool ? (
        <Card className="mt-5">
          <CardHeader>
            <CardTitle
              subtitle={
                helperEnabled
                  ? "Drafts are generated locally from your data. Edit before you send — the agent never sends anything."
                  : "This helper is turned off. Enable it in Settings → Agent options to use it."
              }
            >
              {activeTool.title}
            </CardTitle>
            {helperEnabled ? null : (
              <Link href="/settings">
                <Button size="sm" variant="secondary">
                  Open settings
                </Button>
              </Link>
            )}
          </CardHeader>
          <CardBody className="space-y-4">
            {activeTool.id === "contentIdeas" ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={generate} disabled={!helperEnabled}>
                  <Sparkles className="h-4 w-4" /> Generate ideas
                </Button>
                <p className="text-[11px] text-muted">Built from your published assets and top channel.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Field
                  label={activeTool.id === "dealReply" ? "Deal" : activeTool.id === "claimSummary" ? "Claim" : "Invoice"}
                  htmlFor="agent-entity"
                  className="min-w-0 flex-1"
                >
                  <Select
                    id="agent-entity"
                    value={entityId}
                    onChange={(event) => setEntityId(event.target.value)}
                    disabled={!helperEnabled}
                  >
                    <option value="">Choose…</option>
                    {entities.map((entity) => (
                      <option key={entity.id} value={entity.id}>
                        {entity.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Button onClick={generate} disabled={!helperEnabled || entities.length === 0}>
                  <Sparkles className="h-4 w-4" /> Generate draft
                </Button>
              </div>
            )}

            {entities.length === 0 && activeTool.id !== "contentIdeas" ? (
              <EmptyState
                icon={FileText}
                title="Nothing to draft from yet"
                description="This workspace has no deals, claims or invoices for this helper. Add one and come back."
              />
            ) : null}

            {output ? (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold text-ink">Draft</p>
                  <Button variant="secondary" size="sm" onClick={copyOutput}>
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </Button>
                </div>
                <Textarea value={output} onChange={(event) => setOutput(event.target.value)} rows={14} className="font-mono text-xs leading-5" />
                <p className="mt-2 text-[11px] text-muted">
                  You can edit the draft above before copying. The agent never sends anything on your behalf.
                </p>
              </div>
            ) : null}

            {ideas.length > 0 ? (
              <ul className="space-y-3">
                {ideas.map((idea) => (
                  <li key={idea.title} className="rounded-xl border border-line bg-slate-50/60 p-3.5">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                      {idea.title}
                      <Badge tone="accent">{idea.format}</Badge>
                    </p>
                    <p className="mt-1 text-xs leading-5 text-muted">{idea.notes}</p>
                    <p className="mt-1 text-[11px] text-muted">Why: {idea.reason}</p>
                    <div className="mt-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={savedIdeas.has(idea.title)}
                        onClick={() => saveIdea(idea)}
                      >
                        {savedIdeas.has(idea.title) ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Saved
                          </>
                        ) : (
                          "Save to Ideas"
                        )}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </CardBody>
        </Card>
      ) : (
        <p className="mt-5 text-sm text-muted">Pick a helper above to start.</p>
      )}
    </div>
  );
}
