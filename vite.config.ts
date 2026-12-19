import bivrotha from "@bivrotha/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    // Fails the build on a track() call that is not in ./schemas or a secret in the output, and
    // writes dist/bivrotha-csp.json: the CSP directives this page needs.
    bivrotha({
      propertyKey: loadEnv(mode, process.cwd(), "VITE_").VITE_BIVROTHA_PROPERTY_KEY ?? "",
      schemas: "./schemas",
    }),
  ],
}));
