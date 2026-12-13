import { describe, expect, it } from "vitest";
import { centsToString, toCents } from "./money";

describe("toCents", () => {
  it.each([
    ["10700.00", 1070000],
    ["10700", 1070000],
    ["0.5", 50],
    ["0.05", 5],
    ["  12.34 ", 1234],
  ])("reads %s as %d cents", (input, cents) => {
    expect(toCents(input)).toBe(cents);
  });

  it.each(["", "abc", "1.234", "-5", "1,000.00", "12345678901", "1."])("rejects %j", (input) => {
    expect(toCents(input)).toBeNull();
  });
});

describe("centsToString", () => {
  it("pads to 2 decimals", () => {
    expect(centsToString(1070000)).toBe("10700.00");
    expect(centsToString(5)).toBe("0.05");
    expect(centsToString(0)).toBe("0.00");
  });
  it("keeps the sign", () => {
    expect(centsToString(-1250)).toBe("-12.50");
  });
});
