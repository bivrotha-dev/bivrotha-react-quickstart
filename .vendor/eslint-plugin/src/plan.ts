// The tracking plan as the rules use it: for each event, the properties it allows and their types.
// Source: a directory of *.schema.json files (loaded with the loader of `bivrotha generate`) or the
// events file `bivrotha generate --format ts-augment` writes.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { type JsonSchema, loadSchemaDir, type PlanIo } from "@bivrotha/sdk/codegen";

export type Kind = "string" | "number" | "integer" | "boolean" | "array" | "object" | "any";

export interface PropSpec {
  kinds: Kind[];
  /** Allowed literal values, when the schema lists them. */
  values?: (string | number)[];
}

export interface EventSpec {
  /** Properties not listed are allowed (`additionalProperties: true`, or `Record<string, unknown>`). */
  open: boolean;
  props: Map<string, PropSpec>;
}

export type Plan = Map<string, EventSpec>;

const nodeIo: PlanIo = {
  readdir: (d) => readdirSync(d),
  isDir: (p) => statSync(p).isDirectory(),
  read: (p) => readFileSync(p, "utf8"),
};

const KINDS = new Set(["string", "number", "integer", "boolean", "array", "object"]);

function propOf(s: JsonSchema): PropSpec {
  const kinds: Kind[] = KINDS.has(s.type ?? "") ? [s.type as Kind] : ["any"];
  return s.enum?.length ? { kinds, values: s.enum } : { kinds };
}

/** The plan of a list of event schemas; a later schema with the same title wins. */
export function planFromSchemas(schemas: JsonSchema[]): Plan {
  const plan: Plan = new Map();
  for (const s of schemas) {
    if (!s.title) continue;
    const props = new Map<string, PropSpec>();
    for (const [k, v] of Object.entries(s.properties ?? {})) props.set(k, propOf(v));
    plan.set(s.title, { open: s.additionalProperties === true, props });
  }
  return plan;
}

const unq = (k: string) => (k.startsWith('"') ? (JSON.parse(k) as string) : k);

function kindsOfType(t: string): PropSpec {
  const parts = t.split("|").map((p) => p.trim());
  const lits = parts.filter((p) => /^(".*"|-?\d+(\.\d+)?)$/.test(p));
  if (lits.length === parts.length)
    return {
      kinds: [typeof JSON.parse(lits[0] ?? '""') === "number" ? "number" : "string"],
      values: lits.map((p) => JSON.parse(p) as string | number),
    };
  if (t === "string") return { kinds: ["string"] };
  if (t === "number") return { kinds: ["number"] };
  if (t === "boolean") return { kinds: ["boolean"] };
  if (t.startsWith("Array<") || t.endsWith("[]")) return { kinds: ["array"] };
  if (t.startsWith("{") || t.startsWith("Record<")) return { kinds: ["object"] };
  return { kinds: ["any"] };
}

/**
 * The plan in an events file written by `bivrotha generate --format ts-augment` (the `Events` type
 * alias). Only the shape that generator writes is read: events at two spaces, their properties at four.
 */
export function planFromEventsFile(text: string): Plan {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^export type Events\s*=\s*\{\s*$/.test(l));
  if (start < 0)
    throw new Error("not a generated events file: no `export type Events = {` (bivrotha generate)");
  const plan: Plan = new Map();
  let cur: EventSpec | undefined;
  for (const line of lines.slice(start + 1)) {
    if (/^\};?\s*$/.test(line)) break;
    const ev = /^ {2}("(?:[^"\\]|\\.)*"|[A-Za-z_$][\w$]*)\??: (.*)$/.exec(line);
    if (ev) {
      const name = unq(ev[1] ?? "");
      const rest = (ev[2] ?? "").trim();
      cur = { open: rest.startsWith("Record<"), props: new Map() };
      plan.set(name, cur);
      continue;
    }
    if (!cur) continue;
    if (/^ {4}\[key: string\]: unknown;$/.test(line)) cur.open = true;
    const p = /^ {4}("(?:[^"\\]|\\.)*"|[A-Za-z_$][\w$]*)(\?)?: (.*?);?$/.exec(line);
    if (p) cur.props.set(unq(p[1] ?? ""), kindsOfType((p[3] ?? "").trim()));
  }
  return plan;
}

export interface PlanOptions {
  /** Directory of `*.schema.json` files. */
  schemas?: string | undefined;
  /** A generated events file. */
  plan?: string | undefined;
}

const cache = new Map<string, { at: number; stamp: string; plan: Plan }>();
const RECHECK_MS = 1000;

const stampOf = (path: string, dir: boolean): string => {
  if (!dir) return String(statSync(path).mtimeMs);
  return readdirSync(path)
    .filter((f) => f.endsWith(".schema.json"))
    .sort()
    .map((f) => `${f}:${statSync(`${path}/${f}`).mtimeMs}`)
    .join("|");
};

/** The plan named by the options, loaded once per lint run and again when its files change. */
export function loadPlan(o: PlanOptions, cwd: string): Plan | undefined {
  const path = o.schemas ? resolve(cwd, o.schemas) : o.plan ? resolve(cwd, o.plan) : undefined;
  if (!path) return undefined;
  const hit = cache.get(path);
  const now = Date.now();
  if (hit && now - hit.at < RECHECK_MS) return hit.plan;
  const dir = !!o.schemas;
  const stamp = stampOf(path, dir);
  if (hit && hit.stamp === stamp) {
    hit.at = now;
    return hit.plan;
  }
  const plan = dir
    ? planFromSchemas(loadSchemaDir(path, nodeIo))
    : planFromEventsFile(readFileSync(path, "utf8"));
  cache.set(path, { at: now, stamp, plan });
  return plan;
}

/**
 * Where a project usually keeps its plan, for a rule given no option: a `schemas` directory of
 * `*.schema.json` files, else a generated events file.
 */
export function discoverPlan(cwd: string): PlanOptions | undefined {
  const dir = resolve(cwd, "schemas");
  try {
    if (statSync(dir).isDirectory() && readdirSync(dir).some((f) => f.endsWith(".schema.json")))
      return { schemas: dir };
  } catch {
    // no schemas directory
  }
  for (const f of [
    "bivrotha-events.d.ts",
    "src/bivrotha-events.d.ts",
    "src/types/bivrotha-events.d.ts",
    "types/bivrotha-events.d.ts",
  ]) {
    const p = resolve(cwd, f);
    if (existsSync(p) && /export type Events\s*=/.test(readFileSync(p, "utf8"))) return { plan: p };
  }
  return undefined;
}

/** Forgets loaded plans (for tests). */
export const clearPlanCache = (): void => cache.clear();
