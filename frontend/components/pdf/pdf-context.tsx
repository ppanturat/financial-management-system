import { createContext, useContext, type ReactNode } from "react";
import { createStyles, defaultStyles, type PdfStyles } from "./styles";
import { resolveTemplateConfig, type TemplateConfig } from "./template-config";
import type { CompanySettings } from "./types";

// The template (D24) reaches the PDF parts through React context, so the parts need no extra
// props. Each document builds it once: its own snapshot if it was approved (D29), otherwise
// the current company.templateConfig (DRAFT, SUBMITTED, REJECTED).
type Ctx = { cfg: TemplateConfig; styles: PdfStyles };

const PdfTemplateContext = createContext<Ctx>({
  cfg: resolveTemplateConfig({}),
  styles: defaultStyles,
});

export function buildTemplate(company: CompanySettings, snapshot?: TemplateConfig | null): Ctx {
  const cfg = resolveTemplateConfig(snapshot ?? company.templateConfig);
  return { cfg, styles: createStyles(cfg.accentColor) };
}

export function PdfTemplateProvider({
  value,
  children,
}: {
  value: Ctx;
  children: ReactNode;
}) {
  return (
    <PdfTemplateContext.Provider value={value}>
      {children}
    </PdfTemplateContext.Provider>
  );
}

export const usePdfTemplate = () => useContext(PdfTemplateContext);
