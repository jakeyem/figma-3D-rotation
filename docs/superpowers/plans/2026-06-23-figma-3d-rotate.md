# Figma 3D Rotate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Figma plugin that rotates a selected shape/text layer in 3D (X/Y/Z) and writes the result back as an orthographic affine+shear transform so the layer stays fully editable.

**Architecture:** A pure, unit-tested math core (quaternion → 3×3 rotation → orthographic 2×2 → Figma affine about node center) is shared by a sandbox main thread (selection, PNG export, apply, reset) and a vanilla-TS UI iframe (arcball preview, gizmo overlay, three synced numeric fields, Reset/Apply). Quaternion is the orientation source of truth; Euler fields are a decomposition for display.

**Tech Stack:** TypeScript, Figma Plugin API (`@figma/plugin-typings`), esbuild (bundles `main` + inlines UI JS/CSS into a single `dist/ui.html`), Vitest for the math/logic units.

Spec: `docs/superpowers/specs/2026-06-23-figma-3d-rotate-design.md`

---

## File Structure

```
manifest.json                   # Figma plugin manifest
package.json                    # deps + scripts
tsconfig.json                   # TS config incl. Figma typings
build.mjs                       # esbuild: dist/main.js + dist/ui.html
vitest.config.ts                # test config
src/
  main.ts                       # sandbox thread (wiring; manually verified)
  shared/messages.ts            # typed UI <-> main message contracts
  math/quaternion.ts            # quat + Euler ops (TDD)
  math/matrix.ts                # mat3 from quat, 2x2 extract, affine compose (TDD)
  ui/index.html                 # UI markup w/ <!--CSS--> + <!--SCRIPT--> slots
  ui/styles.css                 # tokens from mockup
  ui/arcball.ts                 # pointer delta -> quaternion (TDD)
  ui/fields.ts                  # parse/format/clamp angles (TDD)
  ui/gizmo.ts                   # canvas render: image + axis arrows + Z ring
  ui/ui.ts                      # bootstrap + state + message passing (wiring)
tests/
  math/quaternion.test.ts
  math/matrix.test.ts
  ui/arcball.test.ts
  ui/fields.test.ts
```

Conventions: named exports only; angles stored internally in **radians**, displayed in **degrees**; quaternion is the tuple `[x, y, z, w]`.

---

## Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `manifest.json`, `build.mjs`, `vitest.config.ts`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "figma-3d-rotate",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "node build.mjs",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "devDependencies": {
    "@figma/plugin-typings": "^1.100.0",
    "esbuild": "^0.23.0",
    "typescript": "^5.5.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2017",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noImplicitAny": true,
    "lib": ["ES2017", "DOM"],
    "typeRoots": ["node_modules/@figma", "node_modules/@types"],
    "skipLibCheck": true
  },
  "include": ["src", "tests", "build.mjs"]
}
```

- [ ] **Step 3: Create `manifest.json`**

```json
{
  "name": "3D Rotate",
  "id": "figma-3d-rotate",
  "api": "1.0.0",
  "main": "dist/main.js",
  "ui": "dist/ui.html",
  "editorType": ["figma"],
  "networkAccess": { "allowedDomains": ["none"] }
}
```

- [ ] **Step 4: Create `build.mjs`**

```js
import * as esbuild from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "fs";

mkdirSync("dist", { recursive: true });

// Sandbox main thread bundle.
await esbuild.build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  outfile: "dist/main.js",
  target: "es2017",
});

// UI bundle -> inline into a single HTML file (Figma requires one HTML doc).
const ui = await esbuild.build({
  entryPoints: ["src/ui/ui.ts"],
  bundle: true,
  write: false,
  target: "es2017",
});
const js = ui.outputFiles[0].text;
const css = readFileSync("src/ui/styles.css", "utf8");
const html = readFileSync("src/ui/index.html", "utf8")
  .replace("<!--CSS-->", `<style>${css}</style>`)
  .replace("<!--SCRIPT-->", `<script>${js}</script>`);
writeFileSync("dist/ui.html", html);

console.log("Build complete: dist/main.js, dist/ui.html");
```

- [ ] **Step 5: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
```

- [ ] **Step 6: Install dependencies**

