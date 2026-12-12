"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { ReceiptDetail } from "@/components/receipt/receipt-detail";

function Detail() {
  const { id } = useParams<{ id: string }>();
  return <ReceiptDetail id={id} />;
}

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <Detail />
    </Suspense>
  );
}
