import { describe, expect, it } from "vitest";
import { maxPercent, shareOfSubtotal } from "./percent-share";

// D22: an invoice takes a percent of the quotation subtotal. The server rounds half up.
describe("shareOfSubtotal", () => {
  it("takes the percent of the subtotal", () => {
    expect(shareOfSubtotal("63500.00", "40")).toBe("25400.00");
    expect(shareOfSubtotal("63500.00", "60")).toBe("38100.00");
  });
  it("rounds half up", () => {
    expect(shareOfSubtotal("0.05", "50")).toBe("0.03"); // 0.025 -> 0.03
    expect(shareOfSubtotal("100.00", "33.33")).toBe("33.33");
  });
  it("is null for a bad amount", () => {
    expect(shareOfSubtotal("x", "40")).toBeNull();
    expect(shareOfSubtotal("100", "")).toBeNull();
  });
});

describe("maxPercent", () => {
  it("is 100.00 when everything fits", () => {
    expect(maxPercent("1000.00", "1000.00")).toBe("100.00");
    expect(maxPercent("1000.00", "5000.00")).toBe("100.00");
  });
  it("rounds down so the share never goes over what is left", () => {
    expect(maxPercent("63500.00", "38100.00")).toBe("60.00");
    expect(maxPercent("300.00", "100.00")).toBe("33.33");
  });
  it("is 0.00 when nothing is left", () => {
    expect(maxPercent("1000.00", "0.00")).toBe("0.00");
  });
  it("is null for a zero subtotal or bad input", () => {
    expect(maxPercent("0.00", "10.00")).toBeNull();
    expect(maxPercent("abc", "10")).toBeNull();
  });
});
