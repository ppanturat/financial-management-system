import type { Preview } from "@storybook/nextjs-vite";
import { Poppins, Prompt } from "next/font/google";
import { AppShell } from "@/components/app-shell";
import { AuthProvider, RequireAuth } from "@/components/auth-provider";
import { UnreadProvider } from "@/components/unread-provider";
import { createMockFetch, type MockApiParameters } from "./mocks/api";
import "../app/globals.css";

// Same fonts as app/layout.tsx (DESIGN.md: Poppins for Latin, Prompt for Thai).
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600"] });
const prompt = Prompt({ variable: "--font-prompt", subsets: ["thai"], weight: ["400", "500", "600"] });

/**
 * Story parameters added here (besides `user`, `unread` and `api`, see mocks/api.ts):
 * - `app: "shell"`: render the story inside the logged-in app (RequireAuth, UnreadProvider, AppShell),
 *   like app/(app)/layout.tsx.
 * - `app: "auth"`: inside RequireAuth only.
 * Every story is inside AuthProvider, which restores the mock session from `user`.
 */
type AppParameters = MockApiParameters & { app?: "shell" | "auth" };

const preview: Preview = {
  parameters: {
    nextjs: { appDirectory: true, navigation: { pathname: "/dashboard" } },
    layout: "padded",
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
  },
  beforeEach({ parameters }) {
    const realFetch = window.fetch;
    window.fetch = createMockFetch(parameters as AppParameters, realFetch);
    return () => {
      window.fetch = realFetch;
    };
  },
  decorators: [
    (Story, { parameters }) => {
      const { app, layout } = parameters as AppParameters & { layout?: string };
      const story = <Story />;
      const inner =
        app === "shell" ? (
          <RequireAuth>
            <UnreadProvider>
              <AppShell>{story}</AppShell>
            </UnreadProvider>
          </RequireAuth>
        ) : app === "auth" ? (
          <RequireAuth>{story}</RequireAuth>
        ) : (
          story
        );
      return (
        <div className={`${poppins.variable} ${prompt.variable} flex flex-col font-sans antialiased ${layout === "fullscreen" ? "min-h-screen" : ""}`}>
          <AuthProvider>{inner}</AuthProvider>
        </div>
      );
    },
  ],
};

export default preview;
