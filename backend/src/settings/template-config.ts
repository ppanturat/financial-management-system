// Per-company print template options (D24). Stored as one JSON object in
// company_settings.template_config. Anything missing or invalid falls back to the default,
// so an empty object `{}` prints exactly like the built-in templates (docs/templates.md).
//
// The frontend has a copy of the defaults in frontend/components/pdf/template-config.ts.
// Keep both in step.

import type { Prisma } from '../generated/prisma/client.js';

export interface TemplateTitles {
  quotation: string;
  invoice: string;
  receipt: string;
}

export interface TemplateConfig {
  /** Table header, title and total colour. `#RRGGBB`. Must keep white text readable (4.5:1). */
  accentColor: string;
  /** Big title at the top of each document. */
  titles: TemplateTitles;
  showLogo: boolean;
  /** Bank block on invoices. */
  showBankDetails: boolean;
  /** "Notes" block. */
  showNotes: boolean;
  /** Prepared by / Approved by blocks (and the receipt's signature line). */
  showSignatures: boolean;
  /** Extra "Terms" block printed on every document. null = none. */
  terms: string | null;
}

export type TemplateConfigPatch = Partial<Omit<TemplateConfig, 'titles'>> & {
  titles?: Partial<TemplateTitles>;
};

export const DEFAULT_ACCENT = '#12352B';

export const DEFAULT_TEMPLATE_CONFIG: TemplateConfig = {
  accentColor: DEFAULT_ACCENT,
  titles: { quotation: 'QUOTATION', invoice: 'INVOICE', receipt: 'RECEIPT' },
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
export const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX.test(value);

/** WCAG contrast ratio of white text on this colour. */
export function contrastWithWhite(hex: string): number {
  const channel = (i: number): number => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
  return 1.05 / (luminance + 0.05);
}

export const isReadableAccent = (hex: string): boolean =>
  isHexColor(hex) && contrastWithWhite(hex) >= MIN_CONTRAST;

/**
 * Text the PDF font (Poppins) can print: Latin letters, digits, punctuation and common symbols.
 * Thai and other scripts, and emoji, print as empty boxes (D26), so titles and terms refuse them.
 * The whole Thai block is refused, also its Common symbols such as the baht sign. (c) (r) and the
 * trade mark sign are fine: Poppins has them.
 */
const UNSUPPORTED_TEXT = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]|[\u0E00-\u0E7F]|\p{Extended_Pictographic}/u;
export const hasUnsupportedText = (value: string): boolean =>
  UNSUPPORTED_TEXT.test(value.replace(/[\u00A9\u00AE\u2122]/g, ''));

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const title = (v: unknown, fallback: string): string => {
  if (typeof v !== 'string') return fallback;
  const t = v.trim();
  return t.length > 0 && t.length <= MAX_TITLE_LENGTH ? t : fallback;
};

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

/**
 * Stored JSON (or anything) -> a complete, valid config. Never throws: a bad or missing
 * value is replaced by its default, so a damaged row can never break printing.
 */
export function resolveTemplateConfig(stored: unknown): TemplateConfig {
  const d = DEFAULT_TEMPLATE_CONFIG;
  const s = isObject(stored) ? stored : {};
  const t = isObject(s.titles) ? s.titles : {};
  const terms = typeof s.terms === 'string' && s.terms.trim() !== '' ? s.terms.trim().slice(0, MAX_TERMS_LENGTH) : null;
  return {
    accentColor: isReadableAccent(s.accentColor as string) ? (s.accentColor as string).toUpperCase() : d.accentColor,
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

/**
 * Applies a validated PATCH on top of what is stored. A field that is left out keeps its stored
 * value; `terms: null` or "" clears the terms. Returns the full config to store.
 */
export function mergeTemplateConfig(stored: unknown, patch: TemplateConfigPatch): TemplateConfig {
  const current = resolveTemplateConfig(stored);
  const { titles, terms, ...rest } = patch;
  return resolveTemplateConfig({
    ...current,
    ...stripUndefined(rest),
    titles: { ...current.titles, ...stripUndefined(titles ?? {}) },
    terms: terms === undefined ? current.terms : terms,
  });
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** A document's stored template_snapshot for the API: null until approved, else complete (D29). */
export function snapshotOf(stored: unknown): TemplateConfig | null {
  return stored === null || stored === undefined ? null : resolveTemplateConfig(stored);
}

/**
 * The template an approved document keeps (D29): the company template as it is now, complete
 * (defaults fill any gap), so the copy never depends on defaults that may change in code later.
 * Call it inside the approve transaction. A missing settings row gives the defaults.
 */
export async function readTemplateSnapshot(
  tx: Pick<Prisma.TransactionClient, 'companySettings'>,
): Promise<TemplateConfig & Prisma.InputJsonObject> {
  const row = await tx.companySettings.findUnique({
    where: { id: 1 },
    select: { templateConfig: true },
  });
  // A TemplateConfig is plain JSON (strings, booleans, null and one nested object).
  return resolveTemplateConfig(row?.templateConfig) as TemplateConfig & Prisma.InputJsonObject;
}
