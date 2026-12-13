-- Per-company print template (D24). One JSON object, validated in the backend.
-- '{}' means "use the defaults", so existing rows keep printing exactly as before.
ALTER TABLE "company_settings" ADD COLUMN "template_config" JSONB NOT NULL DEFAULT '{}';
