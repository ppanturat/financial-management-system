"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { FromQuotation } from "@/components/invoice/from-quotation";

function Screen() {
  const { quotationId } = useParams<{ quotationId: string }>();
  return <FromQuotation quotationId={quotationId} />;
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <Screen />
    </Suspense>
  );
}
