import { describe, it, expect } from "vitest";
import {
  identity, multiply, fromAxisAngle, fromEuler, toEuler, type Quat,
} from "../../src/math/quaternion";

const close = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;
const quatClose = (a: Quat, b: Quat, eps = 1e-9) =>
  a.every((v, i) => close(v, b[i], eps));

describe("quaternion", () => {
  it("identity is [0,0,0,1]", () => {
    expect(identity()).toEqual([0, 0, 0, 1]);
  });

  it("multiply by identity returns the same quat", () => {
    const q = fromAxisAngle([0, 1, 0], 0.7);
    expect(quatClose(multiply(identity(), q), q)).toBe(true);
  });

  it("fromAxisAngle 90deg about X", () => {
    const q = fromAxisAngle([1, 0, 0], Math.PI / 2);
    const s = Math.SQRT1_2;
    expect(quatClose(q, [s, 0, 0, s])).toBe(true);
  });

  it("fromEuler/toEuler round-trips for moderate angles", () => {
    const rx = 0.3, ry = -0.5, rz = 0.9;
    const e = toEuler(fromEuler(rx, ry, rz));
    expect(close(e.rx, rx, 1e-6)).toBe(true);
    expect(close(e.ry, ry, 1e-6)).toBe(true);
    expect(close(e.rz, rz, 1e-6)).toBe(true);
  });
});