Run: `npm install`
Expected: `node_modules` populated, no errors.

- [ ] **Step 7: Commit**

```bash
git add package.json tsconfig.json manifest.json build.mjs vitest.config.ts package-lock.json
git commit -m "chore: scaffold figma 3d rotate plugin"
```

---

## Task 2: Quaternion + Euler math

**Files:**
- Create: `src/math/quaternion.ts`
- Test: `tests/math/quaternion.test.ts`

Type: `export type Quat = [number, number, number, number]; // [x, y, z, w]`
Euler order is fixed: `R = Rz · Ry · Rx` (apply X, then Y, then Z). Angles in radians.

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/math/quaternion.test.ts`
Expected: FAIL — cannot resolve `../../src/math/quaternion`.

- [ ] **Step 3: Write minimal implementation**

```ts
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
  // Row-major 3x3 entries we need.
  const r00 = 1 - 2 * (y * y + z * z);
  const r10 = 2 * (x * y + w * z);
  const r20 = 2 * (x * z - w * y);
  const r21 = 2 * (y * z + w * x);
  const r22 = 1 - 2 * (x * x + y * y);
  const ry = Math.asin(clamp(-r20, -1, 1));
  if (Math.abs(r20) < 0.999999) {
    return { rx: Math.atan2(r21, r22), ry, rz: Math.atan2(r10, r00) };
  }
  // Gimbal lock: fix rz = 0, recover rx.
  const r01 = 2 * (x * y - w * z);
  const r11 = 1 - 2 * (x * x + z * z);
  return { rx: Math.atan2(-r01, r11), ry, rz: 0 };
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/math/quaternion.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/math/quaternion.ts tests/math/quaternion.test.ts
git commit -m "feat: quaternion and euler math core"
```

---

## Task 3: Matrix — quat to 3×3 and orthographic 2×2

**Files:**
- Create: `src/math/matrix.ts`
- Test: `tests/math/matrix.test.ts`

Figma `Transform` is `[[a, c, e], [b, d, f]]` where `x' = a*x + c*y + e`, `y' = b*x + d*y + f`.
Orthographic projection of R = top-left 2×2: `a=R00, c=R01, b=R10, d=R11`.

- [ ] **Step 1: Write the failing test**

```ts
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
    expect(close(m.a, 0)).toBe(true); // x-basis projects to a vertical line
    expect(close(m.d, 1)).toBe(true); // y unaffected
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/math/matrix.test.ts`
Expected: FAIL — cannot resolve `../../src/math/matrix`.

- [ ] **Step 3: Write minimal implementation**

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/math/matrix.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/math/matrix.ts tests/math/matrix.test.ts
git commit -m "feat: quaternion to orthographic 2x2 projection"
```

---

## Task 4: Affine compose about node center

**Files:**
- Modify: `src/math/matrix.ts`
- Test: `tests/math/matrix.test.ts`

Figma `Transform` = `[[a, c, e], [b, d, f]]`. We compute
`result = baseline · T(center) · M · T(-center)` where `M` is the `Linear2x2`
extended to affine, `center = [w/2, h/2]` in local coords. This rotates the layer
about its own center within the baseline frame, keeping the center pixel fixed.

- [ ] **Step 1: Write the failing test (append to `tests/math/matrix.test.ts`)**

```ts
import { affineAroundCenter } from "../../src/math/matrix";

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
    // 90deg Z rotation about center; center maps to same parent point.
    const rot = { a: 0, b: 1, c: -1, d: 0 };
    const t = affineAroundCenter(rot, baseline, 40, 20);
    const cx = 40 / 2, cy = 20 / 2;
    // Apply result transform to local center -> should equal baseline*center.
    const px = t[0][0] * cx + t[0][1] * cy + t[0][2];
    const py = t[1][0] * cx + t[1][1] * cy + t[1][2];
    const bx = baseline[0][0] * cx + baseline[0][1] * cy + baseline[0][2];
    const by = baseline[1][0] * cx + baseline[1][1] * cy + baseline[1][2];
    expect(px).toBeCloseTo(bx, 9);
    expect(py).toBeCloseTo(by, 9);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/math/matrix.test.ts`
Expected: FAIL — `affineAroundCenter` is not exported.

