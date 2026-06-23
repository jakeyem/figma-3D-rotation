import { describe, it, expect } from "vitest";
import { clampZoom, zoomBy, ZOOM_MIN, ZOOM_MAX } from "../../src/ui/zoom";

describe("zoom", () => {
  it("clamps within [ZOOM_MIN, ZOOM_MAX]", () => {
    expect(clampZoom(100)).toBe(ZOOM_MAX);
    expect(clampZoom(0)).toBe(ZOOM_MIN);
    expect(clampZoom(1)).toBe(1);
  });

  it("zoomBy multiplies and clamps", () => {
    expect(zoomBy(1, 2)).toBe(2);
    expect(zoomBy(2, 0.5)).toBe(1);
    expect(zoomBy(1, 1000)).toBe(ZOOM_MAX);
    expect(zoomBy(1, 0.0001)).toBe(ZOOM_MIN);
  });
});
