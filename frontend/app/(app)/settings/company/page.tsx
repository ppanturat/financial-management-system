import { AdminOnly } from "@/components/admin-only";
import { PageTitle } from "@/components/page-title";

export default function Page() {
  return (
    <AdminOnly>
      <PageTitle>Company settings</PageTitle>
    </AdminOnly>
  );
}
