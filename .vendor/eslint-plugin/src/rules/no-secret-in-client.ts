import type { Rule } from "eslint";
import type * as ES from "estree";
import { CLIENT_SOURCE, SERVER_SOURCE } from "../calls";
import { matchesAny, relPath } from "../glob";

export interface NoSecretOptions {
  /** Environment variables whose read is a secret. */
  secretEnv?: string[];
  /** Globs (relative to the working directory) of files that run in the browser. */
  clientGlobs?: string[];
}

const DEFAULT_ENV = ["BV_SECRET", "BIVROTHA_API_KEY", "BIVROTHA_TOKEN"];
const DEFAULT_GLOBS = ["src/**/*.{jsx,tsx,vue,svelte}"];
/** Server components by default: a client file only with a 'use client' directive. */
const SERVER_BY_DEFAULT = ["**/app/**/page.tsx"];
const SECRET = /bvk_[A-Za-z0-9_-]{8,}|bvpat_[A-Za-z0-9_-]{8,}/;

const hasDirective = (program: ES.Program): boolean =>
  program.body.some(
    (s) =>
      s.type === "ExpressionStatement" && (s as { directive?: string }).directive === "use client",
  );

/** `process.env` or `import.meta.env`. */
function isEnvObject(n: ES.Node): boolean {
  if (n.type !== "MemberExpression" || n.computed || n.property.type !== "Identifier") return false;
  if (n.property.name !== "env") return false;
  return (
    (n.object.type === "Identifier" && n.object.name === "process") ||
    (n.object.type === "MetaProperty" && n.object.meta.name === "import")
  );
}

const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Report Bivrotha secrets (bvk_, bvpat_), secret environment variables and the server SDK in client code",
      url: "https://bivrotha.com/docs/lint#no-secret-in-client",
    },
    schema: [
      {
        type: "object",
        properties: {
          secretEnv: { type: "array", items: { type: "string" } },
          clientGlobs: { type: "array", items: { type: "string" } },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      secret:
        "This string looks like a Bivrotha secret ({{prefix}}). Client code ships to every visitor: use the public property key and keep secrets on a server.",
      env: "{{name}} is a Bivrotha secret and must not be read in client code. Read it on a server.",
      server:
        "{{source}} is the server SDK and needs a secret. Do not import it in client code; use @bivrotha/sdk here.",
    },
  },
  create(context) {
    const o = (context.options[0] ?? {}) as NoSecretOptions;
    const secretEnv = new Set(o.secretEnv ?? DEFAULT_ENV);
    const globs = o.clientGlobs ?? DEFAULT_GLOBS;
    const program = context.sourceCode.ast as ES.Program;
    const path = relPath(context.filename, context.cwd);
    const isClient =
      hasDirective(program) ||
      (matchesAny(globs, path) && !matchesAny(SERVER_BY_DEFAULT, path)) ||
      program.body.some(
        (s) => s.type === "ImportDeclaration" && CLIENT_SOURCE.test(String(s.source.value)),
      );
    if (!isClient) return {};

    const checkText = (node: ES.Node, text: string) => {
      const m = SECRET.exec(text);
      if (m)
        context.report({
          node,
          messageId: "secret",
          data: { prefix: m[0].startsWith("bvpat_") ? "bvpat_" : "bvk_" },
        });
    };
    const checkSource = (node: ES.Node, source: unknown) => {
      if (typeof source === "string" && SERVER_SOURCE.test(source))
        context.report({ node, messageId: "server", data: { source } });
    };
    const envName = (node: ES.MemberExpression): string | undefined => {
      if (!isEnvObject(node.object)) return undefined;
      if (!node.computed && node.property.type === "Identifier") return node.property.name;
      if (node.computed && node.property.type === "Literal") return String(node.property.value);
      return undefined;
    };

    return {
      Literal(node) {
        if (typeof node.value === "string") checkText(node, node.value);
      },
      TemplateElement(node) {
        checkText(node, node.value.cooked ?? node.value.raw);
      },
      ImportDeclaration(node) {
        checkSource(node.source, node.source.value);
      },
      ImportExpression(node) {
        if (node.source.type === "Literal") checkSource(node.source, node.source.value);
      },
      CallExpression(node) {
        const [a] = node.arguments;
        if (
          node.callee.type === "Identifier" &&
          node.callee.name === "require" &&
          a?.type === "Literal"
        )
          checkSource(a, a.value);
      },
      MemberExpression(node) {
        const name = envName(node);
        if (name !== undefined && secretEnv.has(name))
          context.report({ node, messageId: "env", data: { name } });
      },
      VariableDeclarator(node) {
        // const { BV_SECRET } = process.env
        if (!node.init || !isEnvObject(node.init) || node.id.type !== "ObjectPattern") return;
        for (const p of node.id.properties)
          if (
            p.type === "Property" &&
            !p.computed &&
            p.key.type === "Identifier" &&
            secretEnv.has(p.key.name)
          )
            context.report({ node: p, messageId: "env", data: { name: p.key.name } });
      },
    };
  },
};

export default rule;
