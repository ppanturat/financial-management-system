// Mock data for the stories. Shapes follow docs/api.md (the types in lib/*-api.ts).
import type { User } from "@/lib/api";
import type { ActivityLog } from "@/lib/activity-logs-api";
import type { Dashboard } from "@/lib/dashboard-api";
import type { Invoice, Paged } from "@/lib/invoice-api";
import type { AppNotification } from "@/lib/notification-api";
import type { Quotation } from "@/lib/quotation-api";
import type { Receipt } from "@/lib/receipt-api";
import type { CompanySettingsFull } from "@/lib/settings-api";
import { DEFAULT_TEMPLATE_CONFIG, type TemplateConfig } from "@/components/pdf/template-config";

// ---------- Users ----------

export const adminUser: User = {
  id: "u-admin",
  name: "Anna Admin",
  email: "anna@example.com",
  role: "ADMIN",
  isActive: true,
  lineLinked: true,
};

export const normalUser: User = {
  id: "u-user",
  name: "Ben Sales",
  email: "ben@example.com",
  role: "USER",
  isActive: true,
  lineLinked: false,
};

export const users: User[] = [
  adminUser,
  normalUser,
  { id: "u-3", name: "Chai Accounts", email: "chai@example.com", role: "USER", isActive: true, lineLinked: true },
  { id: "u-4", name: "Dao Former", email: "dao@example.com", role: "USER", isActive: false, lineLinked: false },
];

const ben = { id: normalUser.id, name: normalUser.name };
const anna = { id: adminUser.id, name: adminUser.name };

export function paged<T>(data: T[], total = data.length, pageSize = 20): Paged<T> {
  return { data, total, page: 1, pageSize };
}

// ---------- Money ----------

export const money = (n: number) => n.toFixed(2);

export function totals(items: { quantity: string; unitPrice: string }[], vatRate = "7.00") {
  const subtotal = items.reduce((s, i) => s + Number(i.quantity) * Number(i.unitPrice), 0);
  const vat = Math.round(subtotal * Number(vatRate)) / 100;
  return { vatRate, subtotal: money(subtotal), vatAmount: money(vat), total: money(subtotal + vat) };
}

export const lineInputs = [
  { description: "Website design (5 pages)", quantity: "1", unitPrice: "45000.00" },
  { description: "Hosting, 12 months", quantity: "12", unitPrice: "800.00" },
  { description: "Logo files (free item)", quantity: "1", unitPrice: "0.00" },
];

export type LineInput = { description: string; quantity: string; unitPrice: string };

/** Numbered lines with their totals, as the API returns them. */
export function toLines(items: LineInput[]) {
  return items.map((l, i) => ({ ...l, lineNo: i + 1, lineTotal: money(Number(l.quantity) * Number(l.unitPrice)) }));
}

const lines = toLines(lineInputs);

const lineTotals = totals(lines);

export const customer = {
  customerName: "Green Leaf Co., Ltd.",
  customerAddress: "88 Sukhumvit Road, Khlong Toei, Bangkok 10110",
  customerContact: "Khun Mali, 081 234 5678",
  customerTaxId: "0105561234567",
};

const stamps = { createdAt: "2026-12-10T03:15:00.000Z", updatedAt: "2026-12-11T08:40:00.000Z" };

// ---------- Quotations ----------

export const quotation: Quotation = {
  id: "q-1",
  number: "Q-20261210-0001",
  status: "APPROVED",
  ...customer,
  issueDate: "2026-12-10",
  validUntil: "2027-01-09",
  notes: "Price includes two rounds of changes.",
  ...lineTotals,
  createdBy: ben,
  approvedBy: anna,
  approvedAt: "2026-12-11T08:40:00.000Z",
  rejectReason: null,
  ...stamps,
  items: lines,
  invoicedSubtotal: "27300.00",
  remainingSubtotal: money(Number(lineTotals.subtotal) - 27300),
};

export function quotationWith(patch: Partial<Quotation>): Quotation {
  return { ...quotation, approvedBy: null, approvedAt: null, invoicedSubtotal: "0.00", remainingSubtotal: quotation.subtotal, ...patch };
}

export const quotations: Quotation[] = [
  quotation,
  quotationWith({ id: "q-2", number: "Q-20261211-0001", status: "SUBMITTED", customerName: "Blue Sky Travel" }),
  quotationWith({ id: "q-3", number: "Q-20261212-0001", status: "DRAFT", customerName: "Siam Bakery" }),
  quotationWith({
    id: "q-4",
    number: "Q-20261212-0002",
    status: "REJECTED",
    customerName: "River Café",
    rejectReason: "Hosting price is out of date",
  }),
  quotationWith({ id: "q-5", number: "Q-20261213-0001", status: "DRAFT", customerName: "Admin's own client", createdBy: anna }),
];

