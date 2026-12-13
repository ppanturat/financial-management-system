import { StyleSheet } from "@react-pdf/renderer";
import { PDF_FONT } from "./fonts";
import { DEFAULT_ACCENT } from "./template-config";

// One place for the look of every PDF. The accent colour comes from the company template (D24).
// Colours are the tokens in docs/DESIGN.md.
export const TEXT = "#16201C";
export const MUTED = "#6B7570"; // muted
export const LINE = "#E4E8E5";

export function createStyles(accent: string) {
  return StyleSheet.create({
    page: {
      fontFamily: PDF_FONT,
      fontSize: 9.5,
      color: TEXT,
      paddingTop: 30,
      paddingBottom: 50,
      paddingHorizontal: 40,
    },
    content: {},
    watermark: {
      position: "absolute",
      top: 330,
      left: 0,
      right: 0,
      textAlign: "center",
      fontSize: 110,
      fontWeight: 600,
      color: "#e5e7eb",
      transform: "rotate(-35deg)",
    },
    // Header
    headerRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      marginBottom: 8,
    },
    logo: { width: 64, height: 64, objectFit: "contain", marginRight: 14 },
    companyBlock: { flex: 1 },
    companyName: { fontSize: 15, fontWeight: 600, color: accent },
    companyLine: { fontSize: 9, color: MUTED },
    headerText: { fontSize: 9, color: MUTED, marginTop: 4 },
    rule: {
      borderBottomWidth: 1.2,
      borderBottomColor: accent,
      marginTop: 6,
      marginBottom: 12,
    },
    // Document title and meta
    title: { fontSize: 22, fontWeight: 600, color: accent, letterSpacing: 1 },
    metaRow: { flexDirection: "row", marginTop: 8, marginBottom: 8 },
    metaCol: { flex: 1 },
    metaLabel: { fontSize: 8.5, color: MUTED },
    metaValue: { fontSize: 9.5, marginBottom: 2 },
    // Table
    tableHead: {
      flexDirection: "row",
      backgroundColor: accent,
      color: "#ffffff",
      fontWeight: 600,
      paddingVertical: 5,
      paddingHorizontal: 6,
    },
    row: {
      flexDirection: "row",
      paddingVertical: 3.5,
      paddingHorizontal: 6,
      borderBottomWidth: 0.6,
      borderBottomColor: LINE,
    },
    colNo: { width: "8%" },
    colDesc: { width: "46%", paddingRight: 6 },
    colQty: { width: "12%", textAlign: "right" },
    colPrice: { width: "17%", textAlign: "right" },
    colTotal: { width: "17%", textAlign: "right" },
    // Totals
    totals: { alignSelf: "flex-end", width: "46%", marginTop: 8 },
    totalRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingVertical: 2,
    },
    grandRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingVertical: 4,
      marginTop: 2,
      borderTopWidth: 1,
      borderTopColor: accent,
      fontWeight: 600,
      fontSize: 11.5,
      color: accent,
    },
    // Notes and signatures
    sectionTitle: { fontWeight: 600, marginTop: 10, marginBottom: 3 },
    sectionTitleFirst: { fontWeight: 600, marginBottom: 4 },
    bankBox: { marginTop: 10, padding: 7, borderWidth: 0.8, borderColor: LINE },
    bankRow: { flexDirection: "row", paddingVertical: 1 },
    bankLabel: { width: "28%", color: MUTED },
    note: { fontSize: 9, color: TEXT, marginBottom: 2 },
    signRow: { flexDirection: "row", marginTop: 20 },
    signCol: { flex: 1, paddingRight: 16 },
    signLine: { borderBottomWidth: 0.8, borderBottomColor: MUTED, height: 22 },
    signLabel: { fontSize: 9, color: MUTED, marginTop: 3 },
    // Receipt
    receiptBox: {
      marginTop: 6,
      padding: 12,
      borderWidth: 1,
      borderColor: accent,
    },
    methodRow: { flexDirection: "row", marginBottom: 12 },
    method: { flexDirection: "row", alignItems: "center", marginRight: 22 },
    checkbox: {
      width: 11,
      height: 11,
      borderWidth: 1,
      borderColor: TEXT,
      marginRight: 5,
      alignItems: "center",
      justifyContent: "center",
    },
    checkMark: { fontSize: 9, fontWeight: 600, lineHeight: 1 },
    amountLabel: { fontSize: 9, color: MUTED },
    amountValue: {
      fontSize: 20,
      fontWeight: 600,
      color: accent,
      marginBottom: 10,
    },
    thanks: {
      marginTop: 26,
      fontSize: 12,
      fontWeight: 600,
      color: accent,
      textAlign: "center",
    },
    // Footer
    footerLeft: {
      position: "absolute",
      bottom: 22,
      left: 40,
      width: "60%",
      fontSize: 8,
      color: MUTED,
    },
    footerRight: {
      position: "absolute",
      bottom: 22,
      right: 40,
      width: "40%",
      textAlign: "right",
      fontSize: 8,
      color: MUTED,
    },
  });
}

export type PdfStyles = ReturnType<typeof createStyles>;
export const defaultStyles = createStyles(DEFAULT_ACCENT);
