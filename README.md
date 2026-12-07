# Bivrotha React quickstart

A Vite + React app that collects analytics with the Bivrotha browser SDK only after the visitor accepts a consent banner.

## What it shows

1. **Consent first.** `src/consent.ts` is the consent gate passed to `init`. The SDK is fail-closed: until it reports `granted`, nothing is stored or sent. Declining or withdrawing switches it off again.
2. **Track.** `page_view` on load (buffered in memory until the banner is answered), `cta_clicked` on the button.
3. **Identify.** `identify({ accountId: "user_123" })`.

## Run

```sh
cp .env.example .env   # set your public property key
npm install
npm run dev            # http://localhost:5173
```

## Environment

| Variable | Meaning |
| --- | --- |
| `VITE_BIVROTHA_PROPERTY_KEY` | Public property key |

The SDK is not on npm yet, so `package.json` installs it from GitHub (`github:bivrotha/bivrotha-js`). Switch to `"@bivrotha/sdk": "^0.1.0"` once published. `src/bivrotha-sdk.d.ts` holds types until the SDK ships its own.
