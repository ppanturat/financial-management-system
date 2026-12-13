import { describe, expect, it } from "vitest";
import { estimateTotals } from "./invoice-estimate";

// Same rules as backend/src/common/totals.ts: each line and the VAT round half up to 2 places.
describe("estimateTotals", () => {
  it("adds lines, VAT and total", () => {
    const e = estimateTotals(
      [
        { quantity: "2", unitPrice: "1999.99" },
        { quantity: "1", unitPrice: "280.00" },
      ],
      "7",
    );
    expect(e.lines).toEqual(["3999.98", "280.00"]);
    expect(e.subtotal).toBe("4279.98");
    expect(e.vatAmount).toBe("299.60"); // 299.5986 rounds up
    expect(e.total).toBe("4579.58");
  });

  it("rounds each line half up", () => {
    expect(estimateTotals([{ quantity: "0.5", unitPrice: "0.05" }], "0").lines).toEqual(["0.03"]);
  });

  it("leaves a row empty until it is a valid amount, and does not count it", () => {
    const e = estimateTotals(
      [
        { quantity: "", unitPrice: "100" },
        { quantity: "1", unitPrice: "100" },
      ],
      "7",
    );
    expect(e.lines).toEqual([null, "100.00"]);
    expect(e.subtotal).toBe("100.00");
    expect(e.total).toBe("107.00");
  });

  it("treats a bad VAT rate as 0", () => {
    expect(estimateTotals([{ quantity: "1", unitPrice: "100" }], "abc").vatAmount).toBe("0.00");
  });

  it("is zero for no items", () => {
    expect(estimateTotals([], "7").total).toBe("0.00");
  });
});
