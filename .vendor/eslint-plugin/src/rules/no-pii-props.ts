import type { Rule } from "eslint";
import type * as ES from "estree";
import { onSites, stringArg } from "../calls";

export interface NoPiiOptions {
  /** More property names to refuse. */
  keys?: string[];
  /** Property names to allow, removed from the list. */
  allow?: string[];
}

const DEFAULT_KEYS = [
  "email",
  "phone",
  "phone_number",
  "first_name",
  "last_name",
  "full_name",
  "address",
  "ip",
  "ssn",
  "dob",
];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** `phoneNumber`, `phone_number` and `Phone-Number` are one name. */
const norm = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, "");

const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Report personal data (email, phone, name, address, ...) in the properties of browser and mobile track() calls",
      url: "https://bivrotha.com/docs/lint#no-pii-props",
    },
    schema: [
      {
        type: "object",
        properties: {
          keys: { type: "array", items: { type: "string" } },
          allow: { type: "array", items: { type: "string" } },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      key: 'Property "{{key}}" looks like personal data. Event properties are stored with the event; send contact fields once with identify() (they are hashed there) and keep them out of track().',
      email:
        "This value looks like an email address. Send it once with identify() (it is hashed there) and keep it out of event properties.",
    },
  },
  create(context) {
    const o = (context.options[0] ?? {}) as NoPiiOptions;
    const allow = new Set((o.allow ?? []).map(norm));
    const bad = new Set([...DEFAULT_KEYS, ...(o.keys ?? [])].map(norm));
    for (const a of allow) bad.delete(a);

    const walk = (obj: ES.ObjectExpression, depth: number) => {
      for (const p of obj.properties) {
        if (p.type !== "Property") continue;
        const key = p.computed
          ? undefined
          : p.key.type === "Identifier"
            ? p.key.name
            : p.key.type === "Literal"
              ? String(p.key.value)
              : undefined;
        if (key !== undefined && bad.has(norm(key)))
          context.report({ node: p.key, messageId: "key", data: { key } });
        else {
          const s = stringArg(p.value);
          if (s !== undefined && EMAIL.test(s.trim()))
            context.report({ node: p.value, messageId: "email" });
        }
        if (p.value.type === "ObjectExpression" && depth < 4) walk(p.value, depth + 1);
      }
    };

    return onSites(context, (site) => {
      // the server SDK is where contact data legitimately goes (hashed on the way in)
      if (site.kind !== "track" || site.server) return;
      const props = site.args[1];
      if (props?.type === "ObjectExpression") walk(props, 0);
    });
  },
};

export default rule;
