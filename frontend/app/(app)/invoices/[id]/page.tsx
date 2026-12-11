"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { InvoiceDetail } from "@/components/invoice/invoice-detail";

function Detail() {
  const { id } = useParams<{ id: string }>();
  return <InvoiceDetail id={id} />;
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <Detail />
    </Suspense>
  );
}
