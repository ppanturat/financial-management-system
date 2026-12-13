import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import CompanyPage from "@/app/(app)/settings/company/page";
import ProfilePage from "@/app/(app)/settings/profile/page";
import TemplatePage from "@/app/(app)/settings/template/page";
import { LOADING, fail, get, ok } from "../../.storybook/mocks/api";
import { adminUser, companySettings, normalUser } from "../../.storybook/mocks/data";

// These render the real page files, so AdminOnly and the page titles are included.
const settings = [
  get("/settings/company", ok(companySettings)),
  { method: "PATCH" as const, path: "/settings/company", reply: ({ body }: { body: unknown }) => ok({ ...companySettings, ...(body as object) }) },
  { method: "POST" as const, path: "/settings/company/logo", reply: ok({ logoUrl: "/mascot.png" }) },
  { method: "POST" as const, path: "/line/link-code", reply: ok({ code: "K7Q2XD", expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(), addFriendUrl: "https://line.me/R/ti/p/@example" }) },
  { method: "DELETE" as const, path: "/line/link", reply: ok() },
];

const meta: Meta = {
  title: "Screens/Settings",
  parameters: { layout: "fullscreen", app: "shell", api: settings },
};
export default meta;

type Story = StoryObj;

// ---------- Company ----------

const company = { nextjs: { navigation: { pathname: "/settings/company" } } };

export const Company: Story = { render: () => <CompanyPage />, parameters: company };
export const CompanyNoLogo: Story = {
  name: "Company, no logo yet",
  render: () => <CompanyPage />,
  parameters: { ...company, api: [get("/settings/company", ok({ ...companySettings, logoUrl: "" }))] },
};
export const CompanyLoading: Story = {
  name: "Company, loading",
  render: () => <CompanyPage />,
  parameters: { ...company, api: [get("/settings/company", LOADING)] },
};
export const CompanyMissing: Story = {
  name: "Company, settings row missing (404)",
  render: () => <CompanyPage />,
  parameters: { ...company, api: [get("/settings/company", fail(404, "Company settings not found"))] },
};
export const CompanyError: Story = {
  name: "Company, error",
  render: () => <CompanyPage />,
  parameters: { ...company, api: [get("/settings/company", fail(500, "Internal server error"))] },
};
export const CompanyUser: Story = {
  name: "Company, user (admin only)",
  render: () => <CompanyPage />,
  parameters: { ...company, user: normalUser },
};

// ---------- Print template ----------

const template = { nextjs: { navigation: { pathname: "/settings/template" } } };

/** The preview on the right is the real @react-pdf/renderer viewer with sample data. */
export const PrintTemplate: Story = { name: "Print template", render: () => <TemplatePage />, parameters: template };
export const PrintTemplateCustom: Story = {
  name: "Print template, customised",
  render: () => <TemplatePage />,
  parameters: {
    ...template,
    api: [
      get(
        "/settings/company",
        ok({
          ...companySettings,
          templateConfig: {
            ...companySettings.templateConfig,
            accentColor: "#5B4AD6",
            titles: { quotation: "PRICE QUOTE", invoice: "TAX INVOICE", receipt: "OFFICIAL RECEIPT" },
            showBankDetails: false,
            terms: "Payment within 30 days. Late payments add 1.5% a month.",
          },
        }),
      ),
    ],
  },
};
export const PrintTemplateLoading: Story = {
  name: "Print template, loading",
  render: () => <TemplatePage />,
  parameters: { ...template, api: [get("/settings/company", LOADING)] },
};
export const PrintTemplateError: Story = {
  name: "Print template, error",
  render: () => <TemplatePage />,
  parameters: { ...template, api: [get("/settings/company", fail(500, "Internal server error"))] },
};
export const PrintTemplateUser: Story = {
  name: "Print template, user (admin only)",
  render: () => <TemplatePage />,
  parameters: { ...template, user: normalUser },
};

// ---------- Profile ----------

const profile = { nextjs: { navigation: { pathname: "/settings/profile" } } };

export const ProfileLinked: Story = { name: "Profile, LINE linked (admin)", render: () => <ProfilePage />, parameters: { ...profile, user: adminUser } };
export const ProfileNotLinked: Story = { name: "Profile, LINE not linked (user)", render: () => <ProfilePage />, parameters: { ...profile, user: normalUser } };
export const ProfileCode: Story = {
  name: "Profile, link code shown",
  render: () => <ProfilePage />,
  parameters: { ...profile, user: normalUser },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Link LINE" }));
    await canvas.findByText("K7Q2XD");
  },
};
export const ProfileCodeError: Story = {
  name: "Profile, link code fails",
  render: () => <ProfilePage />,
  parameters: {
    ...profile,
    user: normalUser,
    api: [{ method: "POST", path: "/line/link-code", reply: fail(503, "LINE is not configured") }],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Link LINE" }));
    await canvas.findByRole("alert");
  },
};
