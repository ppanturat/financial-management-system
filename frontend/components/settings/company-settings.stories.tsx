import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import CompanyPage from "@/app/(app)/settings/company/page";
import type { CompanySettingsFull } from "@/lib/settings-api";
import { get, ok, outcomeArg, outcomeReply, replyFor, roleArg, stateArg, type LoadState, type Outcome, type Role } from "../../.storybook/mocks/api";
import { companySettings } from "../../.storybook/mocks/data";

type Fields = Pick<
  CompanySettingsFull,
  | "companyName"
  | "address"
  | "phone"
  | "email"
  | "taxId"
  | "headerText"
  | "footerText"
  | "bankName"
  | "bankAccountName"
  | "bankAccountNo"
  | "swiftCode"
  | "financeEmail"
>;
type Args = Fields & { role: Role; state: LoadState; hasLogo: boolean; saveOutcome: Outcome; uploadOutcome: Outcome };

/**
 * app/(app)/settings/company/page.tsx (AdminOnly included). Save sends PATCH /settings/company and the
 * logo upload POST /settings/company/logo to the mock API (see Actions).
 */
const meta: Meta<Args> = {
  title: "Screens/Settings/Company",
  render: () => <CompanyPage />,
  parameters: {
    layout: "fullscreen",
    app: "shell",
    nextjs: { navigation: { pathname: "/settings/company" } },
    api: (args: Record<string, unknown>) => {
      const { role, state, hasLogo, saveOutcome, uploadOutcome, ...fields } = args as Args;
      void role;
      const settings: CompanySettingsFull = { ...companySettings, ...fields, logoUrl: hasLogo ? "/mascot.png" : "" };
      return [
        get("/settings/company", replyFor(state, settings, settings, "Company settings not found")),
        { method: "PATCH", path: "/settings/company", reply: outcomeReply(saveOutcome, ({ body }) => ok({ ...settings, ...(body as object) })) },
        { method: "POST", path: "/settings/company/logo", reply: outcomeReply(uploadOutcome, () => ok({ logoUrl: "/mascot.png" })) },
      ];
    },
  },
  args: {
    role: "ADMIN",
    state: "data",
    hasLogo: true,
    saveOutcome: "succeeds",
    uploadOutcome: "succeeds",
    companyName: companySettings.companyName,
    address: companySettings.address,
    phone: companySettings.phone,
    email: companySettings.email,
    taxId: companySettings.taxId,
    headerText: companySettings.headerText,
    footerText: companySettings.footerText,
    bankName: companySettings.bankName,
    bankAccountName: companySettings.bankAccountName,
    bankAccountNo: companySettings.bankAccountNo,
    swiftCode: companySettings.swiftCode,
    financeEmail: companySettings.financeEmail,
  },
  argTypes: {
    role: roleArg,
    state: { ...stateArg(["data", "loading", "error", "offline", "not found"]), description: '"not found" = the settings row is missing.' },
    saveOutcome: outcomeArg,
    uploadOutcome: outcomeArg,
    headerText: { control: "text" },
    footerText: { control: "text" },
  },
};
export default meta;

type Story = StoryObj<Args>;

export const Default: Story = {};
export const NoLogo: Story = { name: "No logo yet", args: { hasLogo: false } };
export const SaveFails: Story = { name: "Save fails (400)", args: { saveOutcome: "fails (400)" } };
export const Loading: Story = { args: { state: "loading" } };
export const Missing: Story = { name: "Settings row missing (404)", args: { state: "not found" } };
export const Error: Story = { args: { state: "error" } };
export const UserNotAllowed: Story = { name: "User (admin only)", args: { role: "USER" } };
