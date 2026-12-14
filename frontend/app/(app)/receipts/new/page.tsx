import { Suspense } from "react";
import { FreshOnReturn } from "@/components/fresh-on-return";
import { ReceiptNew } from "@/components/receipt/receipt-form-pages";

export default function Page() {
  // The form reads the query string and today's date, so it sits under Suspense (Cache Components).
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <FreshOnReturn>
        <ReceiptNew />
      </FreshOnReturn>
    </Suspense>
  );
}
