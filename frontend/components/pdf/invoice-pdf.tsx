import { Document, Page, Text, View } from "@react-pdf/renderer";
import { formatDate } from "./format";
import { buildTemplate, PdfTemplateProvider } from "./pdf-context";
import { BankBlock, ItemsTable, Meta, PdfFooter, PdfHeader, PdfWatermark, Signatures, TermsBlock, Totals } from "./pdf-parts";
import type { CompanySettings, InvoiceDetail } from "./types";

// Layout from docs/templates.md, section 2.
export function InvoicePdf({ invoice: inv, company }: { invoice: InvoiceDetail; company: CompanySettings }) {
  const tpl = buildTemplate(company, inv.templateSnapshot);
  const { styles, cfg } = tpl;
  return (
    <Document title={`Invoice ${inv.number}`} author={company.companyName}>
      <Page size="A4" style={styles.page}>
        <PdfTemplateProvider value={tpl}>
          <PdfWatermark status={inv.status} />
          <PdfFooter company={company} number={inv.number} />
          <View style={styles.content}>
            <PdfHeader company={company} />
            <Text style={styles.title}>{cfg.titles.invoice}</Text>

            <View style={styles.metaRow}>
              <View style={styles.metaCol}>
                <Meta label="Invoice No." value={inv.number} />
                <Meta label="Invoice Date" value={formatDate(inv.issueDate)} />
                <Meta label="Due Date" value={formatDate(inv.dueDate)} />
                <Meta label="Payment Terms" value={inv.paymentTerms} />
              </View>
              <View style={styles.metaCol}>
                <Meta label="Customer Name" value={inv.customerName} />
                <Meta label="Customer Address" value={inv.customerAddress} />
                <Meta label="Contact" value={inv.customerContact} />
                <Meta label="Customer Tax ID" value={inv.customerTaxId} />
              </View>
            </View>

            <ItemsTable items={inv.items} />
            <Totals subtotal={inv.subtotal} vatRate={inv.vatRate} vatAmount={inv.vatAmount} total={inv.total} />

            {cfg.showBankDetails ? <BankBlock company={company} reference={inv.number} /> : null}

            {cfg.showNotes ? (
              <View wrap={false}>
                <Text style={styles.sectionTitle}>Notes</Text>
                <Text style={styles.note}>- Please make payment before the due date.</Text>
                {company.financeEmail ? (
                  <Text style={styles.note}>- For proof of payment, please email {company.financeEmail}.</Text>
                ) : null}
                {inv.notes ? <Text style={styles.note}>- {inv.notes}</Text> : null}
              </View>
            ) : null}
            <TermsBlock />

            {cfg.showSignatures ? (
              <Signatures
                firstLabel="Issued by"
                status={inv.status}
                createdBy={inv.createdBy}
                createdAt={inv.createdAt}
                approvedBy={inv.approvedBy}
                approvedAt={inv.approvedAt}
              />
            ) : null}
          </View>
        </PdfTemplateProvider>
      </Page>
    </Document>
  );
}
