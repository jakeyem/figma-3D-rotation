# 3D Rotate — Figma Plugin

Rotate a selected shape or text layer in 3D (X/Y/Z) while keeping it **fully
editable**. Uses orthographic projection (no perspective) so the result is a real
affine transform Figma can apply to a live vector — you can still double-click and
edit the layer after rotating.

## Develop
- `npm install`
- `npm run build` — writes `dist/main.js` and `dist/ui.html`
- `npm test` — runs the math/logic unit tests
- Figma → Plugins → Development → Import plugin from manifest → pick `manifest.json`

## Usage
Select one shape/text layer, open the plugin, then either:
- **Tumble** the shape in the preview (drag the empty body for free X/Y), or
- **Grab an axis** to rotate just that one: the active axis lights up, the other two
  dim, and an axis-colored pill in the top-right shows the axis letter and its angle.
  Hovering an axis shows the same pill. (Red = X, green = Y, blue = Z; drag the blue
  ring for Z.)
- **Type** precise X/Y/Z angles (−360…360°): click the **#** button (bottom-left) to reveal the fields.

Other controls:
- **Zoom** the preview with the **+ / −** buttons (top-right) or the mouse wheel / trackpad pinch.
- **Resize** the window by dragging the grip in the bottom-right corner.
- **Anchor point** — click the crosshair button (bottom-left, next to **#**) to enter
  anchor-placement mode: the shape shows flat with a draggable crosshair. Drag it
  anywhere to set the pivot freely, or use the **3×3 snap grid** (bottom-left) to
  snap the anchor to a corner, edge, or center. Defaults to the exact center;
  remembered per layer. (Reset clears rotation but keeps the custom anchor.)

Click **Apply** to commit the rotation to the canvas. **Reset** restores the
original orientation.

The applied rotation is **remembered per layer** (stored in the layer's plugin
data, so it survives closing the file): re-select the layer later and the fields
and gizmo show its current X/Y/Z rotation. Note this tracks rotations made *through
the plugin* — transforming the layer manually in Figma won't update the stored value.

## How it works
The orientation is a quaternion; the three fields are its Euler decomposition.
On Apply, the 3D rotation is projected orthographically to a 2×2 linear map
(`src/math/`), composed about the layer's center, and written to the node's
`relativeTransform`. The preview uses the exact same 2×2, so it's WYSIWYG.

## Limitations
- **Orthographic only** — no perspective foreshortening (the cost of staying editable).
- Edge-on angles (~90° on X/Y) collapse the layer to a thin line — expected.
- One layer at a time; not designed for layers inside auto-layout frames
  (Figma ignores translation on auto-layout children).
