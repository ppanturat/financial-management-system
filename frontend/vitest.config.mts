import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Frontend tests. Logic and components run in jsdom; files that render PDFs add
// "// @vitest-environment node" at the top because react-pdf needs Node.
export default defineConfig({
  // Same as "@/*" in tsconfig.json. Written out so it works with Vite 7 (used by Storybook) too.
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["**/*.spec.{ts,tsx}"],
    exclude: ["node_modules/**", ".next/**"],
    setupFiles: ["./test/setup.ts"],
  },
});
