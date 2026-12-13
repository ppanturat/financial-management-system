import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ErrorBanner } from "@/components/doc/error-banner";
import { ApiError } from "@/lib/api";

type Args = {
  /** 0 = the request never reached the server. "none" = no error (renders nothing). */
  status: "none" | "offline" | 400 | 403 | 404 | 409 | 429 | 500 | 503;
  message: string;
  withRetry: boolean;
  onRetry: () => void;
};

function errorFor(status: Args["status"], message: string): unknown {
  if (status === "none") return null;
  if (status === "offline") return new TypeError("Failed to fetch");
  // 400 arrives as a list of messages: one per line of the message control.
  const body = status === 400 ? message.split("\n").filter(Boolean) : message;
  return new ApiError(status, { statusCode: status, message: body });
}

/** One error turned into "what happened, then what to do" (DESIGN.md, Words). */
const meta: Meta<Args> = {
  title: "Shared/Error banner",
  render: ({ status, message, withRetry, onRetry }) => (
    <div className="max-w-2xl">
      <ErrorBanner error={errorFor(status, message)} onRetry={withRetry ? onRetry : undefined} />
    </div>
  ),
  args: { status: 500, message: "Internal server error", withRetry: true, onRetry: fn() },
  argTypes: {
    status: { control: "select", options: ["none", "offline", 400, 403, 404, 409, 429, 500, 503] },
    message: { control: "text", description: "The backend message. For 400, one message per line." },
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Validation: Story = {
  args: { status: 400, message: "customerName should not be empty\nitems.0.unitPrice must be a number" },
};
export const Forbidden: Story = { args: { status: 403, message: "Only the owner can edit this quotation" } };
export const NotFound: Story = { args: { status: 404, message: "Quotation not found" } };
export const Conflict: Story = {
  name: "Conflict (reload)",
  args: { status: 409, message: "Only a DRAFT or REJECTED quotation can be submitted" },
};
export const ServerError: Story = { name: "Server error (try again)" };
export const Offline: Story = { args: { status: "offline" } };
export const WithoutRetry: Story = { args: { withRetry: false } };
export const NoError: Story = { name: "No error (renders nothing)", args: { status: "none" } };
