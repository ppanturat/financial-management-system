"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { QuotationEdit } from "@/components/quotation/quotation-edit";

function Edit() {
  const { id } = useParams<{ id: string }>();
  return <QuotationEdit id={id} />;
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <Edit />
    </Suspense>
  );
}
