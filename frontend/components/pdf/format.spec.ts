import { describe, expect, it } from "vitest";
import { daysBetween, formatDate, formatMoney, formatQty } from "./format";

describe("formatDate (DD/MM/YYYY, Bangkok time, D16)", () => {
  it("does not shift a date-only value", () => {
    expect(formatDate("2026-12-11")).toBe("11/12/2026");
  });
  it("converts a timestamp to Bangkok time", () => {
    expect(formatDate("2026-12-11T20:00:00.000Z")).toBe("12/12/2026"); // 03:00 next day in Bangkok
    expect(formatDate("2026-12-11T16:59:59.000Z")).toBe("11/12/2026");
  });
  it("is empty for nothing or garbage", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate(undefined)).toBe("");
    expect(formatDate("")).toBe("");
    expect(formatDate("not a date")).toBe("");
  });
});

describe("formatMoney", () => {
  it("shows 2 decimals and thousands separators", () => {
    expect(formatMoney("10700")).toBe("10,700.00");
    expect(formatMoney("10700.5")).toBe("10,700.50");
    expect(formatMoney("0")).toBe("0.00");
  });
  it("is empty for nothing and echoes non-numbers", () => {
    expect(formatMoney(null)).toBe("");
    expect(formatMoney("")).toBe("");
    expect(formatMoney("abc")).toBe("abc");
  });
});

describe("formatQty", () => {
  it("does not force decimals", () => {
    expect(formatQty("1")).toBe("1");
    expect(formatQty("2.5")).toBe("2.5");
    expect(formatQty("1000")).toBe("1,000");
  });
  it("is empty for nothing", () => {
    expect(formatQty(undefined)).toBe("");
  });
});

describe("daysBetween", () => {
  it("counts whole days", () => {
    expect(daysBetween("2026-12-01", "2026-12-31")).toBe(30);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });
  it("is null when a date is not YYYY-MM-DD", () => {
    expect(daysBetween("2026-12-01T00:00:00Z", "2026-12-31")).toBeNull();
  });
});
