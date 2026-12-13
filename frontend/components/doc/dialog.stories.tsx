import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { Dialog } from "@/components/doc/dialog";
import { Button } from "@/components/doc/ui";

type Args = { title: string; body: string; buttonLabel: string; onClose: () => void; onButton: () => void };

/** The native <dialog> the other dialogs are built on. Esc and the X call onClose. */
const meta: Meta<Args> = {
  title: "Shared/Dialog",
  parameters: { layout: "fullscreen" },
  render: ({ title, body, buttonLabel, onClose, onButton }) => (
    <Dialog title={title} onClose={onClose}>
      <p className="text-sm">{body}</p>
      <div className="flex justify-end">
        <Button variant="primary" onClick={onButton}>
          {buttonLabel}
        </Button>
      </div>
    </Dialog>
  ),
  args: { title: "Edit user", body: "Any content goes here.", buttonLabel: "Save", onClose: fn(), onButton: fn() },
};
export default meta;

export const Basic: StoryObj<Args> = {};
