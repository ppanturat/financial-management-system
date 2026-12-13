-- D29: approved documents keep the print template they were approved with (D24).
-- Null = not approved yet; the PDF then uses the current company template.
ALTER TABLE "quotations" ADD COLUMN "template_snapshot" JSONB;
ALTER TABLE "invoices" ADD COLUMN "template_snapshot" JSONB;
ALTER TABLE "receipts" ADD COLUMN "template_snapshot" JSONB;

-- Lock the documents that are already APPROVED to today's template.
-- If company_settings row 1 is missing, they stay null and keep following the current template.
UPDATE "quotations" SET "template_snapshot" = (SELECT "template_config" FROM "company_settings" WHERE "id" = 1)
  WHERE "status" = 'APPROVED';
UPDATE "invoices" SET "template_snapshot" = (SELECT "template_config" FROM "company_settings" WHERE "id" = 1)
  WHERE "status" = 'APPROVED';
UPDATE "receipts" SET "template_snapshot" = (SELECT "template_config" FROM "company_settings" WHERE "id" = 1)
  WHERE "status" = 'APPROVED';
