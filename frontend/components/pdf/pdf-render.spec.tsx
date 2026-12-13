// @vitest-environment node
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it, vi } from "vitest";

// pdf-source registers the fonts from "/fonts" (a URL in the browser). In Node they are files.
vi.mock("./fonts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./fonts")>();
  return { ...actual, registerPdfFonts: () => actual.registerPdfFonts(path.resolve(__dirname, "../../public/fonts")) };
});

import { buildDocument, type PdfKind } from "./pdf-source";
import { sampleSource } from "./sample-data";
import type { TemplateConfigPatch } from "./template-config";
import type { CompanySettings, QuotationDetail } from "./types";

const company: CompanySettings = {
  companyName: "Example Software Co., Ltd.",
  address: "1 Example Rd, Bangkok",
  phone: "02-000-0000",
  email: "hi@example.com",
  taxId: "0105500000000",
  logoUrl: "",
  headerText: null,
  footerText: null,
  bankName: "Example Bank",
  bankAccountName: "Example Software",
  bankAccountNo: "123-4-56789-0",
  swiftCode: "EXAMTHBK",
  financeEmail: "fin@example.com",
};

const KINDS: PdfKind[] = ["quotation", "invoice", "receipt"];
const VARIANTS: Record<string, TemplateConfigPatch | undefined> = {
  "built-in look": undefined,
  "custom colour, titles and terms": {
    accentColor: "#1A237E",
    titles: { quotation: "OFFER", invoice: "TAX INVOICE", receipt: "PAYMENT RECEIPT" },
    terms: "Payment within 15 days.",
  },
  "everything switched off": { showLogo: false, showBankDetails: false, showNotes: false, showSignatures: false },
  "invalid values fall back": { accentColor: "#FFFF00", titles: { invoice: "" } },
};

const pages = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;

describe("PDF rendering (A4, one page for the sample documents)", () => {
  for (const [name, templateConfig] of Object.entries(VARIANTS)) {
    for (const kind of KINDS) {
      it(`${kind}: ${name}`, async () => {
        const pdf = await renderToBuffer(buildDocument(sampleSource(kind), { ...company, templateConfig: templateConfig as never }));
        expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
        expect(pages(pdf)).toBe(1);
      });
    }
  }

  it("prints a DRAFT watermark only on documents that are not approved", async () => {
    const approved = sampleSource("quotation");
    const draft = { kind: "quotation" as const, data: { ...(approved.data as QuotationDetail), status: "DRAFT" as const } };
    const a = await renderToBuffer(buildDocument(approved, company));
    const d = await renderToBuffer(buildDocument(draft, company));
    // The watermark is one more text run, so the draft file is bigger.
    expect(d.length).toBeGreaterThan(a.length);
  });

  it("the terms block makes the file bigger and switching sections off makes it smaller", async () => {
    const base = await renderToBuffer(buildDocument(sampleSource("invoice"), company));
    const withTerms = await renderToBuffer(
      buildDocument(sampleSource("invoice"), { ...company, templateConfig: { terms: "Pay in 15 days." } as never }),
    );
    const bare = await renderToBuffer(
      buildDocument(sampleSource("invoice"), {
        ...company,
        templateConfig: { showBankDetails: false, showNotes: false, showSignatures: false } as never,
      }),
    );
    expect(withTerms.length).toBeGreaterThan(base.length);
    expect(bare.length).toBeLessThan(base.length);
  });
});