// ---------- Invoices ----------

const invoiceLines = lines.slice(0, 2).map((l) => ({ ...l, quantity: "1", unitPrice: l.lineNo === 1 ? "22500.00" : "4800.00" }))
  .map((l) => ({ ...l, lineTotal: l.unitPrice }));
const invoiceTotals = totals(invoiceLines);

export const invoice: Invoice = {
  id: "inv-1",
  number: "INV-20261211-0001",
  status: "APPROVED",
  quotationId: quotation.id,
  quotationNumber: quotation.number,
  ...customer,
  issueDate: "2026-12-11",
  dueDate: "2027-01-10",
  paymentTerms: "50% deposit, 30 days",
  notes: null,
  ...invoiceTotals,
  paidAmount: "10000.00",
  remainingAmount: money(Number(invoiceTotals.total) - 17000),
  createdBy: ben,
  approvedBy: anna,
  approvedAt: "2026-12-11T09:00:00.000Z",
  rejectReason: null,
  ...stamps,
  items: invoiceLines,
};

export function invoiceWith(patch: Partial<Invoice>): Invoice {
  return {
    ...invoice,
    approvedBy: null,
    approvedAt: null,
    paidAmount: "0.00",
    remainingAmount: invoice.total,
    ...patch,
  };
}

export const invoices: Invoice[] = [
  invoice,
  invoiceWith({ id: "inv-2", number: "INV-20261212-0001", status: "SUBMITTED", customerName: "Blue Sky Travel", quotationId: null, quotationNumber: null }),
  invoiceWith({ id: "inv-3", number: "INV-20261212-0002", status: "DRAFT", customerName: "Siam Bakery", quotationId: null, quotationNumber: null }),
  invoiceWith({ id: "inv-4", number: "INV-20261213-0001", status: "REJECTED", customerName: "River Café", rejectReason: "Wrong due date" }),
];

// ---------- Receipts ----------

export const receipt: Receipt = {
  id: "rc-1",
  number: "RC-20261212-0001",
  status: "APPROVED",
  invoiceId: invoice.id,
  invoiceNumber: invoice.number,
  ...customer,
  receiptDate: "2026-12-12",
  paymentDate: "2026-12-12",
  amount: "10000.00",
  paymentMethod: "BANK_TRANSFER",
  transactionRef: "KBANK 1234 5678",
  receivedBy: "Ben Sales",
  createdBy: ben,
  approvedBy: anna,
  approvedAt: "2026-12-12T10:00:00.000Z",
  rejectReason: null,
  ...stamps,
};

export function receiptWith(patch: Partial<Receipt>): Receipt {
  return { ...receipt, approvedBy: null, approvedAt: null, ...patch };
}

export const receipts: Receipt[] = [
  receipt,
  receiptWith({ id: "rc-2", number: "RC-20261213-0001", status: "SUBMITTED", amount: "5000.00", paymentMethod: "CASH", transactionRef: null }),
  receiptWith({ id: "rc-3", number: "RC-20261213-0002", status: "DRAFT", amount: "2000.00", paymentMethod: "CREDIT_CARD" }),
  receiptWith({ id: "rc-4", number: "RC-20261213-0003", status: "REJECTED", amount: "900.00", rejectReason: "Slip does not match" }),
];

// ---------- Notifications ----------

export const notifications: AppNotification[] = [
  {
    id: "n-1",
    type: "SUBMITTED",
    docType: "QUOTATION",
    docId: "q-2",
    message: "Ben Sales submitted quotation Q-20261211-0001 for approval.",
    readAt: null,
    createdAt: "2026-12-13T02:10:00.000Z",
  },
  {
    id: "n-2",
    type: "APPROVED",
    docType: "INVOICE",
    docId: "inv-1",
    message: "Invoice INV-20261211-0001 was approved by Anna Admin.",
    readAt: null,
    createdAt: "2026-12-13T01:00:00.000Z",
  },
  {
    id: "n-3",
    type: "REJECTED",
    docType: "RECEIPT",
    docId: "rc-4",
    message: "Receipt RC-20261213-0003 was rejected: Slip does not match.",
    readAt: "2026-12-12T12:00:00.000Z",
    createdAt: "2026-12-12T11:30:00.000Z",
  },
];