- [ ] **Step 3: Write minimal implementation (append to `src/math/matrix.ts`)**

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/math/matrix.test.ts`
Expected: PASS (5 tests total).

- [ ] **Step 5: Commit**

```bash
git add src/math/matrix.ts tests/math/matrix.test.ts
git commit -m "feat: affine compose about node center"
```

---

## Task 5: Arcball — pointer drag to quaternion

**Files:**
- Create: `src/ui/arcball.ts`
- Test: `tests/ui/arcball.test.ts`

Model: horizontal drag rotates about screen **Y** (ry), vertical drag about screen
**X** (rx). The increment is premultiplied so it acts in screen/world space:
`next = qInc ⊗ current`. Sensitivity is degrees per pixel.

- [ ] **Step 1: Write the failing test**

```ts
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
    // applyDrag === multiply(inc, current)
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ui/arcball.test.ts`
Expected: FAIL — cannot resolve `../../src/ui/arcball`.

- [ ] **Step 3: Write minimal implementation**

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ui/arcball.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/ui/arcball.ts tests/ui/arcball.test.ts
git commit -m "feat: arcball drag-to-quaternion"
```

---

## Task 6: Field parsing/formatting

**Files:**
- Create: `src/ui/fields.ts`
- Test: `tests/ui/fields.test.ts`

Fields display degrees as `+360.0°` (always signed, one decimal). Parsing accepts
optional sign/°/whitespace, clamps to −360…360, returns `null` for non-numbers.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { parseAngle, formatAngle } from "../../src/ui/fields";

