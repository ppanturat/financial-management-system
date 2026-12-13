import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DownloadPdfButton } from "@/components/pdf/download-pdf-button";
import type { PdfKind } from "@/components/pdf/pdf-source";
import { get, replyFor, stateArg, type LoadState } from "../../.storybook/mocks/api";
import { companySettings, invoice, quotation, receipt } from "../../.storybook/mocks/data";

type Args = { kind: PdfKind; state: LoadState };

const docs = { quotation, invoice, receipt } as const;

/**
 * The Download PDF button on the detail pages. A click loads the document and the company from the
 * mock API (see Actions), builds the PDF and downloads it. `state` "error" shows the error line.
 */
const meta: Meta<Args> = {
  title: "PDF/Download button",
  render: ({ kind }) => (
    <div className="flex flex-wrap gap-2.5">
      <DownloadPdfButton kind={kind} id="story" />
    </div>
  ),
  parameters: {
    api: (args: Record<string, unknown>) => {
      const a = args as Args;
      return [get(`/${a.kind}/story`, replyFor(a.state, docs[a.kind])), get("/settings/company", replyFor("data", companySettings))];
    },
  },
  args: { kind: "quotation", state: "data" },
  argTypes: {
    kind: { control: "inline-radio", options: ["quotation", "invoice", "receipt"] },
    state: stateArg(["data", "loading", "error", "offline", "not found"]),
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Default: Story = {};
export const Preparing: Story = {
  name: "Preparing (request never answers)",
  args: { state: "loading" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Download PDF" }));
  },
};
export const Fails: Story = {
  args: { state: "error" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Download PDF" }));
    await canvas.findByRole("alert");
  },
};
