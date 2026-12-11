"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { PrintScreen } from "@/components/pdf/print-screen";

function Print() {
  const { id } = useParams<{ id: string }>();
  return <PrintScreen kind="quotation" id={id} />;
}

export default function Page() {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading...</p>}>
      <Print />
    </Suspense>
  );
}
