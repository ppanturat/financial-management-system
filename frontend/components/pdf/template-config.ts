// Per-company print template options (D24). The backend stores them in company_settings.template_config
// and always returns a complete object in GET /settings/company. These defaults and the resolver are a
// copy of backend/src/settings/template-config.ts. Keep both in step.
export type TemplateTitles = {
  quotation: string;
  invoice: string;
  receipt: string;
};

export type TemplateConfig = {
  accentColor: string;
  titles: TemplateTitles;
  showLogo: boolean;
  showBankDetails: boolean;
  showNotes: boolean;
  showSignatures: boolean;
  terms: string | null;
};

/** Body of PATCH /settings/company -> templateConfig: only what changes. terms: null removes it. */
export type TemplateConfigPatch = Partial<Omit<TemplateConfig, "titles">> & {
  titles?: Partial<TemplateTitles>;
};

export const DEFAULT_ACCENT = "#12352B"; // forest-900 (docs/DESIGN.md)

export const DEFAULT_TEMPLATE_CONFIG: TemplateConfig = {
  accentColor: DEFAULT_ACCENT,
  titles: { quotation: "QUOTATION", invoice: "INVOICE", receipt: "RECEIPT" },
  showLogo: true,
  showBankDetails: true,
  showNotes: true,
  showSignatures: true,
  terms: null,
};

export const MAX_TITLE_LENGTH = 30;
export const MAX_TERMS_LENGTH = 500;
const MIN_CONTRAST = 4.5;

const HEX = /^#[0-9a-fA-F]{6}$/;
export const isHexColor = (v: unknown): v is string =>
  typeof v === "string" && HEX.test(v);

/** WCAG contrast ratio of white text on this colour. */
export function contrastWithWhite(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return (
    1.05 /
    (0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2) + 0.05)
  );
}

/**
 * Text the PDF font (Poppins) can print. Thai and other scripts, and emoji, come out as empty boxes
 * (D26), so the editor refuses them in titles and terms. Copy of hasUnsupportedText in
 * backend/src/settings/template-config.ts. Keep both in step.
 */
const UNSUPPORTED_TEXT = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]|[\u0E00-\u0E7F]|\p{Extended_Pictographic}/u;
export const hasUnsupportedText = (value: string): boolean =>
  UNSUPPORTED_TEXT.test(value.replace(/[\u00A9\u00AE\u2122]/g, ""));

export const isReadableAccent = (hex: unknown): hex is string =>
  isHexColor(hex) && contrastWithWhite(hex) >= MIN_CONTRAST;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const title = (v: unknown, fallback: string) => {
  if (typeof v !== "string") return fallback;
  const t = v.trim();
  return t.length > 0 && t.length <= MAX_TITLE_LENGTH ? t : fallback;
};
const bool = (v: unknown, fallback: boolean) =>
  typeof v === "boolean" ? v : fallback;

/** Anything -> a complete valid config. Never throws; a bad or missing value becomes its default. */
export function resolveTemplateConfig(stored: unknown): TemplateConfig {
  const d = DEFAULT_TEMPLATE_CONFIG;
  const s = isObject(stored) ? stored : {};
  const t = isObject(s.titles) ? s.titles : {};
  const terms =
    typeof s.terms === "string" && s.terms.trim() !== ""
      ? s.terms.trim().slice(0, MAX_TERMS_LENGTH)
      : null;
  return {
    accentColor: isReadableAccent(s.accentColor)
      ? s.accentColor.toUpperCase()
      : d.accentColor,
    titles: {
      quotation: title(t.quotation, d.titles.quotation),
      invoice: title(t.invoice, d.titles.invoice),
      receipt: title(t.receipt, d.titles.receipt),
    },
    showLogo: bool(s.showLogo, d.showLogo),
    showBankDetails: bool(s.showBankDetails, d.showBankDetails),
    showNotes: bool(s.showNotes, d.showNotes),
    showSignatures: bool(s.showSignatures, d.showSignatures),
    terms,
  };
}
