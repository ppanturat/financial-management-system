import type { TemplateConfig } from "./template-config";

export type DocStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
export type PaymentMethod = "BANK_TRANSFER" | "CASH" | "CREDIT_CARD";

/* GET /settings/company */
export type CompanySettings = {
  companyName: string;
  address: string;
  phone: string;
  email: string;
  taxId: string;
  logoUrl: string;
  headerText: string | null;
  footerText: string | null;
  bankName: string;
  bankAccountName: string;
  bankAccountNo: string;
  swiftCode: string;
  financeEmail: string;
  /** Print template options (D24). Complete in the API answer; optional so older data still prints. */
  templateConfig?: TemplateConfig;
};

export type PersonRef = { id: string; name: string };

export type DocItem = {
  lineNo: number;
  description: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
};

type Customer = {
  customerName: string;
  customerAddress: string | null;
  customerContact: string | null;
  customerTaxId: string | null;
};

type Approval = {
  status: DocStatus;
  createdBy: PersonRef;
  createdAt: string;
  approvedBy: PersonRef | null;
  approvedAt: string | null;
  /** The template saved on approve (D29); null until approved. Optional so sample data still prints. */
  templateSnapshot?: TemplateConfig | null;
};

type Money = {
  vatRate: string;
  subtotal: string;
  vatAmount: string;
  total: string;
};

/* GET /quotation/:id */
export type QuotationDetail = Customer &
  Approval &
  Money & {
    id: string;
    number: string;
    issueDate: string;
    validUntil: string;
    notes: string | null;
    items: DocItem[];
  };

/* GET /invoice/:id */
export type InvoiceDetail = Customer &
  Approval &
  Money & {
    id: string;
    number: string;
    quotationNumber: string | null;
    issueDate: string;
    dueDate: string;
    paymentTerms: string;
    notes: string | null;
    items: DocItem[];
  };

/* GET /receipt/:id */
export type ReceiptDetail = Customer &
  Approval & {
    id: string;
    number: string;
    invoiceId: string;
    invoiceNumber: string;
    receiptDate: string;
    paymentDate: string;
    amount: string;
    paymentMethod: PaymentMethod;
    transactionRef: string | null;
    receivedBy: string | null;
  };
