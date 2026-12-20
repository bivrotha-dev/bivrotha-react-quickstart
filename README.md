# Bivrotha React quickstart

A Vite + React app that collects analytics with the Bivrotha browser SDK only after the visitor accepts a consent banner.

## What it shows

1. **Consent first.** `src/consent.ts` is the consent gate passed to `init`. The SDK is fail-closed: until it reports `granted`, nothing is stored or sent. Declining or withdrawing switches it off again.
2. **Track.** `page_view` on load and on every route change (`src/PageViews.tsx`, a `useLocation` effect with react-router), `cta_clicked` on the button; both wait in memory until the banner is answered.
3. **Identify.** `identify({ accountId: "user_123" })`.
4. **A provider and typed events.** `BivrothaProvider` from `@bivrotha/react` shares the instance with hooks; `npm run generate` writes `src/bivrotha-events.d.ts` from `schemas/`, so `track("page_vew", {})` does not compile.

## Run

```sh
cp .env.example .env   # set your public property key
npm install
npm run dev            # http://localhost:5173
```

## Environment

| Variable | Meaning |
| --- | --- |
| `VITE_BIVROTHA_PROPERTY_KEY` | Public property key (`bvp_...`); a `bvk_` secret here is refused by the SDK |

## Build and lint checks

`vite.config.ts` uses [`@bivrotha/vite`](https://bivrotha.com/docs/lint): the build fails on a `track()` call that is not in `schemas/` (the tracking plan), fails if a `bvk_` secret reaches the bundle, and writes `dist/bivrotha-csp.json` with the Content-Security-Policy directives this page needs. `npm run lint` runs [`@bivrotha/eslint-plugin`](https://bivrotha.com/docs/lint) with the same plan.
