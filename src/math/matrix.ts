import type { Quat } from "./quaternion";

export type Mat3 = number[]; // row-major, length 9
export interface Linear2x2 { a: number; b: number; c: number; d: number }

export const mat3FromQuat = (q: Quat): Mat3 => {
  const [x, y, z, w] = q;
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y),
  ];
};

// Orthographic projection: top-left 2x2 mapped to Figma's a/b/c/d convention.
export const linear2x2 = (m: Mat3): Linear2x2 => ({
  a: m[0], // R00
  c: m[1], // R01
  b: m[3], // R10
  d: m[4], // R11
});
