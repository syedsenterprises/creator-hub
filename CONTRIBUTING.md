# Contributing to Creator Hub

Thanks for helping make Creator Hub better. It is a free, open-source creator business command center — no paid services, no accounts, no tracking. Everything runs in the browser; all data stays local unless you export it yourself.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
```

Quality checks (CI runs all three on every push and pull request):

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## How to contribute

1. **Find or file an issue** — bugs and feature ideas go in GitHub Issues. Check existing issues first so work isn't duplicated.
2. **Fork, branch, build** — branch from `main` with a descriptive name (`feature/link-cards`, `fix/claim-deadline`). Keep changes focused: one feature or fix per pull request.
3. **Match the existing patterns** — TypeScript, Tailwind, `lucide-react` icons, the `useStore()` data layer in `src/lib/store.tsx`. New data belongs in `src/lib/types.ts` with seed data in `src/lib/seed.ts`.
4. **Keep it free** — do not add paid services, API keys, secrets, analytics, or tracking. Features that need a third-party service must work without it and must never require payment. If a feature needs a key, it must be the user's own key, entered by them, never baked into the repo.
5. **Keep it local-first** — no backend, no auth, no database. Persistence is `localStorage` plus export/import. If you change `AppState`, bump `STATE_VERSION` in `src/lib/seed.ts` and migrate the old version in `loadState()` instead of discarding saved data.
6. **Test what you touch** — there is no test suite yet; at minimum verify `tsc`, `lint`, and `build` pass, and click through the pages you changed.

## Pull requests

- Fill in the pull request template: what changed, why, and how you tested it.
- Keep the diff reviewable. A large change is easier to land as a few small PRs.
- Be kind in review. We follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## What we won't accept

- Paid integrations, paywalled features, or anything that phones home.
- Credentials, API keys, tokens, or secrets of any kind.
- Changes that silently wipe user data (see the `STATE_VERSION` rule above).
- Sample media that isn't freely licensed — the demo clip and placeholders must stay free to redistribute.

## Questions?

Open an issue with the `question` label, or ask in the repo Discussions.
