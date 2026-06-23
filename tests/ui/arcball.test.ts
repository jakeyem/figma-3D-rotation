import { describe, it, expect } from "vitest";
import { dragToQuat, applyDrag, DEG_PER_PX } from "../../src/ui/arcball";
import { identity, fromAxisAngle, type Quat } from "../../src/math/quaternion";

const quatClose = (a: Quat, b: Quat, eps = 1e-9) =>
  a.every((v, i) => Math.abs(v - b[i]) < eps);

describe("arcball", () => {
  it("zero drag yields identity", () => {
    expect(quatClose(dragToQuat(0, 0), identity())).toBe(true);
  });

  it("horizontal drag rotates about Y by dx*DEG_PER_PX", () => {
    const dx = 10;
    const angle = (dx * DEG_PER_PX * Math.PI) / 180;
    const expected = fromAxisAngle([0, 1, 0], angle);
    expect(quatClose(dragToQuat(dx, 0), expected)).toBe(true);
  });

  it("applyDrag premultiplies onto the current orientation", () => {
    const current = fromAxisAngle([0, 0, 1], 0.5);
    const inc = dragToQuat(5, -3);
    const out = applyDrag(current, 5, -3);
    const [ix, iy, iz, iw] = inc;
    const [cx, cy, cz, cw] = current;
    const expected: Quat = [
      iw * cx + ix * cw + iy * cz - iz * cy,
      iw * cy - ix * cz + iy * cw + iz * cx,
      iw * cz + ix * cy - iy * cx + iz * cw,
      iw * cw - ix * cx - iy * cy - iz * cz,
    ];
    expect(quatClose(out, expected)).toBe(true);
  });
});
