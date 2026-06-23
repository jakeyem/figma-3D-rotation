# Figma 3D Rotate — Design Spec

**Date:** 2026-06-23
**Status:** Approved
**Mockup:** https://www.figma.com/design/H2ZTQEC0rM0cgYRO1y6T35/Untitled?node-id=1-4

## Summary

A Figma plugin that rotates a selected shape or text layer in 3D space (X / Y / Z
axes) and writes the result back to the canvas as an **orthographic affine + shear
transform**, so the layer stays **fully editable** in Figma. Interaction is an
arcball "tumble" in an in-plugin preview window plus three numeric fields. An
**Apply** button commits the rotation to the canvas; **Reset** restores the
original orientation.

## Key Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| 3D fidelity | **Orthographic, stays editable** | Figma's `relativeTransform` is 2D affine (rotation/scale/shear), not projective. Orthographic projection of a 3D rotation collapses to an affine map → representable on a live, editable node. Perspective would require rasterizing (kills editability). |
| Gizmo model | **Free arcball tumble** + Z ring | Drag the shape body to tumble X/Y at once (Blender/C4D feel); separate ring for Z. |
| Preview | **WYSIWYG (orthographic)** | Preview uses the same 2×2 transform that gets applied, so what you see is exactly what lands on canvas. |
| UI stack | **Vanilla TS + esbuild** | Single-window plugin; gizmo is canvas/drag math, not component trees. Lightest build. |
| Orientation source of truth | **Quaternion** | Arcball produces free orientations; Euler fields are a decomposition for display/typing. |

## The Core Constraint (why orthographic)

Figma stores node geometry as a 2×3 affine `relativeTransform`
`[[a, c, e], [b, d, f]]` — it supports translation, rotation, scale, and shear,
but **not perspective** (a projective transform).

A 3D rotation matrix `R` (3×3) applied to a flat shape lying in the local XY plane,
then projected **orthographically** (drop Z), reduces to the top-left 2×2 submatrix
of `R`:

```
M2 = [[R00, R01],
      [R10, R11]]
```

`M2` is a general 2×2 linear map (may include shear) — **exactly** what Figma's
affine transform can represent. So orthographic 3D rotation keeps the node fully
editable. True perspective foreshortening cannot be applied to an editable vector
in Figma; it is explicitly out of scope.

## Architecture

Three cooperating units plus a shared contract:

1. **Math core** (`src/math/`) — pure functions, no Figma/DOM deps, unit-tested.
2. **Main / sandbox thread** (`src/main.ts`) — selection, export, apply, reset, persistence.
3. **UI window** (`src/ui/`) — preview canvas, arcball, gizmo, fields, buttons.
4. **Shared messages** (`src/shared/messages.ts`) — typed UI⇄main contract.

### File structure

```
manifest.json
package.json
tsconfig.json
build.mjs                       # esbuild build (main + ui bundles, inline HTML)
src/
  main.ts                       # sandbox thread
  shared/
    messages.ts                 # typed message contracts (UI <-> main)
  math/
    quaternion.ts               # quat ops: identity, multiply, fromAxisAngle,
                                 #   fromEuler, toEuler
    matrix.ts                   # 3x3 from quat, 2x2 extraction,
                                 #   affine compose-around-center
  ui/
    index.html
    ui.ts                       # bootstrap + message passing
    arcball.ts                  # pointer delta -> rotation about screen axis
    gizmo.ts                    # canvas render: shape image + axis arrows + Z ring
    fields.ts                   # numeric input <-> quaternion sync
    styles.css                  # tokens from mockup
```

## Component Detail

### Math core (`src/math/`)

- **`quaternion.ts`**
  - `identity()`, `multiply(a, b)`, `normalize(q)`
  - `fromAxisAngle(axis, radians)` — used by arcball + Z ring
  - `fromEuler(rx, ry, rz)` — rebuild `q` when a field is typed
  - `toEuler(q)` — decompose for field display
  - **Euler order:** fixed `R = Rz · Ry · Rx` (apply X, then Y, then Z).
    Decomposition returns ±180°; not unique near gimbal lock — accepted for a
    readout field. Typed fields accept −360…360 and rebuild `q` consistently.
- **`matrix.ts`**
  - `mat3FromQuat(q)` → 3×3
  - `linear2x2(mat3)` → `[a, b, c, d]` (top-left 2×2; orthographic projection)
  - `affineAroundCenter(m2, baseline, center)` → Figma `Transform` that applies
    `m2` pivoting about the node center, composed onto the stored baseline.

