import bivrotha from "@bivrotha/eslint-plugin";
import parser from "@typescript-eslint/parser";

export default [
  { files: ["src/**/*.{ts,tsx}"], languageOptions: { parser } },
  bivrotha.configs.recommended,
  { rules: { "bivrotha/known-event": ["error", { schemas: "./schemas" }] } },
];
