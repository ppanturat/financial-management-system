import { Document, Page, Text, View } from "@react-pdf/renderer";
import { formatDate, formatMoney } from "./format";
import { buildTemplate, PdfTemplateProvider, usePdfTemplate } from "./pdf-context";
import { Meta, PdfFooter, PdfHeader, PdfWatermark, TermsBlock } from "./pdf-parts";
import type { CompanySettings, PaymentMethod, ReceiptDetail } from "./types";

// Layout from docs/templates.md, section 3.
const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CASH", label: "Cash" },
  { value: "CREDIT_CARD", label: "Credit Card" },
];

function Checkbox({ checked, label }: { checked: boolean; label: string }) {
  const { styles } = usePdfTemplate();
  return (
    <View style={styles.method}>
      <View style={styles.checkbox}>{checked ? <Text style={styles.checkMark}>X</Text> : null}</View>
      <Text>{label}</Text>
    </View>
  );
}

export function ReceiptPdf({ receipt: r, company }: { receipt: ReceiptDetail; company: CompanySettings }) {
  const tpl = buildTemplate(company, r.templateSnapshot);
  const { styles, cfg } = tpl;
  const approved = r.status === "APPROVED";
  // "Received by" is what was typed on the receipt, otherwise the approving admin.
  const receivedBy = r.receivedBy || (approved && r.approvedBy ? r.approvedBy.name : "");
  return (
    <Document title={`Receipt ${r.number}`} author={company.companyName}>
      <Page size="A4" style={styles.page}>
        <PdfTemplateProvider value={tpl}>
          <PdfWatermark status={r.status} />
          <PdfFooter company={company} number={r.number} />
          <View style={styles.content}>
            <PdfHeader company={company} />
            <Text style={styles.title}>{cfg.titles.receipt}</Text>

            <View style={styles.metaRow}>
              <View style={styles.metaCol}>
                <Meta label="Receipt No." value={r.number} />
                <Meta label="Receipt Date" value={formatDate(r.receiptDate)} />
                <Meta label="Related Invoice" value={r.invoiceNumber} />
              </View>
              <View style={styles.metaCol}>
                <Meta label="Customer Name" value={r.customerName} />
                <Meta label="Customer Address" value={r.customerAddress} />
                <Meta label="Contact" value={r.customerContact} />
                <Meta label="Customer Tax ID" value={r.customerTaxId} />
              </View>
            </View>

            <View style={styles.receiptBox} wrap={false}>
              <View style={styles.methodRow}>
                {METHODS.map((m) => (
                  <Checkbox key={m.value} checked={r.paymentMethod === m.value} label={m.label} />
                ))}
              </View>
              <Text style={styles.amountLabel}>Amount Received (THB)</Text>
              <Text style={styles.amountValue}>{formatMoney(r.amount)}</Text>
              <View style={styles.metaRow}>
                <View style={styles.metaCol}>
                  <Meta label="Payment Date" value={formatDate(r.paymentDate)} />
                </View>
                <View style={styles.metaCol}>
                  <Meta label="Transaction Reference" value={r.transactionRef} />
                </View>
              </View>
            </View>

            <TermsBlock />

            {cfg.showSignatures ? (
              <View style={styles.signRow} wrap={false}>
                <View style={styles.signCol}>
                  <View style={styles.signLine}>
                    <Text>{receivedBy}</Text>
                  </View>
                  <Text style={styles.signLabel}>Received by</Text>
                </View>
                <View style={styles.signCol}>
                  <View style={styles.signLine} />
                  <Text style={styles.signLabel}>Signature</Text>
                </View>
              </View>
            ) : null}

            <Text style={styles.thanks}>Thank you for your business!</Text>
          </View>
        </PdfTemplateProvider>
      </Page>
    </Document>
  );
}
