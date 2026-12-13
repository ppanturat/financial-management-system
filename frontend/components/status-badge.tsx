// The four statuses every document has (docs/api.md). lib/invoice-api.ts re-exports this type.
export type DocumentStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";

// DESIGN.md "Status colours": text / background / dot.
const styles: Record<DocumentStatus, { label: string; text: string; bg: string; dot: string }> = {
  DRAFT: { label: "Draft", text: "#4E5A63", bg: "#EEF1F3", dot: "#C9CFCB" },
  SUBMITTED: { label: "Submitted", text: "#9A5B00", bg: "#FFEFCC", dot: "#F2A81B" },
  APPROVED: { label: "Approved", text: "#1D6B33", bg: "#E1F4E3", dot: "#2E9E4F" },
  REJECTED: { label: "Rejected", text: "#B3261E", bg: "#FDE6E4", dot: "#D93A2F" },
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  const s = styles[status];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap"
      style={{ color: s.text, backgroundColor: s.bg }}
    >
      <span
        className="size-2 rounded-full"
        style={{ backgroundColor: s.dot }}
        aria-hidden
      />
      {s.label}
    </span>
  );
}
