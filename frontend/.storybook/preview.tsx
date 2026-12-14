import type { Preview } from "@storybook/nextjs-vite";
import { usePathname, useSearchParams } from "@storybook/nextjs-vite/navigation.mock";
import type { ReadonlyURLSearchParams } from "next/navigation";
import { Poppins, Prompt } from "next/font/google";
import { mocked } from "storybook/test";
import { AppShell } from "@/components/app-shell";
import { AuthProvider, RequireAuth } from "@/components/auth-provider";
import { UnreadProvider } from "@/components/unread-provider";
import { abortMockRequests, createMockFetch, current, type MockApiParameters } from "./mocks/api";
import "../app/globals.css";

// Same fonts as app/layout.tsx (DESIGN.md: Poppins for Latin, Prompt for Thai).
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600"] });
const prompt = Prompt({ variable: "--font-prompt", subsets: ["thai"], weight: ["400", "500", "600"] });

// Every /api/* call of every story goes to the mock backend (mocks/api.ts).
window.fetch = createMockFetch(window.fetch.bind(window));

/**
 * Story parameters added here (besides `user`, `unread` and `api`, see mocks/api.ts):
 * - `app: "shell"`: render the story inside the logged-in app (RequireAuth, UnreadProvider, AppShell),
 *   like app/(app)/layout.tsx.
 * - `app: "auth"`: inside RequireAuth only.
 * Every story is inside AuthProvider, which restores the mock session.
 * Story args used here: `role`, `userName`, `unread` (mocks/api.ts), `pathname` (the current URL) and
 * `query` (its query string).
 * - `note`: a line above the story (or a function of the args that returns one, or null for none), for
 *   what the real app does that Storybook can't show, e.g. a redirect. Outside RequireAuth, so it
 *   shows while the page is on "Loading...".
 * Changing any control remounts the story, so the screen loads again with the new mock data.
 *
 * Actions: every API request ("API"), next/link clicks ("next/link::Link") and router push/replace
 * ("next/navigation::useRouter().push") show in the Actions panel, with the URL.
 */
type AppParameters = MockApiParameters & {
  app?: "shell" | "auth";
  layout?: string;
  note?: string | ((args: Record<string, unknown>) => string | null);
};

/** Args as a key: functions (fn() actions) are left out by JSON.stringify. */
const keyOf = (args: Record<string, unknown>) => JSON.stringify(args);

/** The story and args on screen, to see when they change. */
let shown = "";

const preview: Preview = {
  // Before each story: end the last story's unanswered requests, then wait one tick so lib/api.ts
  // has dropped its shared session refresh before the new story asks for one (mocks/api.ts).
  async beforeEach() {
    abortMockRequests();
    await new Promise((r) => setTimeout(r, 0));
  },
  parameters: {
    nextjs: { appDirectory: true, navigation: { pathname: "/dashboard" } },
    layout: "padded",
    // No date matcher: the mock data keeps dates as YYYY-MM-DD strings.
    controls: { matchers: { color: /(background|color)$/i }, expanded: true },
  },
  decorators: [
    (Story, { id, parameters, args }) => {
      const { app, layout, note } = parameters as AppParameters;
      const noteText = typeof note === "function" ? note(args) : note;
      // New args remount everything: end the old requests first (mocks/api.ts). A new story did
      // that already in beforeEach.
      if (shown !== id + keyOf(args)) {
        shown = id + keyOf(args);
        abortMockRequests();
      }
      current.parameters = parameters as AppParameters;
      current.args = args;
      // The `pathname` control: which page the app thinks it is on (the active menu item).
      if (typeof args.pathname === "string") mocked(usePathname).mockReturnValue(args.pathname);
      else mocked(usePathname).mockReset(); // back to parameters.nextjs.navigation
      // The `query` control: the query string, e.g. "invoiceId=inv-1".
      if (typeof args.query === "string") {
        mocked(useSearchParams).mockReturnValue(new URLSearchParams(args.query) as unknown as ReadonlyURLSearchParams);
      } else mocked(useSearchParams).mockReset();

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
        <div
          key={keyOf(args)}
          className={`${poppins.variable} ${prompt.variable} flex flex-col font-sans antialiased ${layout === "fullscreen" ? "min-h-screen" : ""}`}
        >
          {noteText && (
            <p className="border-b border-lavender-500 bg-lavender-50 px-4 py-2 text-sm text-lavender-text">
              Storybook: {noteText}
            </p>
          )}
          <AuthProvider>{inner}</AuthProvider>
        </div>
      );
    },
  ],
};

export default preview;
