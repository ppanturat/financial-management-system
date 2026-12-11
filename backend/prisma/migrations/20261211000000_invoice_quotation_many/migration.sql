-- D22: one quotation may have many invoices.
DROP INDEX "invoices_quotation_id_key";

CREATE INDEX "invoices_quotation_id_idx" ON "invoices"("quotation_id");
