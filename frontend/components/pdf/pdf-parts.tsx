import { Image, Text, View } from "@react-pdf/renderer";
import { formatMoney, formatQty } from "./format";
import { usePdfTemplate } from "./pdf-context";
import { formatDate } from "./format";
import type { CompanySettings, DocItem, DocStatus, PersonRef } from "./types";

/* Logo + company details + optional header text */
export function PdfHeader({ company }: { company: CompanySettings }) {
  const { styles, cfg } = usePdfTemplate();
  const contact = [company.phone ? `Tel: ${company.phone}` : null, company.email ? `Email: ${company.email}` : null]
    .filter(Boolean)
    .join(" | ");
  return (
    <View>
      <View style={styles.headerRow}>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        {cfg.showLogo && company.logoUrl ? <Image src={company.logoUrl} style={styles.logo} /> : null}
        <View style={styles.companyBlock}>
          <Text style={styles.companyName}>{company.companyName}</Text>
          {company.address ? <Text style={styles.companyLine}>{company.address}</Text> : null}
          {contact ? <Text style={styles.companyLine}>{contact}</Text> : null}
          {company.taxId ? <Text style={styles.companyLine}>Tax ID: {company.taxId}</Text> : null}
          {company.headerText ? <Text style={styles.headerText}>{company.headerText}</Text> : null}
        </View>
      </View>
      <View style={styles.rule} />
    </View>
  );
}

/* Fixed on every page: optional footer text and "Page x / y". */
export function PdfFooter({ company, number }: { company: CompanySettings; number: string }) {
  const { styles } = usePdfTemplate();
  return (
    <>
      <Text style={styles.footerLeft} fixed>
        {company.footerText ?? number}
      </Text>
      <Text style={styles.footerRight} fixed render={({ pageNumber, totalPages }) => `${number}  |  Page ${pageNumber} / ${totalPages}`} />
    </>
  );
}

/* Light diagonal "DRAFT" on every page unless the document is APPROVED. */
export function PdfWatermark({ status }: { status: DocStatus }) {
  const { styles } = usePdfTemplate();
  if (status === "APPROVED") return null;
  return (
    <Text style={styles.watermark} fixed>
      DRAFT
    </Text>
  );
}

/* Item table, printed once. Rows never split across pages. */
export function ItemsTable({ items }: { items: DocItem[] }) {
  const { styles } = usePdfTemplate();
  return (
    <View>
      <View style={styles.tableHead} wrap={false}>
        <Text style={styles.colNo}>No.</Text>
        <Text style={styles.colDesc}>Description</Text>
        <Text style={styles.colQty}>Quantity</Text>
        <Text style={styles.colPrice}>Unit Price</Text>
        <Text style={styles.colTotal}>Total</Text>
      </View>
      {items.map((it) => (
        <View key={it.lineNo} style={styles.row} wrap={false}>
          <Text style={styles.colNo}>{it.lineNo}</Text>
          <Text style={styles.colDesc}>{it.description}</Text>
          <Text style={styles.colQty}>{formatQty(it.quantity)}</Text>
          <Text style={styles.colPrice}>{formatMoney(it.unitPrice)}</Text>
          <Text style={styles.colTotal}>{formatMoney(it.lineTotal)}</Text>
        </View>
      ))}
    </View>
  );
}

/* Subtotal, VAT and grand total, right aligned. Values come from the backend. */
export function Totals(props: { subtotal: string; vatRate: string; vatAmount: string; total: string }) {
  const { styles } = usePdfTemplate();
  return (
    <View style={styles.totals} wrap={false}>
      <View style={styles.totalRow}>
        <Text>Subtotal</Text>
        <Text>{formatMoney(props.subtotal)}</Text>
      </View>
      <View style={styles.totalRow}>
        <Text>VAT ({formatQty(props.vatRate)}%)</Text>
        <Text>{formatMoney(props.vatAmount)}</Text>
      </View>
      <View style={styles.grandRow}>
        <Text>Grand Total (THB)</Text>
        <Text>{formatMoney(props.total)}</Text>
      </View>
    </View>
  );
}

/* One "Label / value" pair. Prints nothing when the value is empty. */
export function Meta({ label, value }: { label: string; value: string | null | undefined }) {
  const { styles } = usePdfTemplate();
  if (!value) return null;
  return (
    <View>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

/* "Issued by / Approved by" blocks. Approved by stays blank unless APPROVED. */
export function Signatures(props: {
  firstLabel: string; // "Prepared by" or "Issued by"
  status: DocStatus;
  createdBy: PersonRef;
  createdAt: string;
  approvedBy: PersonRef | null;
  approvedAt: string | null;
}) {
  const { styles } = usePdfTemplate();
  const approved = props.status === "APPROVED";
  return (
    <View style={styles.signRow} wrap={false}>
      <View style={styles.signCol}>
        <View style={styles.signLine}>
          <Text>{props.createdBy.name}</Text>
        </View>
        <Text style={styles.signLabel}>
          {props.firstLabel} Date: {formatDate(props.createdAt)}
        </Text>
      </View>
      <View style={styles.signCol}>
        <View style={styles.signLine}>
          <Text>{approved && props.approvedBy ? props.approvedBy.name : ""}</Text>
        </View>
        <Text style={styles.signLabel}>Approved by Date: {approved ? formatDate(props.approvedAt) : ""}</Text>
      </View>
    </View>
  );
}

/* Bank details for the invoice. */
export function BankBlock({ company, reference }: { company: CompanySettings; reference: string }) {
  const { styles } = usePdfTemplate();
  const rows: [string, string][] = [
    ["Bank Name", company.bankName],
    ["Account Name", company.bankAccountName],
    ["Account Number", company.bankAccountNo],
    ["SWIFT Code", company.swiftCode],
    ["Payment Reference", reference],
  ];
  return (
    <View style={styles.bankBox} wrap={false}>
      <Text style={styles.sectionTitleFirst}>Payment Details</Text>
      {rows.map(([label, value]) =>
        value ? (
          <View key={label} style={styles.bankRow}>
            <Text style={styles.bankLabel}>{label}</Text>
            <Text>{value}</Text>
          </View>
        ) : null,
      )}
    </View>
  );
}

/* Extra "Terms" block from the company template. Prints nothing when there are no terms. */
export function TermsBlock() {
  const { styles, cfg } = usePdfTemplate();
  if (!cfg.terms) return null;
  return (
    <View wrap={false}>
      <Text style={styles.sectionTitle}>Terms</Text>
      <Text style={styles.note}>{cfg.terms}</Text>
    </View>
  );
}
