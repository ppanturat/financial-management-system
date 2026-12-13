import { describe, expect, it } from "vitest";
import { baht, formatDateTime } from "./format";

describe("baht", () => {
  it("adds the symbol", () => {
    expect(baht("10700")).toBe("฿10,700.00");
  });
});

describe("formatDateTime (Bangkok time, D16)", () => {
  it("shows DD/MM/YYYY HH:mm", () => {
    expect(formatDateTime("2026-12-12T07:05:00.000Z")).toBe("12/12/2026 14:05");
  });
  it("rolls over midnight in Bangkok", () => {
    expect(formatDateTime("2026-12-11T17:00:00.000Z")).toBe("12/12/2026 00:00");
  });
  it("is empty for nothing or garbage", () => {
    expect(formatDateTime(null)).toBe("");
    expect(formatDateTime("nope")).toBe("");
  });
});
