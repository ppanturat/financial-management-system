import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { Banner, Button } from "@/components/doc/ui";

type Args = {
  tone: "info" | "error" | "warn" | "success";
  title: string;
  text: string;
  withAction: boolean;
  actionLabel: string;
  onAction: () => void;
};

const meta: Meta<Args> = {
  title: "Shared/Banner",
  render: ({ tone, title, text, withAction, actionLabel, onAction }) => (
    <div className="max-w-2xl">
      <Banner tone={tone} action={withAction ? <Button onClick={onAction}>{actionLabel}</Button> : undefined}>
        {title ? <b>{title}</b> : null} {text}
      </Banner>
    </div>
  ),
  args: { tone: "info", title: "", text: "This draft belongs to Ben Sales. Only they can edit or submit it.", withAction: false, actionLabel: "Try again", onAction: fn() },
  argTypes: { tone: { control: "inline-radio", options: ["info", "warn", "success", "error"] } },
};
export default meta;

type Story = StoryObj<Args>;

export const Info: Story = {};
export const Warn: Story = { args: { tone: "warn", text: "Waiting for an admin to decide. Editing is locked until they do." } };
export const Success: Story = { args: { tone: "success", text: "Approved by Anna Admin on 11/12/2026. It is locked." } };
export const Error: Story = {
  args: { tone: "error", title: "Rejected.", text: "Reason: Hosting price is out of date. Fix it and submit it again." },
};
export const WithAction: Story = {
  args: { tone: "error", title: "Couldn't reach the server.", text: "Check your connection and try again.", withAction: true },
};
