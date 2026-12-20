import type { Rule } from "eslint";
import type * as ES from "estree";
import { onSites, stringArg } from "../calls";
import {
  discoverPlan,
  type EventSpec,
  type Kind,
  loadPlan,
  type Plan,
  type PropSpec,
} from "../plan";

export interface KnownEventOptions {
  /** Directory of `*.schema.json` files (the tracking plan). */
  schemas?: string;
  /** Or the events file `bivrotha generate --format ts-augment` writes. */
  plan?: string;
}

interface Lit {
  kind: Kind | "null";
  value?: string | number;
}

/** What an expression is when it is a literal; undefined when only running the code would tell. */
function literal(n: ES.Node | undefined): Lit | undefined {
  if (!n) return undefined;
  if (n.type === "Literal") {
    if (typeof n.value === "string") return { kind: "string", value: n.value };
    if (typeof n.value === "number")
      return { kind: Number.isInteger(n.value) ? "integer" : "number", value: n.value };
    if (typeof n.value === "boolean") return { kind: "boolean" };
    if (n.value === null && !("regex" in n)) return { kind: "null" };
    return undefined;
  }
  const s = stringArg(n);
  if (s !== undefined) return { kind: "string", value: s };
  if (n.type === "UnaryExpression" && n.operator === "-" && n.argument.type === "Literal") {
    const v = n.argument.value;
    if (typeof v === "number")
      return { kind: Number.isInteger(v) ? "integer" : "number", value: -v };
  }
  if (n.type === "ArrayExpression") return { kind: "array" };
  if (n.type === "ObjectExpression") return { kind: "object" };
  return undefined;
}

function fits(spec: PropSpec, l: Lit): boolean {
  if (spec.kinds.includes("any")) return true;
  const kindOk = spec.kinds.some((k) =>
    l.kind === "integer" ? k === "integer" || k === "number" : k === l.kind,
  );
  if (!kindOk) return false;
  return !spec.values || l.value === undefined || spec.values.includes(l.value);
}

const describe = (spec: PropSpec): string =>
  spec.values
    ? spec.values.map((v) => JSON.stringify(v)).join(" | ")
    : spec.kinds.length === 1 && spec.kinds[0] === "any"
      ? "any"
      : spec.kinds.join(" | ");

const keyOf = (p: ES.Property): string | undefined => {
  if (p.computed) return undefined;
  if (p.key.type === "Identifier") return p.key.name;
  if (p.key.type === "Literal") return String(p.key.value);
  return undefined;
};

function checkProps(
  context: Rule.RuleContext,
  event: string,
  spec: EventSpec,
  props: ES.ObjectExpression,
): void {
  for (const p of props.properties) {
    if (p.type !== "Property") continue; // a spread: its keys are not known
    const key = keyOf(p);
    if (key === undefined) continue;
    const want = spec.props.get(key);
    if (!want) {
      if (!spec.open)
        context.report({ node: p.key, messageId: "unknownProp", data: { key, event } });
      continue;
    }
    const lit = literal(p.value);
    if (lit && !fits(want, lit))
      context.report({
        node: p.value,
        messageId: "wrongType",
        data: {
          key,
          event,
          expected: describe(want),
          actual: lit.value !== undefined ? JSON.stringify(lit.value) : lit.kind,
        },
      });
  }
}

const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Report track() calls with an event or property that is not in the tracking plan, or a literal of the wrong type",
      url: "https://bivrotha.com/docs/lint#known-event",
    },
    schema: [
      {
        type: "object",
        properties: { schemas: { type: "string" }, plan: { type: "string" } },
        additionalProperties: false,
      },
    ],
    messages: {
      unknownEvent:
        'Event "{{event}}" is not in the tracking plan, so the service would quarantine it. Add a schema or fix the name.',
      unknownProp:
        'Property "{{key}}" is not in the schema of "{{event}}". Add it to the schema or remove it.',
      wrongType:
        'Property "{{key}}" of "{{event}}" is {{expected}} in the tracking plan, not {{actual}}.',
      badPlan: "bivrotha/known-event cannot load the tracking plan: {{message}}",
    },
  },
  create(context) {
    // with no option the rule looks where projects keep the plan; with no plan it has nothing to check
    const o = context.options[0]
      ? (context.options[0] as KnownEventOptions)
      : discoverPlan(context.cwd);
    if (!o) return {};
    let plan: Plan | undefined;
    try {
      plan = loadPlan(o, context.cwd);
    } catch (e) {
      context.report({
        loc: { line: 1, column: 0 },
        messageId: "badPlan",
        data: { message: e instanceof Error ? e.message : String(e) },
      });
    }
    if (!plan) return {};
    return onSites(context, (site) => {
      if (site.kind !== "track") return;
      const [nameArg, propsArg] = site.args;
      const event = stringArg(nameArg);
      if (event === undefined || !nameArg) return;
      const spec = plan.get(event);
      if (!spec) {
        context.report({ node: nameArg, messageId: "unknownEvent", data: { event } });
        return;
      }
      if (propsArg?.type === "ObjectExpression") checkProps(context, event, spec, propsArg);
    });
  },
};

export default rule;
