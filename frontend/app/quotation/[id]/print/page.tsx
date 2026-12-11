"use client";

import { useParams } from "next/navigation";
import { PrintScreen } from "@/components/pdf/print-screen";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <PrintScreen kind="quotation" id={id} />;
}
