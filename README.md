# Creator Hub

**A free, open-source, all-in-one command center for creators.** Deals, revenue, claims, content, link cards, and donations — in one place, with no backend, no accounts, no tracking, and nothing to pay for.

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![CI](https://github.com/syedsenterprises/creator-hub/actions/workflows/ci.yml/badge.svg)

> Your data stays in your browser (`localStorage`). There is no server, no sign-in, and no analytics. Export it whenever you like — it is yours.

## What it does

- **Home** — next actions, weekly digest, and activity across every channel.
- **Analytics** — views, watch time, followers, and engagement per channel.
- **Revenue** — income by source (ads, sponsorship, membership, merch, affiliate, store), payouts, and invoices.
- **Deals** — brand pipeline from lead to paid, with deliverables, contracts, and invoices.
- **Claims** — content-ID / copyright / DMCA claims with evidence packets and deadlines.
- **Vault** — your assets, licenses, and usage rights, with expiry warnings.
- **Studio** — turn long videos, podcasts, and livestreams into clips for Shorts, TikTok, and Reels.
- **Calendar** — everything scheduled across your channels.
- **Link cards** — your public links page (`/creator`): one link per card, with click counts. Share one URL everywhere.
- **Donations** — supporters can back you through [GitHub Sponsors](https://github.com/sponsors/syedsenterprises). No fees taken by this app, ever.
- **Agent** — free, on-device helpers: draft deal replies, summarize claims, draft invoice reminders, and suggest content ideas from your top-performing work. No API key, no cloud, no cost.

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

Quality checks (CI runs all three on every push and pull request):

```bash
npx tsc --noEmit
npm run lint
```

## Deploy free

The easiest free host is Vercel:

1. Fork this repo.
2. Import it at [vercel.com/new](https://vercel.com/new) — no environment variables needed.
3. Deploy. That is it.

It also runs anywhere Node.js runs (`npm run build && npm start`).

## Demo tips

- Switch between the three seeded creator presets from the workspace switcher in the top-left of the sidebar.
- Press `⌘K` / `Ctrl+K` for the command palette.
- Use **Settings → Demo controls → Reset demo** to restore the seeded state.
- Onboarding can create a new workspace with or without a sample quarter of data.
- Export actions (CSV, evidence packet `.txt`/print, full JSON backup) run entirely in the browser.
- Your public links page lives at `/creator`. Manage the cards at **Links** in the sidebar.

## Routes

`/onboarding`, `/home`, `/analytics`, `/revenue`, `/calendar`, `/vault`, `/vault/[assetId]`, `/deals`, `/deals/[dealId]`, `/claims`, `/claims/[claimId]`, `/studio`, `/studio/[jobId]`, `/links`, `/creator`, `/agent`, `/settings`.

## Support the project

Creator Hub is free forever. If it helps you, the kindest support is a star — and if you want to fund more work on it, you can [sponsor on GitHub](https://github.com/sponsors/syedsenterprises). Sponsorship is optional and changes nothing about the app: every feature is free for everyone.

## Contributing

Contributions are welcome — bug fixes, features, docs, translations. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: keep it free (no paid services, no keys, no tracking), keep it local-first, and bump `STATE_VERSION` with a migration if you change saved state. By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Stack

Next.js (App Router) · React · TypeScript · Tailwind CSS · lucide-react · date-fns.

## License

[MIT](LICENSE) © 2026 Syed Shahed.
