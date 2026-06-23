export type Quat = [number, number, number, number]; // [x, y, z, w]
export type Vec3 = [number, number, number];
export interface Euler { rx: number; ry: number; rz: number } // radians

export const identity = (): Quat => [0, 0, 0, 1];

export const multiply = (a: Quat, b: Quat): Quat => {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
};

export const fromAxisAngle = (axis: Vec3, angle: number): Quat => {
  const h = angle / 2;
  const s = Math.sin(h);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(h)];
};

// Orientation R = Rz * Ry * Rx  =>  q = qz ⊗ qy ⊗ qx
export const fromEuler = (rx: number, ry: number, rz: number): Quat => {
  const qx = fromAxisAngle([1, 0, 0], rx);
  const qy = fromAxisAngle([0, 1, 0], ry);
  const qz = fromAxisAngle([0, 0, 1], rz);
  return multiply(qz, multiply(qy, qx));
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Inverse of fromEuler for order Rz*Ry*Rx (ZYX).
export const toEuler = (q: Quat): Euler => {
  const [x, y, z, w] = q;
  const r00 = 1 - 2 * (y * y + z * z);
  const r10 = 2 * (x * y + w * z);
  const r20 = 2 * (x * z - w * y);
  const r21 = 2 * (y * z + w * x);
  const r22 = 1 - 2 * (x * x + y * y);
  const ry = Math.asin(clamp(-r20, -1, 1));
  if (Math.abs(r20) < 0.999999) {
    return { rx: Math.atan2(r21, r22), ry, rz: Math.atan2(r10, r00) };
  }
  const r01 = 2 * (x * y - w * z);
  const r11 = 1 - 2 * (x * x + z * z);
  // At a pole rx and rz are coupled; the recovery sign depends on which pole (sign of r20).
  const rx = r20 < 0 ? Math.atan2(r01, r11) : Math.atan2(-r01, r11);
  return { rx, ry, rz: 0 };
};
