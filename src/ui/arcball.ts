import { fromAxisAngle, multiply, type Quat } from "../math/quaternion";

export const DEG_PER_PX = 0.6;

const toRad = (deg: number) => (deg * Math.PI) / 180;

// Incremental rotation from a pointer delta (screen space).
export const dragToQuat = (dx: number, dy: number): Quat => {
  const qy = fromAxisAngle([0, 1, 0], toRad(dx * DEG_PER_PX));
  const qx = fromAxisAngle([1, 0, 0], toRad(dy * DEG_PER_PX));
  return multiply(qy, qx);
};

export const applyDrag = (current: Quat, dx: number, dy: number): Quat =>
  multiply(dragToQuat(dx, dy), current);
