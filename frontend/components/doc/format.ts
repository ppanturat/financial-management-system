import { formatMoney } from "@/components/pdf/format";

// One set of display helpers for the document screens (dates DD/MM/YYYY, money 1,234.50).
export { formatDate, formatMoney, formatQty } from "@/components/pdf/format";

/** "10700" -> "฿10,700.00" */
export function baht(value: string | null | undefined): string {
  return `฿${formatMoney(value)}`;
}
