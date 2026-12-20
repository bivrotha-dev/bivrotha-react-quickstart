// Finds the calls of the Bivrotha SDKs once for all rules. A call counts only when its callee
// resolves, through the file's imports and local aliases, to an export of an SDK package:
// `track("x")`, `bv.track("x")`, `const t = useTrack(); t("x")`, `useTrack()("x")`,
// `const { track } = useBivrotha()`, `new Bivrotha(...)`, `require("@bivrotha/node")`.
import type { Rule, Scope } from "eslint";
import type * as ES from "estree";

/** Packages whose imports are Bivrotha SDK calls. */
export const SDK_SOURCE = /^@bivrotha\/(?:sdk|node|react|next|react-native|vue|svelte)(?:\/.*)?$/;
/** The browser and mobile packages (not the server SDK, and not Next's server entry). */
export const CLIENT_SOURCE =
  /^@bivrotha\/(?:sdk|react|vue|svelte|react-native|next(?!\/server))(?:\/.*)?$/;
/** The server SDK. */
export const SERVER_SOURCE = /^@bivrotha\/node(?:\/.*)?$/;

export type SiteKind = "track" | "identify" | "alias" | "group" | "trait" | "init";

const FNS = new Set<string>(["track", "identify", "alias", "group", "trait"]);
const FACTORIES = new Set([
  "init",
  "createClient",
  "createInstance",
  "instance",
  "useBivrotha",
  "noopClient",
  "Bivrotha",
]);
/** Factories that start a client (the call the other calls must follow). */
const STARTS = new Set(["init", "createClient", "createInstance", "Bivrotha"]);

type Ref =
  | { kind: "ns"; server: boolean }
  | { kind: "client"; server: boolean; start: boolean }
  | { kind: "fn"; name: SiteKind; server: boolean }
  | { kind: "factory"; start: boolean; server: boolean }
  | { kind: "hook"; server: boolean };

export interface Site {
  node: ES.CallExpression | ES.NewExpression;
  kind: SiteKind;
  /** The call comes from the server SDK. */
  server: boolean;
  args: ES.CallExpression["arguments"];
}

const exportRef = (name: string, server: boolean): Ref | undefined => {
  if (FNS.has(name)) return { kind: "fn", name: name as SiteKind, server };
  if (name === "useTrack") return { kind: "hook", server };
  if (FACTORIES.has(name)) return { kind: "factory", start: STARTS.has(name), server };
  return undefined;
};

function member(base: Ref | undefined, prop: string | undefined): Ref | undefined {
  if (!base || prop === undefined) return undefined;
  if (base.kind === "ns") return exportRef(prop, base.server);
  if (base.kind === "client" && FNS.has(prop))
    return { kind: "fn", name: prop as SiteKind, server: base.server };
  return undefined;
}

const propName = (m: ES.MemberExpression): string | undefined => {
  if (!m.computed && m.property.type === "Identifier") return m.property.name;
  if (m.computed && m.property.type === "Literal" && typeof m.property.value === "string")
    return m.property.value;
  return undefined;
};

const unwrap = (n: ES.Node): ES.Node => {
  let cur: ES.Node = n;
  for (;;) {
    const t = cur.type as string;
    if (
      t === "ChainExpression" ||
      t === "TSAsExpression" ||
      t === "TSNonNullExpression" ||
      t === "TSSatisfiesExpression" ||
      t === "ParenthesizedExpression"
    )
      cur = (cur as unknown as { expression: ES.Node }).expression;
    else if (t === "AwaitExpression") cur = (cur as ES.AwaitExpression).argument;
    else return cur;
  }
};

function variable(scope: Scope.Scope, name: string): Scope.Variable | undefined {
  for (let s: Scope.Scope | null = scope; s; s = s.upper) {
    const v = s.set.get(name);
    if (v) return v;
  }
  return undefined;
}

const requireSource = (c: ES.CallExpression): string | undefined => {
  const [a] = c.arguments;
  return c.callee.type === "Identifier" &&
    c.callee.name === "require" &&
    a?.type === "Literal" &&
    typeof a.value === "string"
    ? a.value
    : undefined;
};

