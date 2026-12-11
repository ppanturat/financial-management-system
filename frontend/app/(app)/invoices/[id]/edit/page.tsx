"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { InvoiceEdit } from "@/components/invoice/invoice-edit";

function Edit() {
  const { id } = useParams<{ id: string }>();
  return <InvoiceEdit id={id} />;
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <Edit />
    </Suspense>
  );
}