// ---------- Dashboard ----------

const MONTHS = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];

export const dashboard: Dashboard = {
  counts: {
    quotation: { DRAFT: 2, SUBMITTED: 1, APPROVED: 5, REJECTED: 1 },
    invoice: { DRAFT: 1, SUBMITTED: 1, APPROVED: 4, REJECTED: 1 },
    receipt: { DRAFT: 1, SUBMITTED: 1, APPROVED: 3, REJECTED: 1 },
  },
  pendingApprovals: 3,
  thisMonth: { month: "2026-12", invoiced: "29211.00", received: "10000.00" },
  unpaidBalance: "19211.00",
  monthly: MONTHS.map((month, i) => ({
    month,
    invoiced: money([12000, 30500, 18000, 42000, 25600, 29211][i]),
    received: money([10000, 22000, 18000, 30000, 25600, 10000][i]),
  })),
  waitingForApproval: [
    { docType: "QUOTATION", id: "q-2", number: "Q-20261211-0001", owner: ben, total: quotations[1].total, submittedAt: "2026-12-11T04:00:00.000Z" },
    { docType: "INVOICE", id: "inv-2", number: "INV-20261212-0001", owner: ben, total: invoices[1].total, submittedAt: "2026-12-12T05:00:00.000Z" },
    { docType: "RECEIPT", id: "rc-2", number: "RC-20261213-0001", owner: ben, total: "5000.00", submittedAt: "2026-12-13T01:30:00.000Z" },
  ],
};

export const userDashboard: Dashboard = { ...dashboard, pendingApprovals: 2, waitingForApproval: null };

const zero = { DRAFT: 0, SUBMITTED: 0, APPROVED: 0, REJECTED: 0 };
export const emptyDashboard: Dashboard = {
  counts: { quotation: zero, invoice: zero, receipt: zero },
  pendingApprovals: 0,
  thisMonth: { month: "2026-12", invoiced: "0.00", received: "0.00" },
  unpaidBalance: "0.00",
  monthly: MONTHS.map((month) => ({ month, invoiced: "0.00", received: "0.00" })),
  waitingForApproval: [],
};

// ---------- Activity logs ----------

export const activityLogs: ActivityLog[] = [
  {
    id: "a-1",
    action: "APPROVE",
    docType: "INVOICE",
    docId: "inv-1",
    docNumber: "INV-20261211-0001",
    actor: { ...anna, email: adminUser.email },
    details: { from: "SUBMITTED", to: "APPROVED" },
    createdAt: "2026-12-11T09:00:00.000Z",
  },
  {
    id: "a-2",
    action: "REJECT",
    docType: "RECEIPT",
    docId: "rc-4",
    docNumber: "RC-20261213-0003",
    actor: { ...anna, email: adminUser.email },
    details: { from: "SUBMITTED", to: "REJECTED", reason: "Slip does not match" },
    createdAt: "2026-12-13T03:00:00.000Z",
  },
  {
    id: "a-3",
    action: "CREATE",
    docType: "QUOTATION",
    docId: "q-3",
    docNumber: "Q-20261212-0001",
    actor: { ...ben, email: normalUser.email },
    details: { number: "Q-20261212-0001" },
    createdAt: "2026-12-12T02:00:00.000Z",
  },
  {
    id: "a-4",
    action: "DELETE",
    docType: "QUOTATION",
    docId: "q-9",
    docNumber: null,
    actor: { ...ben, email: normalUser.email },
    details: { number: "Q-20261209-0003" },
    createdAt: "2026-12-12T01:00:00.000Z",
  },
  {
    id: "a-5",
    action: "LOGIN",
    docType: null,
    docId: null,
    docNumber: null,
    actor: { ...ben, email: normalUser.email },
    details: null,
    createdAt: "2026-12-12T00:55:00.000Z",
  },
  {
    id: "a-6",
    action: "USER_CREATE",
    docType: null,
    docId: null,
    docNumber: null,
    actor: { ...anna, email: adminUser.email },
    details: { email: "chai@example.com", role: "USER" },
    createdAt: "2026-12-10T00:30:00.000Z",
  },
];

// ---------- Company settings ----------

