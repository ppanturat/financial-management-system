/** Matches "Internal: notify(event)" in docs/api.md (D17, D20). */
export type NotifyEvent = {
  action: 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  docType: 'QUOTATION' | 'INVOICE' | 'RECEIPT';
  docId: string;
  docNumber: string;
  actorId: string; // who did the action
  ownerId: string; // created_by of the document
  reason?: string; // for REJECTED
};
