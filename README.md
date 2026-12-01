# Creator Hub — draft v1

A polished, self-contained demo of a creator business command center. All data is mocked and persisted in the browser (`localStorage`); there is no backend, authentication, or real platform integration.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
```

Production build:

```bash
npm run build
npm start          # http://localhost:3000
```

Quality checks:

```bash
npx tsc --noEmit
npm run lint
```

## Demo tips

- Switch between the three seeded creator presets from the workspace switcher in the top-left of the sidebar.
- Press `⌘K` / `Ctrl+K` for the command palette.
- Use **Settings → Demo controls → Reset demo** to restore the seeded state.
- Onboarding can create a new workspace with or without a sample quarter of data.
- Export actions (CSV, evidence packet `.txt`/print) run entirely in the browser.

## Routes

`/onboarding`, `/home`, `/analytics`, `/revenue`, `/calendar`, `/vault`, `/vault/[assetId]`, `/deals`, `/deals/[dealId]`, `/claims`, `/claims/[claimId]`, `/studio`, `/studio/[jobId]`, `/settings`.

## Stack

Next.js (App Router) · React · TypeScript · Tailwind CSS · lucide-react · date-fns.
