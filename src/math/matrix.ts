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

export type Affine = [[number, number, number], [number, number, number]];

// Multiply two affine transforms expressed as 2x3 (implicit [0,0,1] row).
const mulAffine = (p: Affine, q: Affine): Affine => [
  [
    p[0][0] * q[0][0] + p[0][1] * q[1][0],
    p[0][0] * q[0][1] + p[0][1] * q[1][1],
    p[0][0] * q[0][2] + p[0][1] * q[1][2] + p[0][2],
  ],
  [
    p[1][0] * q[0][0] + p[1][1] * q[1][0],
    p[1][0] * q[0][1] + p[1][1] * q[1][1],
    p[1][0] * q[0][2] + p[1][1] * q[1][2] + p[1][2],
  ],
];

export const affineAroundCenter = (
  m: Linear2x2,
  baseline: Affine,
  width: number,
  height: number,
): Affine => {
  const cx = width / 2;
  const cy = height / 2;
  const toCenter: Affine = [[1, 0, -cx], [0, 1, -cy]];
  const linear: Affine = [[m.a, m.c, 0], [m.b, m.d, 0]];
  const fromCenter: Affine = [[1, 0, cx], [0, 1, cy]];
  return mulAffine(baseline, mulAffine(fromCenter, mulAffine(linear, toCenter)));
};
