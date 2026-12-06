import { describe, it, expect } from "vitest";
import { formatOMR, formatOMRWithLabel, roundOMR } from "@/lib/currency";
import { numberToWords } from "@/lib/number-to-words";

describe("OMR 3-decimal currency helpers", () => {
  it("rounds and formats OMR values cleanly to 3 decimal places", () => {
    expect(formatOMR(15)).toBe("15.000");
    expect(formatOMR(12.3)).toBe("12.300");
    expect(formatOMR(12.3456)).toBe("12.346");
    expect(formatOMR(-0)).toBe("0.000");
    expect(formatOMR(null)).toBe("0.000");
    expect(formatOMR("NaN")).toBe("0.000");
    expect(roundOMR(-0.0001)).toBe(0);
    expect(formatOMRWithLabel(8.5)).toBe("OMR 8.500");
  });

  it("converts OMR + Baisa (3 decimals) to words without 1000-Baisa overflow", () => {
    expect(numberToWords(0)).toBe("Zero");
    expect(numberToWords(12.345)).toBe(
      "Twelve Rials and Three Hundred and Forty Five Baisa only",
    );
    expect(numberToWords(10.9999)).toBe("Eleven Rials only");
  });
});
