import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusBadge, type DocumentStatus } from "./status-badge";

describe("StatusBadge", () => {
  it.each<[DocumentStatus, string]>([
    ["DRAFT", "Draft"],
    ["SUBMITTED", "Submitted"],
    ["APPROVED", "Approved"],
    ["REJECTED", "Rejected"],
  ])("shows %s as %s", (status, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeTruthy();
  });
});
