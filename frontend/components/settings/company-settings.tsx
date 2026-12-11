"use client";

import { useState } from "react";
import { ErrorBanner } from "@/components/doc/error-banner";
import { Banner } from "@/components/doc/ui";
import { CompanyForm } from "@/components/settings/company-form";
import { LogoCard } from "@/components/settings/logo-card";
import { ApiError } from "@/lib/api";
import { getCompanySettings, type CompanySettingsFull } from "@/lib/settings-api";
import { useLoad } from "@/lib/use-load";

/** Loads the company settings once, then shows the logo card and the form. */
export function CompanySettingsScreen() {
  const { data, error, reload } = useLoad((signal) => getCompanySettings(signal), "company-settings");

  if (!data) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <Banner tone="error">
          <b>Company settings are not set up.</b> The settings row is missing in the database. Tell the team.
        </Banner>
      );
    }
    return error ? <ErrorBanner error={error} onRetry={reload} /> : <p className="text-muted">Loading...</p>;
  }
  return <Loaded initial={data} />;
}

function Loaded({ initial }: { initial: CompanySettingsFull }) {
  // The logo is saved by its own request, so it is kept apart from the form's unsaved edits.
  const [logoUrl, setLogoUrl] = useState(initial.logoUrl);
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <p className="text-sm text-muted">
        Printed on every quotation, invoice and receipt. Documents read these settings when they are opened, so
        a change also shows on documents that are already approved.
      </p>
      <LogoCard logoUrl={logoUrl} onUploaded={setLogoUrl} />
      <CompanyForm initial={initial} />
    </div>
  );
}
