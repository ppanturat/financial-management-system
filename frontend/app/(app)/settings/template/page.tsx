import { AdminOnly } from "@/components/admin-only";
import { PageTitle } from "@/components/page-title";
import { TemplateEditorScreen } from "@/components/settings/template-editor";

export default function Page() {
  return (
    <AdminOnly>
      <div className="flex flex-col gap-5">
        <PageTitle>Print template</PageTitle>
        <TemplateEditorScreen />
      </div>
    </AdminOnly>
  );
}
