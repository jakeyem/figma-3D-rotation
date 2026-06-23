import { describe, it, expect } from "vitest";
import { mat3FromQuat, linear2x2 } from "../../src/math/matrix";
import { identity, fromAxisAngle } from "../../src/math/quaternion";

const close = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;

describe("matrix", () => {
  it("identity quat -> identity 2x2", () => {
    const m = linear2x2(mat3FromQuat(identity()));
    expect(close(m.a, 1)).toBe(true);
    expect(close(m.b, 0)).toBe(true);
    expect(close(m.c, 0)).toBe(true);
    expect(close(m.d, 1)).toBe(true);
  });

  it("Z rotation 90deg is a pure 2D rotation in the 2x2", () => {
    const m = linear2x2(mat3FromQuat(fromAxisAngle([0, 0, 1], Math.PI / 2)));
    expect(close(m.a, 0)).toBe(true);
    expect(close(m.b, 1)).toBe(true);
    expect(close(m.c, -1)).toBe(true);
    expect(close(m.d, 0)).toBe(true);
  });

  it("Y rotation 90deg collapses width to zero (a -> 0)", () => {
    const m = linear2x2(mat3FromQuat(fromAxisAngle([0, 1, 0], Math.PI / 2)));
    expect(close(m.a, 0)).toBe(true);
    expect(close(m.d, 1)).toBe(true);
  });
});