### Main thread (`src/main.ts`)

- On open / selection change:
  - Require **exactly one** node of a supported type (shape / vector / text / frame
    group of vectors). If 0 or >1 or unsupported → send `ERROR`, UI disables Apply.
  - Export the node as PNG via `exportAsync` for the preview.
  - Store **original `relativeTransform` + width/height** in memory and in
    `node.setPluginData("orig", ...)` so Reset works across re-opens.
  - Send `SELECTION { nodeId, width, height, imageBytes }`.
- `APPLY { quat }`:
  - Compute `M2` from quat, then `affineAroundCenter` onto the stored baseline,
    pivoting about the node's center so it rotates in place.
  - Set `node.relativeTransform`. Node remains editable. Send `APPLIED`.
- `RESET`: restore the stored original `relativeTransform`. Send `APPLIED`.

### UI window (`src/ui/`)

- **Preview viewport** (`gizmo.ts`): canvas draws the exported layer image
  transformed by the same `M2` (WYSIWYG). Overlay:
  - Red arrow = local X axis projected, green = Y, blue = Z (depth direction).
  - Z rotation ring (blue) around the center.
- **Arcball** (`arcball.ts`): pointer-drag on shape body → tumble X/Y together
  (map drag delta to rotation about the in-plane screen axis perpendicular to the
  drag). Drag on the Z ring → rotation about Z.
- **Fields** (`fields.ts`): three inputs (X red `#ff4949`, Y green `#2aff78`,
  Z blue `#628fff`), range −360…360°, two-way synced with `q`. Parse/clamp;
  reject NaN.
- **Buttons:** Reset, Apply (`#cf77dd`). Small caption: "Orthographic 3D —
  editable, no perspective."
- **Design tokens (from mockup):** bg `#212121`; panels/inputs `#454545`;
  preview bg `#454545`; text white, Barlow Regular 18px; outer radius 30px,
  inner radius 15px, pill radius 49px; gaps 30px / 15px / 12px; padding 15px /
  bottom 30px; window width ~374px.

### Shared messages (`src/shared/messages.ts`)

- **UI → main:** `APPLY { quat: [x,y,z,w] }`, `RESET`, `REQUEST_SELECTION`
- **main → UI:** `SELECTION { nodeId, width, height, imageBytes }`,
  `APPLIED`, `ERROR { message }`

## Data Flow

1. Plugin opens → main reads selection → exports PNG, stores original transform →
   sends `SELECTION`.
2. UI renders preview + gizmo + fields (initialized to 0,0,0).
3. User tumbles arcball / drags Z ring / types a field → `q` updates →
   preview re-renders live (in-plugin only) and fields re-sync.
4. **Apply** → UI sends `q` → main computes orthographic affine about center,
   sets `relativeTransform`. Layer stays editable.
5. **Reset** → main restores original transform; UI zeroes fields.

## Error Handling

- No selection / multiple selection / unsupported type → `ERROR`; UI shows
  "Select a single shape or text layer." and disables Apply.
- Field input: parse, clamp to −360…360, reject NaN (revert to last valid).
- Extreme angles (~90° on X/Y): layer collapses to a thin line — expected for
  orthographic; allowed.

## Testing

- **Vitest** (math core):
  - quaternion ↔ Euler round-trip within tolerance
  - `mat3FromQuat` orthonormality; `linear2x2` extraction correctness
  - `affineAroundCenter` keeps the node center fixed; identity quat → baseline
  - Reset path returns to original transform values
- **Manual Figma checklist** (drag interaction, not unit-testable):
  - single-axis rotation matches typed field; arcball tumble feels correct;
    Apply leaves layer editable (double-click to edit vector/text still works);
    Reset restores; no-selection state.

## Known Limitations (surfaced in UI)

- **No perspective** foreshortening (orthographic only — the cost of editability).
- Edge-on angles (~90° X/Y) collapse the layer to a line.
- Text with shear: stays editable in the common case; verify during
  implementation that Figma does not reject sheared text transforms — flag if it
  does.

## Out of Scope (v1)

- Perspective / rasterized rotation.
- Multi-layer simultaneous rotation.
- Animation / keyframes.
- Custom rotation-order selection.