/** What an expression refers to in the SDK, when it does. */
export function resolve(node: ES.Node, scope: Scope.Scope, depth = 0): Ref | undefined {
  if (depth > 8) return undefined;
  const n = unwrap(node);
  switch (n.type) {
    case "Identifier": {
      const v = variable(scope, n.name);
      const def = v?.defs[0];
      if (!def) return undefined;
      if (def.type === "ImportBinding") {
        const decl = (def as unknown as { parent: ES.ImportDeclaration }).parent;
        const src = String(decl.source.value);
        if (!SDK_SOURCE.test(src)) return undefined;
        const server = SERVER_SOURCE.test(src);
        const spec = def.node as ES.ImportDeclaration["specifiers"][number];
        if (spec.type !== "ImportSpecifier") return { kind: "ns", server };
        const imported = spec.imported as ES.Identifier | ES.Literal;
        return exportRef(
          imported.type === "Identifier" ? imported.name : String(imported.value),
          server,
        );
      }
      if (def.type === "Variable") {
        const d = def.node as ES.VariableDeclarator;
        if (!d.init) return undefined;
        if (d.id.type === "Identifier") return resolve(d.init, scope, depth + 1);
        if (d.id.type === "ObjectPattern") {
          const local = (v: ES.Node) =>
            v.type === "Identifier"
              ? v.name
              : v.type === "AssignmentPattern" && v.left.type === "Identifier"
                ? v.left.name
                : undefined;
          const prop = d.id.properties.find(
            (p): p is ES.AssignmentProperty =>
              p.type === "Property" &&
              !p.computed &&
              p.key.type === "Identifier" &&
              local(p.value) === n.name,
          );
          return member(
            resolve(d.init, scope, depth + 1),
            (prop?.key as ES.Identifier | undefined)?.name,
          );
        }
      }
      return undefined;
    }
    case "MemberExpression":
      return member(resolve(n.object, scope, depth + 1), propName(n));
    case "CallExpression": {
      const from = requireSource(n);
      if (from !== undefined)
        return SDK_SOURCE.test(from) ? { kind: "ns", server: SERVER_SOURCE.test(from) } : undefined;
      const c = resolve(n.callee, scope, depth + 1);
      if (c?.kind === "factory") return { kind: "client", server: c.server, start: c.start };
      if (c?.kind === "hook") return { kind: "fn", name: "track", server: c.server };
      return undefined;
    }
    case "NewExpression": {
      const c = resolve(n.callee, scope, depth + 1);
      return c?.kind === "factory"
        ? { kind: "client", server: c.server, start: c.start }
        : undefined;
    }
    default:
      return undefined;
  }
}

const cache = new WeakMap<ES.Node, Site | null>();

/**
 * The SDK call at `node` (`track`, `identify`, ... or the call that starts a client), or undefined
 * for any other call. Shared by all rules: a node is resolved once.
 */
export function siteOf(
  node: ES.CallExpression | ES.NewExpression,
  scope: Scope.Scope,
): Site | undefined {
  const hit = cache.get(node);
  if (hit !== undefined) return hit ?? undefined;
  const ref = resolve(node.callee, scope);
  let site: Site | null = null;
  if (ref?.kind === "fn" && node.type === "CallExpression")
    site = { node, kind: ref.name, server: ref.server, args: node.arguments };
  else if (ref?.kind === "factory" && ref.start)
    site = { node, kind: "init", server: ref.server, args: node.arguments };
  cache.set(node, site);
  return site ?? undefined;
}

/** A rule listener that calls `visit` for each SDK call (`new Bivrotha(...)` counts as `init`). */
export function onSites(context: Rule.RuleContext, visit: (site: Site) => void): Rule.RuleListener {
  const handle = (node: Rule.Node) => {
    const site = siteOf(
      node as unknown as ES.CallExpression | ES.NewExpression,
      context.sourceCode.getScope(node),
    );
    if (site) visit(site);
  };
  return { CallExpression: handle, NewExpression: handle };
}

/** The literal text of an argument, when it is a string literal or a template without holes. */
export function stringArg(a: ES.Node | undefined): string | undefined {
  if (!a) return undefined;
  if (a.type === "Literal" && typeof a.value === "string") return a.value;
  if (a.type === "TemplateLiteral" && a.expressions.length === 0)
    return a.quasis[0]?.value.cooked ?? undefined;
  return undefined;
}

/** True when the file imports any Bivrotha SDK package (or the ones `pattern` names). */
export function importsSdk(program: ES.Program, pattern: RegExp = SDK_SOURCE): boolean {
  return program.body.some(
    (s) => s.type === "ImportDeclaration" && pattern.test(String(s.source.value)),
  );
}
