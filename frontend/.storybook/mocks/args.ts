// argTypes shared by many stories.
export const statusOptions = ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"] as const;

export const statusArg = { control: "inline-radio" as const, options: statusOptions };

export const ownerArg = {
  control: "inline-radio" as const,
  options: ["me", "someone else"],
  description: '"me" = the logged-in user from the role control; "someone else" = Chai Accounts.',
};

export const paymentMethodArg = { control: "inline-radio" as const, options: ["BANK_TRANSFER", "CASH", "CREDIT_CARD"] };

export const pathnameArg = {
  control: "select" as const,
  options: [
    "/dashboard",
    "/quotations",
    "/quotations/q-1",
    "/invoices",
    "/receipts",
    "/notifications",
    "/settings/profile",
    "/admin/users",
    "/admin/activity-logs",
    "/settings/company",
    "/settings/template",
  ],
  description: "The current URL: decides the active menu item.",
};

export const objectArg = (description: string) => ({ control: "object" as const, description });
