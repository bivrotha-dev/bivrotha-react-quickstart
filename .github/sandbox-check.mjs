#!/usr/bin/env node
// What an example's CI does against the sandbox property (DX-97). The property is a `dev` property with a low quota; its
// id and secret are the repository secrets BIVROTHA_SANDBOX_PROPERTY and BIVROTHA_SANDBOX_SECRET, and its public key
// is BIVROTHA_SANDBOX_PUBLIC_KEY (browser examples). It declares the origins the examples use: `native` and
// http://localhost:4173. A job without the secrets (a fork's pull request) skips the step instead of failing.
//
//   node .github/sandbox-check.mjs verify [--ids .sandbox-ids] [--timeout 60]
//       asks the edge, for every event id in the file, GET /v1/events/{id} until its status is `test`
//   node .github/sandbox-check.mjs browser <url> [--click <button name>]... [--ids .sandbox-ids] [--wait 20]
//       opens the page in a browser, makes every edge request a test call, presses the buttons, and records the
//       ids of the events the page sent (needs the `playwright` package and a browser)
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** The ids of the events in a request body, in order. */
export function eventIds(text) {
  return [...String(text ?? "").matchAll(/"eventId"\s*:\s*"([0-9a-fA-F-]{36})"/g)].map((m) => m[1]);
}

/**
 * Asks the edge for the fate of one event until it is `test`; resolves with the last status seen
 * ("missing" when the edge never knew the id).
 */
export async function pollStatus({
  edge,
  headers,
  id,
  timeoutMs,
  intervalMs = 2000,
  fetch = globalThis.fetch,
  sleep,
}) {
  const wait = sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const until = Date.now() + timeoutMs;
  let status = "missing";
  for (;;) {
    const res = await fetch(`${edge}/v1/events/${encodeURIComponent(id)}`, { headers });
    if (res.ok) status = (await res.json())?.event?.status ?? "missing";
    if (status === "test" || Date.now() >= until) return status;
    await wait(intervalMs);
  }
}

const arg = (args, name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};

async function verify(args) {
  const file = arg(args, "--ids", ".sandbox-ids");
  const recorded = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean) : [];
  const ids = [...new Set(recorded)];
  if (!ids.length) throw new Error(`no event id was recorded in ${file}: the example sent nothing`);
  const edge = (process.env.BIVROTHA_EDGE_URL ?? "https://edge.bivrotha.com").replace(/\/$/, "");
  const headers = {
    "X-Bivrotha-Property": process.env.BIVROTHA_SANDBOX_PROPERTY ?? "",
    "X-Bivrotha-Secret": process.env.BIVROTHA_SANDBOX_SECRET ?? "",
  };
  const timeoutMs = Number(arg(args, "--timeout", "60")) * 1000;
  let bad = 0;
  for (const id of ids) {
    const status = await pollStatus({ edge, headers, id, timeoutMs });
    console.log(`event ${id} status ${status}`);
    if (status !== "test") bad++;
  }
  return bad ? 1 : 0;
}

async function browser(args) {
  const url = args[0];
  if (!url) throw new Error("browser <url>");
  const file = arg(args, "--ids", ".sandbox-ids");
  const wait = Number(arg(args, "--wait", "20")) * 1000;
  const clicks = args.flatMap((a, i) => (a === "--click" ? [args[i + 1]] : []));
  const edge = new URL(process.env.BIVROTHA_EDGE_URL ?? "https://edge.bivrotha.com");
  const { chromium } = await import("playwright");
  const b = await chromium.launch();
  const page = await b.newPage();
  await page.route(`${edge.origin}/**`, (route) => {
    const u = new URL(route.request().url());
    u.searchParams.set("test", "1");
    return route.continue({ url: u.href });
  });
  let found = 0;
  page.on("request", (req) => {
    if (!req.url().startsWith(edge.origin)) return;
    for (const id of eventIds(req.postData())) {
      appendFileSync(file, `${id}\n`);
      found++;
    }
  });
  page.on("pageerror", (e) => console.error(`page error: ${e.message}`));
  await page.goto(url);
  for (const name of clicks) await page.getByRole("button", { name }).click();
  const until = Date.now() + wait;
  while (!found && Date.now() < until) await page.waitForTimeout(250);
  await b.close();
  console.log(`${found} event id(s) recorded`);
  return found ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, ...args] = process.argv.slice(2);
  const run = { verify, browser }[cmd];
  if (!run) {
    console.error("usage: sandbox-check.mjs verify | browser <url> [--click <name>]");
    process.exit(2);
  }
  run(args).then(
    (code) => process.exit(code),
    (e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    },
  );
}
