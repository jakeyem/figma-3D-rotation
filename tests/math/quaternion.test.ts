import { describe, it, expect } from "vitest";
import {
  identity, multiply, fromAxisAngle, fromEuler, toEuler, type Quat,
} from "../../src/math/quaternion";
import { mat3FromQuat } from "../../src/math/matrix";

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

describe("toEuler gimbal poles", () => {
  const matClose = (q1: Quat, q2: Quat, eps = 1e-6) => {
    const m1 = mat3FromQuat(q1);
    const m2 = mat3FromQuat(q2);
    return m1.every((v, i) => Math.abs(v - m2[i]) < eps);
  };
  const roundTripMatchesOrientation = (rx: number, ry: number, rz: number) => {
    const q = fromEuler(rx, ry, rz);
    const e = toEuler(q);
    const q2 = fromEuler(e.rx, e.ry, e.rz);
    return matClose(q, q2);
  };

  it("reconstructs orientation at +pi/2 pole with nonzero rz", () => {
    expect(roundTripMatchesOrientation(0.4, Math.PI / 2, 1.2)).toBe(true);
    expect(roundTripMatchesOrientation(1.0, Math.PI / 2, 0.0)).toBe(true);
  });

  it("reconstructs orientation at -pi/2 pole with nonzero rz", () => {
    expect(roundTripMatchesOrientation(0.3, -Math.PI / 2, 0.9)).toBe(true);
  });
});
