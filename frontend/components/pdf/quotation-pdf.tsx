import { Document, Page, Text, View } from "@react-pdf/renderer";
import { daysBetween, formatDate } from "./format";
import { buildTemplate, PdfTemplateProvider } from "./pdf-context";
import { ItemsTable, Meta, PdfFooter, PdfHeader, PdfWatermark, Signatures, TermsBlock, Totals } from "./pdf-parts";
import type { CompanySettings, QuotationDetail } from "./types";

// Layout from docs/templates.md, section 1.
export function QuotationPdf({ quotation: q, company }: { quotation: QuotationDetail; company: CompanySettings }) {
  const tpl = buildTemplate(company, q.templateSnapshot);
  const { styles, cfg } = tpl;
  const validDays = daysBetween(q.issueDate, q.validUntil);
  return (
    <Document title={`Quotation ${q.number}`} author={company.companyName}>
      <Page size="A4" style={styles.page}>
        <PdfTemplateProvider value={tpl}>
          <PdfWatermark status={q.status} />
          <PdfFooter company={company} number={q.number} />
          <View style={styles.content}>
            <PdfHeader company={company} />
            <Text style={styles.title}>{cfg.titles.quotation}</Text>

            <View style={styles.metaRow}>
              <View style={styles.metaCol}>
                <Meta label="Quotation No." value={q.number} />
                <Meta label="Date" value={formatDate(q.issueDate)} />
                <Meta label="Valid Until" value={formatDate(q.validUntil)} />
              </View>
              <View style={styles.metaCol}>
                <Meta label="Customer Name" value={q.customerName} />
                <Meta label="Customer Address" value={q.customerAddress} />
                <Meta label="Contact" value={q.customerContact} />
                <Meta label="Customer Tax ID" value={q.customerTaxId} />
              </View>
            </View>

            <ItemsTable items={q.items} />
            <Totals subtotal={q.subtotal} vatRate={q.vatRate} vatAmount={q.vatAmount} total={q.total} />

            {cfg.showNotes ? (
              <View wrap={false}>
                <Text style={styles.sectionTitle}>Notes</Text>
                {validDays !== null ? (
                  <Text style={styles.note}>- This quotation is valid for {validDays} days from the issue date.</Text>
                ) : null}
                <Text style={styles.note}>- Prices exclude VAT; VAT is shown separately.</Text>
                <Text style={styles.note}>- Please confirm acceptance by signing and returning this quotation.</Text>
                {q.notes ? <Text style={styles.note}>- {q.notes}</Text> : null}
              </View>
            ) : null}
            <TermsBlock />

            {cfg.showSignatures ? (
              <Signatures
                firstLabel="Prepared by"
                status={q.status}
                createdBy={q.createdBy}
                createdAt={q.createdAt}
                approvedBy={q.approvedBy}
                approvedAt={q.approvedAt}
              />
            ) : null}
          </View>
        </PdfTemplateProvider>
      </Page>
    </Document>
  );
}
