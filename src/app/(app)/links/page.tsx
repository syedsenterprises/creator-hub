"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Link2,
  MousePointerClick,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Field, Textarea } from "@/components/ui/input";
import { Modal, ConfirmDialog } from "@/components/ui/dialog";
import { PlatformMark } from "@/components/platform";
import { useStore } from "@/lib/store";
import { PLATFORMS } from "@/lib/domain";
import { toast } from "@/components/ui/toast";
import type { LinkCard, Platform } from "@/lib/types";

interface LinkForm {
  title: string;
  url: string;
  description: string;
  platform: Platform;
}

const EMPTY_FORM: LinkForm = { title: "", url: "", description: "", platform: "other" };

function publicPageUrl(): string {
  if (typeof window === "undefined") return "/creator";
  return `${window.location.origin}/creator`;
}

export default function LinksPage() {
  const { scope, addLink, updateLink, deleteLink, moveLink } = useStore();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LinkCard | null>(null);
  const [form, setForm] = useState<LinkForm>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<LinkCard | null>(null);

  const links = scope.links;
  const visibleCount = links.filter((link) => link.visible).length;
  const totalClicks = links.reduce((sum, link) => sum + link.clickCount, 0);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (link: LinkCard) => {
    setEditing(link);
    setForm({
      title: link.title,
      url: link.url,
      description: link.description,
      platform: link.platform,
    });
    setFormError("");
    setFormOpen(true);
  };

  const submitForm = () => {
    if (form.title.trim().length < 2) {
      setFormError("Give the card a title of at least two characters.");
      return;
    }
    const url = form.url.trim();
    if (!/^https?:\/\/.+/.test(url)) {
      setFormError("Link needs a full URL starting with http:// or https://");
      return;
    }
    if (editing) {
      updateLink(editing.id, {
        title: form.title.trim(),
        url,
        description: form.description.trim(),
        platform: form.platform,
      });
      toast({ title: "Link card updated", description: form.title.trim() });
    } else {
      addLink({
        title: form.title.trim(),
        url,
        description: form.description.trim(),
        platform: form.platform,
      });
      toast({ title: "Link card added", description: "It shows on your public page right away." });
    }
    setFormOpen(false);
  };

  const copyPublicLink = async () => {
    const url = publicPageUrl();
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: "Public link copied", description: url });
    } catch {
      toast({ title: "Copy failed", description: url, variant: "warning" });
    }
  };

  return (
    <div className="page-wrap">
      <PageHeader
        title="Link cards"
        subtitle="One card per link. Your public page at /creator shows the visible cards in this order — share one URL everywhere."
        eyebrow="Create"
        actions={
          <>
            <Button variant="secondary" onClick={copyPublicLink}>
              <Copy className="h-4 w-4" /> Copy public link
            </Button>
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" /> Add link card
            </Button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          { label: "Cards", value: String(links.length) },
          { label: "Visible on public page", value: String(visibleCount) },
          { label: "Total clicks", value: String(totalClicks) },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardBody className="py-3.5">
              <p className="text-xl font-semibold tracking-[-0.02em] text-ink">{stat.value}</p>
              <p className="mt-0.5 text-[11px] text-muted">{stat.label}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      {links.length === 0 ? (
        <EmptyState
          icon={Link2}
          title="No link cards yet"
          description="Add your first card — your channel, your newsletter, your store. It appears on your public page instantly."
          primary={
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" /> Add link card
            </Button>
          }
        />
      ) : (
        <Card>
          <ul className="divide-y divide-line/70">
            {links.map((link, index) => (
              <li key={link.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
                <PlatformMark platform={link.platform} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                    {link.title}
                    {link.visible ? (
                      <Badge tone="success" dot>
                        Visible
                      </Badge>
                    ) : (
                      <Badge tone="neutral" dot>
                        Hidden
                      </Badge>
                    )}
                  </p>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-accent hover:underline"
                  >
                    {link.url} <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                  {link.description ? (
                    <p className="mt-0.5 truncate text-[11px] text-muted">{link.description}</p>
                  ) : null}
                </div>
                <p className="flex items-center gap-1 text-[11px] text-muted">
                  <MousePointerClick className="h-3.5 w-3.5" />
                  {link.clickCount} {link.clickCount === 1 ? "click" : "clicks"}
                </p>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Move up"
                    disabled={index === 0}
                    onClick={() => moveLink(link.id, "up")}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Move down"
                    disabled={index === links.length - 1}
                    onClick={() => moveLink(link.id, "down")}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={link.visible ? "Hide from public page" : "Show on public page"}
                    onClick={() => updateLink(link.id, { visible: !link.visible })}
                  >
                    {link.visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </Button>
                  <Button variant="ghost" size="sm" aria-label="Edit link card" onClick={() => openEdit(link)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Delete link card"
                    onClick={() => setDeleteTarget(link)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="mt-4 text-[11px] leading-5 text-muted">
        Your public page is <span className="font-medium text-slate-600">/creator</span> — it renders the
        visible cards from this workspace, in this order. Click counts are stored in this browser only;
        nothing is tracked or sent anywhere.
      </p>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit link card" : "Add link card"}
        description="Cards appear on your public page in the order shown here."
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submitForm}>{editing ? "Save changes" : "Add card"}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Title" htmlFor="link-title">
            <Input
              id="link-title"
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="Latest video"
            />
          </Field>
          <Field label="URL" htmlFor="link-url">
            <Input
              id="link-url"
              value={form.url}
              onChange={(event) => setForm((prev) => ({ ...prev, url: event.target.value }))}
              placeholder="https://www.youtube.com/@yourchannel"
              inputMode="url"
            />
          </Field>
          <Field label="Description (optional)" htmlFor="link-description">
            <Textarea
              id="link-description"
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
              placeholder="A short line shown under the title"
              rows={2}
            />
          </Field>
          <Field label="Platform" htmlFor="link-platform">
            <Select
              id="link-platform"
              value={form.platform}
              onChange={(event) => setForm((prev) => ({ ...prev, platform: event.target.value as Platform }))}
            >
              {(Object.keys(PLATFORMS) as Platform[]).map((platform) => (
                <option key={platform} value={platform}>
                  {PLATFORMS[platform].label}
                </option>
              ))}
            </Select>
          </Field>
          {formError ? <p className="text-xs font-medium text-danger">{formError}</p> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteLink(deleteTarget.id);
          toast({ title: "Link card deleted", description: deleteTarget.title, variant: "warning" });
          setDeleteTarget(null);
        }}
        title="Delete this link card?"
        description={
          deleteTarget ? `"${deleteTarget.title}" will be removed from your public page. This cannot be undone.` : undefined
        }
        confirmLabel="Delete"
        tone="danger"
      />
    </div>
  );
}
