"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ReceiptEdit } from "@/components/receipt/receipt-form-pages";

function Edit() {
  const { id } = useParams<{ id: string }>();
  return <ReceiptEdit id={id} />;
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <Edit />
    </Suspense>
  );
}
