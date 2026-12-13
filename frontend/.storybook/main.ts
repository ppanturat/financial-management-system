// Storybook for the shared UI components and screens (D30). Dev only: `next build` never sees it.
import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "@storybook/nextjs-vite";
import tailwindcss from "@tailwindcss/vite";

const mock = (name: string) => fileURLToPath(new URL(`./mocks/${name}`, import.meta.url));
const root = fileURLToPath(new URL("../", import.meta.url));

const config: StorybookConfig = {
  framework: "@storybook/nextjs-vite",
  core: { disableTelemetry: true },
  stories: ["../components/**/*.stories.tsx"],
  addons: ["storybook-addon-pseudo-states"],
  // mascot.png and the PDF fonts.
  staticDirs: ["../public"],
  async viteFinal(config) {
    const { mergeConfig } = await import("vite");
    return mergeConfig(config, {
      // The app runs Tailwind through Turbopack; Storybook uses the Vite plugin on the same globals.css.
      plugins: [tailwindcss()],
      resolve: {
        // Realtime opens a Supabase websocket: never in Storybook.
        alias: [
          { find: /^@\/lib\/realtime$/, replacement: mock("realtime.ts") },
          // tsconfig.json excludes stories and .storybook (D30), so its "@/*" path is set here too.
          { find: /^@\//, replacement: root },
        ],
      },
    });
  },
};

export default config;
