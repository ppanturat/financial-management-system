import { Font } from "@react-pdf/renderer";

// Poppins, as in docs/DESIGN.md 
export const PDF_FONT = "Poppins";

let registered = false;

export function registerPdfFonts(base = "/fonts"): void {
  if (registered) return;
  registered = true;
  Font.register({
    family: PDF_FONT,
    fonts: [
      { src: `${base}/poppins-latin-400-normal.woff`, fontWeight: 400 },
      { src: `${base}/poppins-latin-500-normal.woff`, fontWeight: 500 },
      { src: `${base}/poppins-latin-600-normal.woff`, fontWeight: 600 },
    ],
  });
  Font.registerHyphenationCallback((word) => [word]);
}
