"use client";

/**
 * Root error boundary (F1). Catches failures in the root layout itself,
 * where error.tsx cannot help. Same recovery: clear the local workspace
 * data and reload to the seed state.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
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
    <html lang="en">
      <body>
        <main
          style={{
            margin: "0 auto",
            display: "flex",
            minHeight: "100vh",
            maxWidth: "32rem",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "1rem",
            padding: "1.5rem",
            textAlign: "center",
            fontFamily: "sans-serif",
          }}
        >
          <h1 style={{ fontSize: "1.25rem", fontWeight: 600 }}>Something went wrong</h1>
          <p style={{ fontSize: "0.875rem", color: "#475569" }}>
            Creator Hub couldn&apos;t start. This is often caused by a damaged backup that was
            imported — resetting the demo data restores a fresh workspace.
          </p>
          <div style={{ display: "flex", gap: "0.75rem" }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                borderRadius: "0.5rem",
                background: "#0f172a",
                color: "#fff",
                padding: "0.5rem 1rem",
                fontSize: "0.875rem",
                border: "none",
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <button
              type="button"
              onClick={resetDemoData}
              style={{
                borderRadius: "0.5rem",
                border: "1px solid #cbd5e1",
                background: "#fff",
                color: "#334155",
                padding: "0.5rem 1rem",
                fontSize: "0.875rem",
                cursor: "pointer",
              }}
            >
              Reset demo data
            </button>
          </div>
          {error?.digest ? (
            <p style={{ fontSize: "0.75rem", color: "#94a3b8" }}>Error: {error.digest}</p>
          ) : null}
        </main>
      </body>
    </html>
  );
}
