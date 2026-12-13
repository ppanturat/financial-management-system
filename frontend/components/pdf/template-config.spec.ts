import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEMPLATE_CONFIG,
  contrastWithWhite,
  hasUnsupportedText,
  isReadableAccent,
  resolveTemplateConfig,
} from "./template-config";

// The backend file is not imported with a normal import: the frontend build (Vercel root directory
// "frontend") must not need anything outside this folder. The test is skipped if the backend is not there.
const backendCopy = path.resolve(__dirname, "../../../backend/src/settings/template-config.ts");

describe("the two copies of the template config rules (D24)", () => {
  it.skipIf(!existsSync(backendCopy))("have the same defaults and the same rules, so the editor and the backend agree", () => {
    // Compile the backend file to plain JS and run it, so no import reaches outside this folder.
    const js = ts.transpileModule(readFileSync(backendCopy, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
    const mod = { exports: {} as typeof import("./template-config") };
    new Function("exports", "module", js)(mod.exports, mod);
    const backend = mod.exports;
    expect(DEFAULT_TEMPLATE_CONFIG).toEqual(backend.DEFAULT_TEMPLATE_CONFIG);
    for (const text of ["QUOTATION", "ใบเสนอราคา", "Total ฿100", "Thanks 😀", "(c) 2026", "Café"]) {
      expect(hasUnsupportedText(text)).toBe(backend.hasUnsupportedText(text));
    }
    for (const sample of [{}, { accentColor: "#FFFF00" }, { accentColor: "#1a237e", titles: { invoice: "X" }, terms: " t " }, { showLogo: "no" }]) {
      expect(resolveTemplateConfig(sample)).toEqual(backend.resolveTemplateConfig(sample));
    }
  });
});

describe("text the PDF font can print (D26)", () => {
  it.each(["QUOTATION", "Price offer no. 1", "Terms: pay within 30 days, 5% fee (c) 2026", "Café résumé"])("accepts %s", (v) => {
    expect(hasUnsupportedText(v)).toBe(false);
  });
  it.each(["ใบเสนอราคา", "Invoice ใบแจ้งหนี้", "Total ฿100", "見積書", "Thanks 😀"])("refuses %s", (v) => {
    expect(hasUnsupportedText(v)).toBe(true);
  });
});

describe("resolveTemplateConfig", () => {
  it("fills every gap with the defaults", () => {
    expect(resolveTemplateConfig({})).toEqual(DEFAULT_TEMPLATE_CONFIG);
    expect(resolveTemplateConfig(null)).toEqual(DEFAULT_TEMPLATE_CONFIG);
    expect(resolveTemplateConfig(undefined)).toEqual(DEFAULT_TEMPLATE_CONFIG);
  });

  it("keeps valid values", () => {
    const c = resolveTemplateConfig({
      accentColor: "#1a237e",
      titles: { invoice: "TAX INVOICE" },
      showBankDetails: false,
      terms: "  Pay in 15 days ",
    });
    expect(c.accentColor).toBe("#1A237E");
    expect(c.titles).toEqual({ quotation: "QUOTATION", invoice: "TAX INVOICE", receipt: "RECEIPT" });
    expect(c.showBankDetails).toBe(false);
    expect(c.terms).toBe("Pay in 15 days");
  });

  it("falls back per field when a value is invalid", () => {
    const c = resolveTemplateConfig({ accentColor: "#FFFF00", titles: { receipt: "x".repeat(31) }, showLogo: "yes", terms: "  " });
    expect(c.accentColor).toBe(DEFAULT_TEMPLATE_CONFIG.accentColor);
    expect(c.titles.receipt).toBe("RECEIPT");
    expect(c.showLogo).toBe(true);
    expect(c.terms).toBeNull();
  });
});

describe("accent contrast", () => {
  it("accepts dark colours and rejects light ones", () => {
    expect(isReadableAccent("#12352B")).toBe(true);
    expect(isReadableAccent("#1A237E")).toBe(true);
    expect(isReadableAccent("#FFFF00")).toBe(false);
    expect(isReadableAccent("#FFFFFF")).toBe(false);
    expect(isReadableAccent("12352B")).toBe(false);
  });
  it("matches the WCAG numbers", () => {
    expect(contrastWithWhite("#000000")).toBeCloseTo(21, 0);
    expect(contrastWithWhite("#FFFFFF")).toBeCloseTo(1, 1);
  });
});
