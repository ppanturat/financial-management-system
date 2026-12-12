import { formatMoney } from "@/components/pdf/format";

// One set of display helpers for the document screens (dates DD/MM/YYYY, money 1,234.50).
export { formatDate, formatMoney, formatQty } from "@/components/pdf/format";

/** "10700" -> "฿10,700.00" */
export function baht(value: string | null | undefined): string {
  return `฿${formatMoney(value)}`;
}

const bangkokDateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** ISO timestamp -> "12/12/2026 14:05" in Bangkok time (D16), or "" if empty or invalid. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const p = Object.fromEntries(bangkokDateTime.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

/** Today in Bangkok as YYYY-MM-DD, which is what <input type="date"> and the API use (D16). */
export function todayBangkok(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
}
