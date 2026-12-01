import Link from "next/link";
import { Compass } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="surface-card max-w-md p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Compass className="h-5 w-5" />
        </div>
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">404</p>
        <h1 className="mt-1 text-xl font-semibold tracking-[-0.02em]">This page isn&apos;t in the demo</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          The route you followed doesn&apos;t exist. Head back to the command center or jump into the Vault.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Link href="/home" className={buttonClasses("primary")}>
            Back to Home
          </Link>
          <Link href="/vault" className={buttonClasses("secondary")}>
            Open Vault
          </Link>
        </div>
      </div>
    </div>
  );
}