export const companySettings: CompanySettingsFull = {
  companyName: "Example Studio Co., Ltd.",
  address: "123 Rama IV Road, Pathum Wan, Bangkok 10330",
  phone: "02 123 4567",
  email: "hello@example.com",
  taxId: "0105560000000",
  logoUrl: "/mascot.png",
  headerText: null,
  footerText: "Thank you for your business.",
  bankName: "Kasikornbank",
  bankAccountName: "Example Studio Co., Ltd.",
  bankAccountNo: "123-4-56789-0",
  swiftCode: "KASITHBK",
  financeEmail: "finance@example.com",
  templateConfig: DEFAULT_TEMPLATE_CONFIG,
  defaultVatRate: "7.00",
  defaultQuoteValidDays: 30,
  updatedAt: "2026-12-13T02:00:00.000Z",
};

// ---------- Print templates (D24, D29) ----------

/** A company that changed every template option. */
export const customTemplate: TemplateConfig = {
  accentColor: "#5B4AD6",
  titles: { quotation: "PRICE QUOTE", invoice: "TAX INVOICE", receipt: "OFFICIAL RECEIPT" },
  showLogo: false,
  showBankDetails: false,
  showNotes: true,
  showSignatures: false,
  terms: "Payment within 30 days. Late payments add 1.5% a month.",
};

export const companyWithCustomTemplate: CompanySettingsFull = { ...companySettings, templateConfig: customTemplate };

// ---------- Builders for the screen controls ----------

export type DocStatusArg = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
/** "me" = the logged-in user (the role control), "someone else" = Chai Accounts. */
export type OwnerArg = "me" | "someone else";

const chai = { id: "u-3", name: "Chai Accounts" };

export function ownerRef(role: string, owner: OwnerArg) {
  if (owner === "someone else") return chai;
  return role === "ADMIN" ? anna : ben;
}

function decided(status: DocStatusArg, rejectReason: string) {
  return {
    status,
    approvedBy: status === "APPROVED" ? anna : null,
    approvedAt: status === "APPROVED" ? "2026-12-11T08:40:00.000Z" : null,
    rejectReason: status === "REJECTED" ? rejectReason : null,
  };
}

export type QuotationArgs = {
  role: string;
  status: DocStatusArg;
  owner: OwnerArg;
  customerName: string;
  items: LineInput[];
  vatRate: string;
  notes: string;
  rejectReason: string;
  /** Subtotal already used by invoices (D22). */
  invoicedSubtotal: number;
};

export function buildQuotation(a: QuotationArgs): Quotation {
  const t = totals(a.items, a.vatRate);
  const used = Math.min(a.invoicedSubtotal, Number(t.subtotal));
  return {
    ...quotation,
    id: "q-story",
    ...decided(a.status, a.rejectReason),
    customerName: a.customerName,
    notes: a.notes || null,
    ...t,
    items: toLines(a.items),
    createdBy: ownerRef(a.role, a.owner),
    invoicedSubtotal: money(used),
    remainingSubtotal: money(Number(t.subtotal) - used),
  };
}

export type InvoiceArgs = {
  role: string;
  status: DocStatusArg;
  owner: OwnerArg;
  customerName: string;
  items: LineInput[];
  vatRate: string;
  paymentTerms: string;
  dueDate: string;
  notes: string;
  rejectReason: string;
  /** From an approved quotation, or created directly. */
  fromQuotation: boolean;
  /** Receipts recorded against it (the payments card). */
  receipts: { amount: string; status: DocStatusArg; paymentMethod: Receipt["paymentMethod"] }[];
};

export function buildInvoice(a: InvoiceArgs): { invoice: Invoice; receipts: Receipt[] } {
  const t = totals(a.items, a.vatRate);
  const sum = (rs: InvoiceArgs["receipts"]) => rs.reduce((s, r) => s + Number(r.amount), 0);
  const inv: Invoice = {
    ...invoice,
    id: "inv-story",
    ...decided(a.status, a.rejectReason),
    customerName: a.customerName,
    quotationId: a.fromQuotation ? quotation.id : null,
    quotationNumber: a.fromQuotation ? quotation.number : null,
    paymentTerms: a.paymentTerms,
    dueDate: a.dueDate,
    notes: a.notes || null,
    ...t,
    items: toLines(a.items),
    createdBy: ownerRef(a.role, a.owner),
    paidAmount: money(sum(a.receipts.filter((r) => r.status === "APPROVED"))),
    remainingAmount: money(Math.max(0, Number(t.total) - sum(a.receipts.filter((r) => r.status !== "REJECTED")))),
  };
  const rs = a.receipts.map((r, i) =>
    receiptWith({
      id: `rc-story-${i + 1}`,
      number: `RC-20261213-${String(i + 1).padStart(4, "0")}`,
      invoiceId: inv.id,
      invoiceNumber: inv.number,
      customerName: inv.customerName,
      createdBy: inv.createdBy,
      ...decided(r.status, "Slip does not match"),
      amount: r.amount,
      paymentMethod: r.paymentMethod,
    }),
  );
  return { invoice: inv, receipts: rs };
}

