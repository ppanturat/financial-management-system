import { formatDate } from "@/components/doc/format";
import { Banner } from "@/components/doc/ui";
import type { DocumentStatus } from "@/components/status-badge";

/** The one line under the buttons that says where a document stands. */
export function StatusBanner({
  doc,
  isOwner,
}: {
  doc: {
    status: DocumentStatus;
    rejectReason: string | null;
    createdBy: { name: string };
    approvedBy: { name: string } | null;
    approvedAt: string | null;
  };
  isOwner: boolean;
}) {
  if (doc.status === "REJECTED") {
    return (
      <Banner tone="error">
        <b>Rejected.</b> Reason: {doc.rejectReason ?? "none given"}.{" "}
        {isOwner ? "Fix it and submit it again." : `Only ${doc.createdBy.name} can fix it and submit it again.`}
      </Banner>
    );
  }
  if (doc.status === "SUBMITTED") {
    return <Banner tone="warn">Waiting for an admin to decide. Editing is locked until they do.</Banner>;
  }
  if (doc.status === "APPROVED") {
    return (
      <Banner tone="success">
        Approved{doc.approvedBy ? <> by <b>{doc.approvedBy.name}</b></> : null}
        {doc.approvedAt ? ` on ${formatDate(doc.approvedAt)}` : ""}. It is locked: nobody can edit or delete it.
      </Banner>
    );
  }
  if (!isOwner) {
    return (
      <Banner tone="info">This draft belongs to {doc.createdBy.name}. Only they can edit or submit it.</Banner>
    );
  }
  return null;
}
