"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastVariant = "success" | "info" | "warning" | "danger";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
}

let notify: ((options: ToastOptions) => void) | null = null;

export function toast(options: ToastOptions) {
  notify?.(options);
}

const icons = {
  success: CheckCircle2,
  info: Info,
  warning: AlertTriangle,
  danger: XCircle,
};

const tones = {
  success: "text-success bg-success-soft border-emerald-100",
  info: "text-info bg-info-soft border-sky-100",
  warning: "text-warning bg-warning-soft border-amber-100",
  danger: "text-danger bg-danger-soft border-red-100",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    notify = (options) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-3), { id, variant: "success", ...options }]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    };
    return () => {
      notify = null;
    };
  }, []);

  return (
    <>
      {children}
      {mounted
        ? createPortal(
            <div
              className="pointer-events-none fixed bottom-20 right-3 z-[100] flex w-[calc(100%-1.5rem)] max-w-sm flex-col gap-2 sm:bottom-4 sm:right-4"
              role="status"
              aria-live="polite"
            >
              {items.map((item) => {
                const Icon = icons[item.variant];
                return (
                  <div
                    key={item.id}
                    className="pointer-events-auto flex animate-toastIn items-start gap-3 rounded-xl border border-line bg-white p-3.5 shadow-pop"
                  >
                    <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border", tones[item.variant])}>
                      <Icon className="h-4 w-4" aria-hidden />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold leading-5 text-ink">{item.title}</p>
                      {item.description ? (
                        <p className="mt-0.5 text-xs leading-5 text-muted">{item.description}</p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      aria-label="Dismiss notification"
                      onClick={() => setItems((prev) => prev.filter((entry) => entry.id !== item.id))}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
