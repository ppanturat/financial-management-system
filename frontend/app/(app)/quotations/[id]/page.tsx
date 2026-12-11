"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { QuotationDetail } from "@/components/quotation/quotation-detail";

function Detail() {
  const { id } = useParams<{ id: string }>();
  return <QuotationDetail id={id} />;
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <Detail />
    </Suspense>
  );
}