export type ReceiptArgs = {
  role: string;
  status: DocStatusArg;
  owner: OwnerArg;
  amount: string;
  paymentMethod: Receipt["paymentMethod"];
  paymentDate: string;
  transactionRef: string;
  receivedBy: string;
  rejectReason: string;
  /** The invoice it belongs to. */
  invoiceStatus: DocStatusArg;
  invoiceTotal: string;
  /** Other receipts on the invoice that are not rejected. */
  otherReceipts: string;
};

export function buildReceipt(a: ReceiptArgs): { receipt: Receipt; invoice: Invoice } {
  const owner = ownerRef(a.role, a.owner);
  const counted = (a.status === "REJECTED" ? 0 : Number(a.amount)) + Number(a.otherReceipts);
  const inv: Invoice = {
    ...invoice,
    id: "inv-story",
    ...decided(a.invoiceStatus, "Wrong due date"),
    createdBy: owner,
    total: a.invoiceTotal,
    paidAmount: money(a.status === "APPROVED" ? Number(a.amount) : 0),
    remainingAmount: money(Math.max(0, Number(a.invoiceTotal) - counted)),
  };
  const rc: Receipt = {
    ...receipt,
    id: "rc-story",
    ...decided(a.status, a.rejectReason),
    invoiceId: inv.id,
    invoiceNumber: inv.number,
    createdBy: owner,
    amount: a.amount,
    paymentMethod: a.paymentMethod,
    paymentDate: a.paymentDate,
    transactionRef: a.transactionRef || null,
    receivedBy: a.receivedBy || null,
  };
  return { receipt: rc, invoice: inv };
}

/** The editable fields of a line for the `items` control. */
export const editableLines: LineInput[] = lineInputs;

// ---------- List rows for the list controls ----------

/** One editable list row. `owner` is a user's name from `users` (who created it). */
export type RowArg = { number: string; status: DocStatusArg; customerName: string; total: string; owner: string };

const personByName = (name: string) => {
  const u = users.find((x) => x.name === name);
  return u ? { id: u.id, name: u.name } : { id: `u-${name}`, name };
};

/** Rows as the API would answer them for this role: a USER only gets their own (Users see only their own documents). */
function visible<T extends { createdBy: { id: string } }>(rows: T[], role: string): T[] {
  return role === "USER" ? rows.filter((r) => r.createdBy.id === normalUser.id) : rows;
}

const toSubtotal = (total: string) => money(Number(total) / 1.07);

export function quotationRows(rows: RowArg[], role: string): Quotation[] {
  return visible(
    rows.map((r, i) => {
      const subtotal = toSubtotal(r.total);
      return {
        ...quotationWith({ id: `q-row-${i + 1}`, number: r.number, customerName: r.customerName, createdBy: personByName(r.owner) }),
        ...decided(r.status, "Hosting price is out of date"),
        subtotal,
        vatAmount: money(Number(r.total) - Number(subtotal)),
        total: r.total,
      };
    }),
    role,
  );
}

export function invoiceRows(rows: RowArg[], role: string): Invoice[] {
  return visible(
    rows.map((r, i) => {
      const subtotal = toSubtotal(r.total);
      return {
        ...invoiceWith({ id: `inv-row-${i + 1}`, number: r.number, customerName: r.customerName, createdBy: personByName(r.owner) }),
        ...decided(r.status, "Wrong due date"),
        subtotal,
        vatAmount: money(Number(r.total) - Number(subtotal)),
        total: r.total,
        remainingAmount: r.total,
      };
    }),
    role,
  );
}

export function receiptRows(rows: RowArg[], role: string): Receipt[] {
  return visible(
    rows.map((r, i) =>
      receiptWith({
        id: `rc-row-${i + 1}`,
        number: r.number,
        customerName: r.customerName,
        createdBy: personByName(r.owner),
        ...decided(r.status, "Slip does not match"),
        amount: r.total,
      }),
    ),
    role,
  );
}

export const asRows = (docs: { number: string; status: string; customerName: string; total?: string; amount?: string; createdBy: { name: string } }[]): RowArg[] =>
  docs.map((d) => ({
    number: d.number,
    status: d.status as DocStatusArg,
    customerName: d.customerName,
    total: d.total ?? d.amount ?? "0.00",
    owner: d.createdBy.name,
  }));
