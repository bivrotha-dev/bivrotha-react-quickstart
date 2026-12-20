import type { Rule } from "eslint";
import type * as ES from "estree";
import { importsSdk, onSites, type Site } from "../calls";

export interface InitBeforeTrackOptions {
  /** Path (suffix) of the file that calls init; track calls at module scope elsewhere are reported. */
  entry?: string;
}

const FN = /^(?:FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;

/** The function a node is in, or the Program. */
function scopeOwner(node: Rule.Node): Rule.Node {
  let cur: Rule.Node | null = node.parent;
  while (cur) {
    if (FN.test(cur.type) || cur.type === "Program") return cur;
    cur = cur.parent;
  }
  return node;
}

const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Report track() and identify() calls that run before the SDK is initialised",
      url: "https://bivrotha.com/docs/lint#init-before-track",
    },
    schema: [
      {
        type: "object",
        properties: { entry: { type: "string" } },
        additionalProperties: false,
      },
    ],
    messages: {
      before:
        "{{kind}}() is called before init() in this {{where}}. Calls made before init are dropped; move init() first.",
      moduleScope:
        "{{kind}}() runs when this module is imported, which can be before init() in {{entry}}. Call it from an event handler or an effect.",
    },
  },
  create(context) {
    const o = (context.options[0] ?? {}) as InitBeforeTrackOptions;
    const program = context.sourceCode.ast as ES.Program;
    const entry = o.entry?.replace(/\\/g, "/");
    const file = context.filename.replace(/\\/g, "/");
    const isEntry = !!entry && file.endsWith(entry.replace(/^\.\//, ""));
    const knowsInit =
      importsSdk(
        program,
        /^@bivrotha\/(?:sdk|node|react|next|react-native|vue|svelte)(?:\/.*)?$/,
      ) &&
      program.body.some(
        (s) =>
          s.type === "ImportDeclaration" &&
          s.specifiers.some(
            (sp) =>
              sp.type === "ImportSpecifier" &&
              /^(?:init|BivrothaProvider|BivrothaNext|createClient|Bivrotha)$/.test(
                sp.imported.type === "Identifier" ? sp.imported.name : String(sp.imported.value),
              ),
          ),
      );

    const inits: Site[] = [];
    const uses: Site[] = [];
    return {
      ...onSites(context, (site) => {
        if (site.kind === "init") inits.push(site);
        else if (site.kind === "track" || site.kind === "identify") uses.push(site);
      }),
      "Program:exit"() {
        for (const use of uses) {
          const owner = scopeOwner(use.node as Rule.Node);
          const early = inits.find(
            (i) =>
              scopeOwner(i.node as Rule.Node) === owner &&
              (i.node.range?.[0] ?? 0) > (use.node.range?.[0] ?? 0),
          );
          if (early) {
            context.report({
              node: use.node as Rule.Node,
              messageId: "before",
              data: { kind: use.kind, where: owner.type === "Program" ? "module" : "function" },
            });
            continue;
          }
          if (
            entry &&
            !isEntry &&
            !knowsInit &&
            inits.length === 0 &&
            scopeOwner(use.node as Rule.Node) === program
          )
            context.report({
              node: use.node as Rule.Node,
              messageId: "moduleScope",
              data: { kind: use.kind, entry },
            });
        }
      },
    };
  },
};

export default rule;
