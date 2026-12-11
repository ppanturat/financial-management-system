import { AdminOnly } from "@/components/admin-only";
import { PageTitle } from "@/components/page-title";
import { CompanySettingsScreen } from "@/components/settings/company-settings";

export default function Page() {
  return (
    <AdminOnly>
      <div className="flex flex-col gap-5">
        <PageTitle>Company settings</PageTitle>
        <CompanySettingsScreen />
      </div>
    </AdminOnly>
  );
}
