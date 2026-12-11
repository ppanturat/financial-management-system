import { Suspense } from "react";
import { QuotationForm } from "@/components/quotation/quotation-form";

export default function Page() {
  // The form reads today's date, so it sits under Suspense (Cache Components).
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <QuotationForm />
    </Suspense>
  );
}
