import { describe, it, expect } from "vitest";
import { parseAngle, formatAngle } from "../../src/ui/fields";

describe("fields", () => {
  it("formats with sign, one decimal, degree sign", () => {
    expect(formatAngle(360)).toBe("+360.0°");
    expect(formatAngle(-90)).toBe("-90.0°");
    expect(formatAngle(0)).toBe("+0.0°");
  });

  it("parses numbers, signs, and stray degree symbols", () => {
    expect(parseAngle("45")).toBe(45);
    expect(parseAngle("-90.0°")).toBe(-90);
    expect(parseAngle("  +12 ")).toBe(12);
  });

  it("clamps to [-360, 360]", () => {
    expect(parseAngle("999")).toBe(360);
    expect(parseAngle("-999")).toBe(-360);
  });

  it("returns null for junk", () => {
    expect(parseAngle("abc")).toBeNull();
    expect(parseAngle("")).toBeNull();
  });
});
