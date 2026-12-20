import type { ESLint, Linter } from "eslint";
import initBeforeTrack from "./rules/init-before-track";
import knownEvent from "./rules/known-event";
import noPiiProps from "./rules/no-pii-props";
import noSecretInClient from "./rules/no-secret-in-client";

export type { InitBeforeTrackOptions } from "./rules/init-before-track";
export type { KnownEventOptions } from "./rules/known-event";
export type { NoPiiOptions } from "./rules/no-pii-props";
export type { NoSecretOptions } from "./rules/no-secret-in-client";

const rules = {
  "known-event": knownEvent,
  "no-secret-in-client": noSecretInClient,
  "no-pii-props": noPiiProps,
  "init-before-track": initBeforeTrack,
};

const plugin: ESLint.Plugin & { configs: Record<string, Linter.Config> } = {
  meta: { name: "@bivrotha/eslint-plugin", version: "0.1.0" },
  rules,
  configs: {},
};

// `known-event` needs the plan: add `["bivrotha/known-event", ["error", { schemas: "./schemas" }]]`
// to your config (docs/lint.md); the presets cannot know where it is.
plugin.configs.recommended = {
  plugins: { bivrotha: plugin },
  rules: {
    "bivrotha/no-secret-in-client": "error",
    "bivrotha/no-pii-props": "error",
    "bivrotha/init-before-track": "warn",
  },
};
plugin.configs.strict = {
  plugins: { bivrotha: plugin },
  rules: {
    "bivrotha/no-secret-in-client": "error",
    "bivrotha/no-pii-props": "error",
    "bivrotha/init-before-track": "error",
  },
};

export const configs: Record<string, Linter.Config> = plugin.configs;
export { rules };
export default plugin;
