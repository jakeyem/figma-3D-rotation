import { describe, it, expect } from "vitest";
import { hitAxis } from "../../src/ui/handles";
import { RING_RADIUS, ARROW_LEN } from "../../src/ui/gizmo";
import { mat3FromQuat } from "../../src/math/matrix";
import { identity } from "../../src/math/quaternion";

// Identity: X arrow points +x, Y arrow points +y, Z arrow is zero-length.
const I = mat3FromQuat(identity());

describe("hitAxis", () => {
  it("grabs the X arrow near its endpoint", () => {
    expect(hitAxis(ARROW_LEN * 0.9, 0, I, 1)).toBe("x");
  });

  it("grabs the Y arrow near its endpoint", () => {
    expect(hitAxis(0, ARROW_LEN * 0.9, I, 1)).toBe("y");
  });

  it("returns null in the center arcball zone", () => {
    expect(hitAxis(3, 3, I, 1)).toBeNull();
  });

  it("falls back to Z at the ring radius", () => {
    expect(hitAxis(RING_RADIUS, 0, I, 1)).toBe("z");
  });

  it("scales hit-testing with zoom", () => {
    expect(hitAxis(ARROW_LEN * 2 * 0.9, 0, I, 2)).toBe("x");
    expect(hitAxis(RING_RADIUS * 2, 0, I, 2)).toBe("z");
  });

  it("misses everything in empty space", () => {
    expect(hitAxis(500, 500, I, 1)).toBeNull();
  });
});