describe("fields", () => {
  it("formats with sign, one decimal, degree sign", () => {
    expect(formatAngle(360)).toBe("+360.0°");
    expect(formatAngle(-90)).toBe("-90.0°");
    expect(formatAngle(0)).toBe("+0.0°");
  });

  it("parses numbers, signs, and stray degree symbols", () => {
    expect(parseAngle("45")).toBe(45);
    expect(parseAngle("-90.0°")).toBe(-90);
    expect(parseAngle("  +12 ")).toBe(12);
  });

  it("clamps to [-360, 360]", () => {
    expect(parseAngle("999")).toBe(360);
    expect(parseAngle("-999")).toBe(-360);
  });

  it("returns null for junk", () => {
    expect(parseAngle("abc")).toBeNull();
    expect(parseAngle("")).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ui/fields.test.ts`
Expected: FAIL — cannot resolve `../../src/ui/fields`.

- [ ] **Step 3: Write minimal implementation**

```ts
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const formatAngle = (deg: number): string => {
  const sign = deg < 0 ? "-" : "+";
  return `${sign}${Math.abs(deg).toFixed(1)}°`;
};

export const parseAngle = (raw: string): number | null => {
  const cleaned = raw.replace(/[°\s]/g, "");
  if (cleaned === "" || cleaned === "+" || cleaned === "-") return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return clamp(n, -360, 360);
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ui/fields.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/ui/fields.ts tests/ui/fields.test.ts
git commit -m "feat: angle field parse/format"
```

---

## Task 7: Shared message contracts

**Files:**
- Create: `src/shared/messages.ts`

- [ ] **Step 1: Create the message types**

```ts
import type { Quat } from "../math/quaternion";

// UI -> main
export type UIToMain =
  | { type: "REQUEST_SELECTION" }
  | { type: "APPLY"; quat: Quat }
  | { type: "RESET" };

// main -> UI
export type MainToUI =
  | {
      type: "SELECTION";
      width: number;
      height: number;
      imageBytes: Uint8Array; // PNG
    }
  | { type: "APPLIED" }
  | { type: "ERROR"; message: string };
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/shared/messages.ts
git commit -m "feat: typed UI<->main message contracts"
```

---

## Task 8: Main thread (sandbox)

**Files:**
- Create: `src/main.ts`

Manually verified inside Figma (no unit tests — depends on the Figma runtime). The
transform math it calls is already covered by Tasks 2–4.

- [ ] **Step 1: Implement `src/main.ts`**

```ts
import type { UIToMain, MainToUI } from "./shared/messages";
import { mat3FromQuat, linear2x2, affineAroundCenter, type Affine } from "./math/matrix";

const SUPPORTED = new Set([
  "RECTANGLE", "ELLIPSE", "POLYGON", "STAR", "VECTOR", "LINE",
  "TEXT", "FRAME", "GROUP", "COMPONENT", "INSTANCE", "BOOLEAN_OPERATION",
]);

figma.showUI(__html__, { width: 374, height: 560 });

const post = (msg: MainToUI) => figma.ui.postMessage(msg);

interface Baseline { id: string; transform: Affine; width: number; height: number }
let baseline: Baseline | null = null;

const getSingleSupported = (): SceneNode | null => {
  const sel = figma.currentPage.selection;
  if (sel.length !== 1) return null;
  return SUPPORTED.has(sel[0].type) ? sel[0] : null;
};

const sendSelection = async () => {
  const node = getSingleSupported();
  if (!node) {
    baseline = null;
    post({ type: "ERROR", message: "Select a single shape or text layer." });
    return;
  }
  // Capture the un-rotated baseline once per node; persist for Reset across reopens.
  const stored = node.getPluginData("baseline");
  const t = node.relativeTransform as Affine;
  if (stored && JSON.parse(stored).id === node.id) {
    baseline = JSON.parse(stored) as Baseline;
  } else {
    baseline = { id: node.id, transform: t, width: node.width, height: node.height };
    node.setPluginData("baseline", JSON.stringify(baseline));
  }
  const bytes = await node.exportAsync({ format: "PNG", constraint: { type: "SCALE", value: 2 } });
  post({ type: "SELECTION", width: node.width, height: node.height, imageBytes: bytes });
};

figma.ui.onmessage = async (msg: UIToMain) => {
  if (msg.type === "REQUEST_SELECTION") {
    await sendSelection();
  } else if (msg.type === "APPLY") {
    const node = getSingleSupported();
    if (!node || !baseline) {
      post({ type: "ERROR", message: "Select a single shape or text layer." });
      return;
    }
    const m = linear2x2(mat3FromQuat(msg.quat));
    const next = affineAroundCenter(m, baseline.transform, baseline.width, baseline.height);
    node.relativeTransform = next;
    post({ type: "APPLIED" });
  } else if (msg.type === "RESET") {
    const node = getSingleSupported();
    if (node && baseline) {
      node.relativeTransform = baseline.transform;
    }
    post({ type: "APPLIED" });
  }
};

figma.on("selectionchange", () => { void sendSelection(); });
void sendSelection();
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors. (If `node.relativeTransform = next` complains, cast `next as Transform`.)

- [ ] **Step 3: Commit**

```bash
git add src/main.ts
git commit -m "feat: main thread selection/export/apply/reset"
```

---

## Task 9: UI markup + styles

**Files:**
- Create: `src/ui/index.html`
- Create: `src/ui/styles.css`

Tokens from mockup: bg `#212121`; panels/inputs `#454545`; X `#ff4949`, Y `#2aff78`,
Z `#628fff`; Apply `#cf77dd`; white text, 18px; outer radius 30, preview radius 15,
pill radius 49.

- [ ] **Step 1: Create `src/ui/index.html`**

```html
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><!--CSS--></head>
<body>
  <main id="root">
    <div id="preview"><canvas id="canvas"></canvas></div>
    <p id="status" class="status hidden">Select a single shape or text layer.</p>
    <section id="controls">
      <div class="row">
        <label><span class="axis-x">X</span> Rotation</label>
        <input class="pill" id="field-x" value="+0.0°" />
      </div>
      <div class="row">
        <label><span class="axis-y">Y</span> Rotation</label>
        <input class="pill" id="field-y" value="+0.0°" />
      </div>
      <div class="row">
        <label><span class="axis-z">Z</span> Rotation</label>
        <input class="pill" id="field-z" value="+0.0°" />
      </div>
    </section>
    <p class="note">Orthographic 3D — editable, no perspective.</p>
    <hr />
    <div class="actions">
      <button id="reset" class="pill btn">Reset</button>
      <button id="apply" class="pill btn apply">Apply</button>
    </div>
  </main>
  <!--SCRIPT-->
</body>
</html>
```

- [ ] **Step 2: Create `src/ui/styles.css`**

```css
* { box-sizing: border-box; }
body { margin: 0; font-family: "Barlow", system-ui, sans-serif; }
#root {
  background: #212121; color: #fff; border-radius: 30px;
  padding: 15px 15px 30px; display: flex; flex-direction: column; gap: 30px;
}
#preview {
  background: #454545; border-radius: 15px; height: 277px;
  display: flex; align-items: center; justify-content: center; overflow: hidden;
}
#canvas { width: 100%; height: 100%; touch-action: none; cursor: grab; }
#canvas:active { cursor: grabbing; }
.status { text-align: center; color: #bbb; }
.hidden { display: none; }
#controls { display: flex; flex-direction: column; gap: 15px; }
.row { display: flex; align-items: center; justify-content: space-between; }
label { font-size: 18px; }
.axis-x { color: #ff4949; } .axis-y { color: #2aff78; } .axis-z { color: #628fff; }
.pill {
  background: #454545; color: #fff; border: none; border-radius: 49px;
  font-size: 18px; font-family: inherit;
}
input.pill { width: 82px; padding: 10px; text-align: center; }
.note { color: #888; font-size: 12px; margin: -10px 0 0; }
hr { border: none; border-top: 1px solid #3a3a3a; width: 100%; margin: 0; }
.actions { display: flex; gap: 12px; justify-content: flex-end; }
.btn { width: 120px; padding: 10px; cursor: pointer; }
.apply { background: #cf77dd; }
```

- [ ] **Step 3: Commit**

```bash
git add src/ui/index.html src/ui/styles.css
git commit -m "feat: UI markup and styles from mockup"
```

---

## Task 10: Gizmo rendering

**Files:**
- Create: `src/ui/gizmo.ts`

Draws the exported layer image transformed by the orthographic 2×2 (WYSIWYG), then
overlays axis arrows (X red, Y green, Z blue) computed from the rotation matrix, plus
a Z ring. Pure-ish render function taking state; visually verified in Figma.

- [ ] **Step 1: Implement `src/ui/gizmo.ts`**

```ts
import { mat3FromQuat } from "../math/matrix";
import type { Quat } from "../math/quaternion";

export interface GizmoState {
  image: HTMLImageElement | null;
  imgW: number;
  imgH: number;
  quat: Quat;
}

export const drawGizmo = (canvas: HTMLCanvasElement, state: GizmoState) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const cx = W / 2, cy = H / 2;
  const m = mat3FromQuat(state.quat); // row-major 3x3

  // Draw the layer image with the orthographic 2x2 about the canvas center.
  if (state.image && state.imgW && state.imgH) {
    const scale = Math.min((W * 0.7) / state.imgW, (H * 0.7) / state.imgH);
    ctx.save();
    ctx.translate(cx, cy);
    // a=m[0] c=m[1] b=m[3] d=m[4]
    ctx.transform(m[0], m[3], m[1], m[4], 0, 0);
    ctx.scale(scale, scale);
    ctx.drawImage(state.image, -state.imgW / 2, -state.imgH / 2, state.imgW, state.imgH);
    ctx.restore();
  }

  // Axis arrows: project unit axes through R (orthographic: take x,y components).
  const L = 46;
  const arrow = (vx: number, vy: number, color: string) => {
    const ex = cx + vx * L, ey = cy + vy * L;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.beginPath(); ctx.arc(ex, ey, 4, 0, Math.PI * 2); ctx.fill();
  };
  arrow(m[0], m[3], "#ff4949");  // X axis -> column 0
  arrow(m[1], m[4], "#2aff78");  // Y axis -> column 1
  arrow(m[2], m[5], "#628fff");  // Z axis -> column 2

  // Z rotation ring.
  ctx.strokeStyle = "rgba(98,143,255,0.5)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, L + 14, 0, Math.PI * 2); ctx.stroke();
};
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/ui/gizmo.ts
git commit -m "feat: canvas gizmo render (image + axes + Z ring)"
```

---

## Task 11: UI bootstrap + wiring

**Files:**
- Create: `src/ui/ui.ts`

Owns UI state (`quat`), wires arcball drag on the canvas, the Z ring drag, the three
fields (two-way sync via `toEuler`/`fromEuler`), Reset/Apply, and message passing.

- [ ] **Step 1: Implement `src/ui/ui.ts`**

```ts
import { applyDrag, DEG_PER_PX } from "./arcball";
import { drawGizmo, type GizmoState } from "./gizmo";
import { parseAngle, formatAngle } from "./fields";
import { identity, fromAxisAngle, fromEuler, toEuler, multiply, type Quat } from "../math/quaternion";
import type { UIToMain, MainToUI } from "../shared/messages";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $("canvas") as HTMLCanvasElement;
const status = $("status");
const fieldX = $("field-x") as HTMLInputElement;
const fieldY = $("field-y") as HTMLInputElement;
const fieldZ = $("field-z") as HTMLInputElement;

const state: GizmoState = { image: null, imgW: 0, imgH: 0, quat: identity() };

const post = (msg: UIToMain) => parent.postMessage({ pluginMessage: msg }, "*");

const rad2deg = (r: number) => (r * 180) / Math.PI;
const deg2rad = (d: number) => (d * Math.PI) / 180;

const syncFieldsFromQuat = () => {
  const e = toEuler(state.quat);
  fieldX.value = formatAngle(Math.round(rad2deg(e.rx) * 10) / 10);
  fieldY.value = formatAngle(Math.round(rad2deg(e.ry) * 10) / 10);
  fieldZ.value = formatAngle(Math.round(rad2deg(e.rz) * 10) / 10);
};

const render = () => drawGizmo(canvas, state);

const setQuat = (q: Quat) => {
  state.quat = q;
  syncFieldsFromQuat();
  render();
};

// --- Arcball drag on canvas body; Z ring drag near the edge. ---
let dragging: "arc" | "z" | null = null;
let lastX = 0, lastY = 0, lastAngle = 0;

const ringRadius = () => 60; // matches gizmo L+14 in CSS px-ish

canvas.addEventListener("pointerdown", (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  const rect = canvas.getBoundingClientRect();
  const dx = ev.clientX - rect.left - rect.width / 2;
  const dy = ev.clientY - rect.top - rect.height / 2;
  const dist = Math.hypot(dx, dy);
  if (Math.abs(dist - ringRadius()) < 16) {
    dragging = "z";
    lastAngle = Math.atan2(dy, dx);
  } else {
    dragging = "arc";
    lastX = ev.clientX; lastY = ev.clientY;
  }
});

canvas.addEventListener("pointermove", (ev) => {
  if (!dragging) return;
  if (dragging === "arc") {
    const ddx = ev.clientX - lastX;
    const ddy = ev.clientY - lastY;
    lastX = ev.clientX; lastY = ev.clientY;
    setQuat(applyDrag(state.quat, ddx, ddy));
  } else {
    const rect = canvas.getBoundingClientRect();
    const ang = Math.atan2(ev.clientY - rect.top - rect.height / 2, ev.clientX - rect.left - rect.width / 2);
    const dAng = ang - lastAngle;
    lastAngle = ang;
    setQuat(multiply(fromAxisAngle([0, 0, 1], dAng), state.quat));
  }
});

const endDrag = () => { dragging = null; };
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

// --- Fields: rebuild quat from the three Euler values on commit. ---
const commitFields = () => {
  const x = parseAngle(fieldX.value);
  const y = parseAngle(fieldY.value);
  const z = parseAngle(fieldZ.value);
  if (x === null || y === null || z === null) { syncFieldsFromQuat(); return; }
  setQuat(fromEuler(deg2rad(x), deg2rad(y), deg2rad(z)));
};
for (const f of [fieldX, fieldY, fieldZ]) {
  f.addEventListener("change", commitFields);
  f.addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") commitFields(); });
}

// --- Buttons ---
$("apply").addEventListener("click", () => post({ type: "APPLY", quat: state.quat }));
$("reset").addEventListener("click", () => {
  setQuat(identity());
  post({ type: "RESET" });
});

// --- Messages from main ---
const setEnabled = (ok: boolean) => {
  status.classList.toggle("hidden", ok);
  ($("apply") as HTMLButtonElement).disabled = !ok;
  ($("reset") as HTMLButtonElement).disabled = !ok;
};

window.onmessage = (event: MessageEvent) => {
  const msg = event.data.pluginMessage as MainToUI;
  if (!msg) return;
  if (msg.type === "SELECTION") {
    const blob = new Blob([msg.imageBytes], { type: "image/png" });
    const img = new Image();
    img.onload = () => {
      state.image = img; state.imgW = msg.width; state.imgH = msg.height;
      setEnabled(true); render();
    };
    img.src = URL.createObjectURL(blob);
  } else if (msg.type === "ERROR") {
    state.image = null; status.textContent = msg.message; setEnabled(false); render();
  }
};

post({ type: "REQUEST_SELECTION" });
syncFieldsFromQuat();
render();
```

- [ ] **Step 2: Build and type-check**

Run: `npm run build && npx tsc --noEmit`
Expected: `dist/main.js` and `dist/ui.html` written; no type errors.

- [ ] **Step 3: Commit**

```bash
git add src/ui/ui.ts
git commit -m "feat: UI bootstrap, arcball/z-ring drag, fields, messaging"
```

---

## Task 12: Full build, manual Figma verification, README

**Files:**
- Create: `README.md`

- [ ] **Step 1: Run the whole test suite**

Run: `npm test`
Expected: all suites pass (quaternion, matrix, arcball, fields).

- [ ] **Step 2: Build**

Run: `npm run build`
Expected: `dist/main.js` and `dist/ui.html` exist.

- [ ] **Step 3: Manual verification in Figma**

In the Figma desktop app: Plugins → Development → Import plugin from manifest →
select `manifest.json`. Then run the plugin and check:
- [ ] With nothing selected: preview shows "Select a single shape or text layer."; Apply disabled.
- [ ] Select one rectangle: it appears in the preview; Apply/Reset enabled.
- [ ] Type `45` in Z, press Enter → preview rotates 45° in plane; field shows `+45.0°`.
- [ ] Type `45` in Y → preview foreshortens horizontally (orthographic), Y axis arrow tilts.
- [ ] Drag on the shape body → tumbles; the three fields update live.
- [ ] Drag the blue ring → Z rotation only.
- [ ] Apply → the rectangle on the canvas matches the preview; double-click still edits it (still a live vector). 
- [ ] Reset → returns to original orientation on canvas and zeroes fields.
- [ ] Repeat with a Text layer: confirm it stays editable after Apply (flag in README if Figma rejects sheared text).

- [ ] **Step 4: Create `README.md`**

```markdown
# 3D Rotate — Figma Plugin

Rotate a selected shape or text layer in 3D (X/Y/Z) while keeping it fully
editable. Uses orthographic projection (no perspective) so the result is a real
affine transform Figma can apply to a live vector.

## Develop
- `npm install`
- `npm run build` — writes `dist/main.js` and `dist/ui.html`
- `npm test` — runs the math/logic unit tests
- Figma → Plugins → Development → Import plugin from manifest → pick `manifest.json`

## Usage
Select one shape/text layer, open the plugin, tumble in the preview or type
X/Y/Z angles (−360…360°), then **Apply**. **Reset** restores the original.

## Limitations
- Orthographic only — no perspective foreshortening.
- Single layer at a time; not inside auto-layout frames.
```

- [ ] **Step 5: Commit**

```bash
git add README.md dist
git commit -m "chore: build output, README, manual verification"
```

---

## Self-Review Notes

- **Spec coverage:** orthographic editable apply (T3/T4/T8); arcball + Z ring (T5/T11); WYSIWYG preview (T10); three synced −360…360 fields (T6/T11); color tokens + buttons (T9); error/no-selection state (T8/T11); Reset via stored baseline + pluginData (T8); math tests (T2–T6); manual checklist + limitations (T12). All spec sections map to a task.
- **No placeholders:** every code step contains complete code; commands have expected output.
- **Type consistency:** `Quat = [x,y,z,w]`, `Linear2x2 {a,b,c,d}`, `Affine` 2×3, message `type` discriminants, and function names (`mat3FromQuat`, `linear2x2`, `affineAroundCenter`, `dragToQuat`, `applyDrag`, `parseAngle`, `formatAngle`, `fromEuler`, `toEuler`, `drawGizmo`) are consistent across tasks.
```
