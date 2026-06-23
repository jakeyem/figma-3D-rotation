import { describe, it, expect } from "vitest";
import { mat3FromQuat, linear2x2 } from "../../src/math/matrix";
import { affineAroundCenter } from "../../src/math/matrix";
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

describe("affineAroundCenter", () => {
  const baseline: [[number, number, number], [number, number, number]] = [
    [1, 0, 100],
    [0, 1, 50],
  ];

  it("identity 2x2 returns the baseline unchanged", () => {
    const t = affineAroundCenter({ a: 1, b: 0, c: 0, d: 1 }, baseline, 40, 20);
    expect(t[0][2]).toBeCloseTo(100, 9);
    expect(t[1][2]).toBeCloseTo(50, 9);
    expect(t[0][0]).toBeCloseTo(1, 9);
    expect(t[1][1]).toBeCloseTo(1, 9);
  });

  it("keeps the node center fixed under rotation", () => {
    const rot = { a: 0, b: 1, c: -1, d: 0 };
    const t = affineAroundCenter(rot, baseline, 40, 20);
    const cx = 40 / 2, cy = 20 / 2;
    const px = t[0][0] * cx + t[0][1] * cy + t[0][2];
    const py = t[1][0] * cx + t[1][1] * cy + t[1][2];
    const bx = baseline[0][0] * cx + baseline[0][1] * cy + baseline[0][2];
    const by = baseline[1][0] * cx + baseline[1][1] * cy + baseline[1][2];
    expect(px).toBeCloseTo(bx, 9);
    expect(py).toBeCloseTo(by, 9);
  });
});
