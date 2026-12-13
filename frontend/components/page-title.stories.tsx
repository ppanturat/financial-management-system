import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PageTitle } from "@/components/page-title";

const meta: Meta<typeof PageTitle> = {
  title: "Shared/Page title",
  component: PageTitle,
  args: { children: "Quotations" },
};
export default meta;

export const Default: StoryObj<typeof PageTitle> = {};
