import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ErrorBanner } from "@/components/doc/error-banner";
import { ApiError } from "@/lib/api";

const apiError = (status: number, message: string | string[]) =>
  new ApiError(status, { statusCode: status, message });

/** One error turned into "what happened, then what to do" (DESIGN.md, Words). */
const meta: Meta<typeof ErrorBanner> = {
  title: "Shared/Error banner",
  component: ErrorBanner,
  args: { onRetry: fn() },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
};
export default meta;

type Story = StoryObj<typeof ErrorBanner>;

export const Validation: Story = {
  args: { error: apiError(400, ["customerName should not be empty", "items.0.unitPrice must be a number"]) },
};
export const Forbidden: Story = { args: { error: apiError(403, "Only the owner can edit this quotation") } };
export const NotFound: Story = { args: { error: apiError(404, "Quotation not found") } };
export const Conflict: Story = {
  name: "Conflict (reload)",
  args: { error: apiError(409, "Only a DRAFT or REJECTED quotation can be submitted") },
};
export const ServerError: Story = { name: "Server error (try again)", args: { error: apiError(500, "Internal server error") } };
export const Offline: Story = { args: { error: new TypeError("Failed to fetch") } };
export const WithoutRetry: Story = {
  args: { error: apiError(500, "Internal server error"), onRetry: undefined },
};
export const NoError: Story = { name: "No error (renders nothing)", args: { error: null } };
