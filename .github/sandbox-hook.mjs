// Preloaded with `node --import ./.github/sandbox-hook.mjs <app>` by an example's CI job (DX-97). Every request the
// process sends to the edge becomes a test call (`?test=1` and X-Bivrotha-Test: 1), and the id of every event in
// a request body is appended to .sandbox-ids (or $SANDBOX_IDS), so `sandbox-check.mjs verify` can ask the edge
// what became of them. The example itself is not changed for CI.
import { appendFileSync } from "node:fs";
import { eventIds } from "./sandbox-check.mjs";

const edge = new URL(process.env.BIVROTHA_EDGE_URL ?? "https://edge.bivrotha.com");
const file = process.env.SANDBOX_IDS ?? ".sandbox-ids";
const real = globalThis.fetch;

globalThis.fetch = async (input, init = {}) => {
  if (typeof input !== "string" && !(input instanceof URL)) return real(input, init);
  const url = new URL(input);
  if (url.origin !== edge.origin) return real(input, init);
  url.searchParams.set("test", "1");
  const headers = new Headers(init.headers);
  headers.set("X-Bivrotha-Test", "1");
  if (typeof init.body === "string")
    for (const id of eventIds(init.body)) appendFileSync(file, `${id}\n`);
  return real(url, { ...init, headers });
};
