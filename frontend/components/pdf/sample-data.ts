// Made-up documents for the template editor preview. Not real data, never sent to the API.
import type { PdfKind, PdfSource } from "./pdf-source";
import type { DocItem, PersonRef } from "./types";

const preparer: PersonRef = { id: "sample-user", name: "Somchai Jaidee" };
const approver: PersonRef = { id: "sample-admin", name: "Somying Admin" };

const items: DocItem[] = [
  { lineNo: 1, description: "Website design and build", quantity: "1", unitPrice: "45000.00", lineTotal: "45000.00" },
  {
    lineNo: 2,
    description: "Monthly hosting and support",
    quantity: "12",
    unitPrice: "1500.00",
    lineTotal: "18000.00",
  },
];

const common = {
  customerName: "Sample Customer Co., Ltd.",
  customerAddress: "99 Example Road, Bangkok 10110",
  customerContact: "Khun Example, 081-234-5678",
  customerTaxId: "0105500000000",
  status: "APPROVED" as const,
  createdBy: preparer,
  createdAt: "2026-12-01T03:00:00.000Z",
  approvedBy: approver,
  approvedAt: "2026-12-02T03:00:00.000Z",
  vatRate: "7.00",
  subtotal: "63000.00",
  vatAmount: "4410.00",
  total: "67410.00",
};

export function sampleSource(kind: PdfKind): PdfSource {
  switch (kind) {
    case "quotation":
      return {
        kind,
        data: {
          ...common,
          id: "sample",
          number: "Q-20261201-0001",
          issueDate: "2026-12-01",
          validUntil: "2026-12-31",
          notes: "Sample document for the print template preview.",
          items,
        },
      };
    case "invoice":
      return {
        kind,
        data: {
          ...common,
          id: "sample",
          number: "INV-20261203-0001",
          quotationNumber: "Q-20261201-0001",
          issueDate: "2026-12-03",
          dueDate: "2026-12-18",
          paymentTerms: "Net 15",
          notes: "Sample document for the print template preview.",
          items,
        },
      };
    case "receipt":
      return {
        kind,
        data: {
          id: "sample",
          number: "RC-20261210-0001",
          invoiceId: "sample",
          invoiceNumber: "INV-20261203-0001",
          receiptDate: "2026-12-10",
          paymentDate: "2026-12-10",
          amount: "67410.00",
          paymentMethod: "BANK_TRANSFER",
          transactionRef: "TRX-0001234",
          receivedBy: "Somying Admin",
          customerName: common.customerName,
          customerAddress: common.customerAddress,
          customerContact: common.customerContact,
          customerTaxId: common.customerTaxId,
          status: "APPROVED",
          createdBy: preparer,
          createdAt: common.createdAt,
          approvedBy: approver,
          approvedAt: common.approvedAt,
        },
      };
  }
}
