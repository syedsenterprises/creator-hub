"use client";

import { useEffect } from "react";

/**
 * Route error boundary (F1). If a page crashes — e.g. because bad data
 * slipped into the workspace — the user gets a recovery path instead of a
 * blank page: reset the local demo data and start from the seed workspace.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const resetDemoData = () => {
    try {
      window.localStorage.removeItem("creator-hub-demo:v1");
      window.localStorage.removeItem("creator-hub-agent:v1");
    } catch {
      // Storage may be unavailable; reloading still recovers to the seed.
    }
    window.location.href = "/";
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-slate-600">
        This page couldn&apos;t load. It&apos;s often caused by a damaged backup that was
        imported — your data is stored only in this browser, so resetting it
        restores a fresh workspace.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
        >
          Try again
        </button>
        <button
          type="button"
          onClick={resetDemoData}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
        >
          Reset demo data
        </button>
      </div>
    </main>
  );
}
